// COPC 1.0 spatial index. https://copc.io/
// Open the LAS prefix and the root page. Follow child pages only where the
// query intersects their cube. Each accepted depth covers the entire view.
import {check,maxRange} from "./survey-bytes.js";
import {pointDecoder} from "./copc-codec.js";

const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const u64=(v,i)=>Number(v.getBigUint64(i,true));
const ascii=b=>new TextDecoder().decode(b).split("\0")[0].trim();
const vlr=(b,id,n)=>ascii(b.subarray(2,18))===id&&view(b).getUint16(18,true)===n;
const MiB=1<<20;
const maxPages=96,maxEntries=160000;
const maxPoints=240000;
function span(file,at,n,cap=maxRange){
  check(Number.isSafeInteger(at)&&at>=375&&Number.isSafeInteger(n)&&n>0&&n<=cap&&at<=file.size-n,
    "Invalid COPC byte range.");
}
function field(ref){
  if(!ref)return null;
  const tag=new Uint8Array(54+ref.length);
  tag.set(new TextEncoder().encode("LASF_Projection"),2);
  const v=view(tag);v.setUint16(18,2112,true);v.setUint16(20,ref.length,true);
  tag.set(ref,54);
  return tag;
}

// COPC writers may put the projection after the points. Copy the WKT and
// standard extra-byte description into normal LAS VLRs so the Blood reader
// and the portable uncompressed window both see the same metadata.
async function plainHeader(io,prefix){
  const v=view(prefix),n=v.getUint32(100,true);
  let ref,extra,at=375,zip=false;
  check(n>=2&&n<=4096,"Invalid COPC record directory.");
  for(let i=0;i<n;i++){
    check(at<=prefix.length-54,"Truncated LAS variable record.");
    const k=v.getUint16(at+20,true),end=at+54+k,entry=prefix.subarray(at,end);
    check(end<=prefix.length,"Truncated point metadata.");
    if(vlr(entry,"LASF_Projection",2112))ref=entry.subarray(54);
    if(vlr(entry,"LASF_Spec",4))extra=entry;
    if(vlr(entry,"laszip encoded",22204))zip=true;
    at=end;
  }
  check(zip,"Missing LASzip record.");
  const m=v.getUint32(243,true);
  check(m<=256,"Too many extended point records.");
  at=u64(v,235);
  for(let i=0;i<m&&!ref;i++){
    span(io,at,60);
    const tag=await io.read(at,60),length=u64(view(tag),20);
    check(Number.isSafeInteger(length)&&length<=io.size-at-60,"Invalid LAS extended record.");
    if(vlr(tag,"LASF_Projection",2112)){
      check(length>0&&length<=65535,"Invalid or oversized projection record.");
      ref=await io.read(at+60,length);
    }
    at+=60+length;
  }
  const tags=[field(ref),extra].filter(Boolean);
  const data=new Uint8Array(375+tags.reduce((n,e)=>n+e.length,0)),h=view(data);
  data.set(prefix.subarray(0,375));data[104]&=127;
  data.fill(0,107,131);data.fill(0,227,375);
  h.setUint32(96,data.length,true);h.setUint32(100,tags.length,true);
  h.setBigUint64(247,1n,true);
  at=375;
  for(const e of tags){data.set(e,at);at+=e.length;}
  return data;
}

export async function openCopc(io,wasm){
  const head=await io.read(0,589),v=view(head);
  const offset=v.getUint32(96,true),size=v.getUint16(105,true);
  const format=head[104]&127,total=u64(v,247);
  check(ascii(head.subarray(0,4))==="LASF"&&head[24]===1&&head[25]===4&&
    v.getUint16(94,true)===375&&(head[104]&128)&&vlr(head.subarray(375),"copc",1)&&
    v.getUint16(395,true)===160,"Expected a COPC 1.0 file. Open ordinary LAZ with Open survey files.");
  check([6,7,8].includes(format)&&size>=[30,36,38][format-6]&&size<=128&&
    total>0&&Number.isSafeInteger(total)&&offset>=589&&offset<=MiB&&offset<io.size,
    "Unsupported COPC point format, prefix or count.");
  const read3=at=>[0,8,16].map(d=>v.getFloat64(at+d,true));
  const center=read3(429),half=v.getFloat64(453,true),spacing=v.getFloat64(461,true);
  const scale=read3(131),shift=read3(155);
  const root={at:u64(v,469),n:u64(v,477)};
  span(io,root.at,root.n,4*MiB);
  check(half>0&&spacing>0&&scale.every(k=>k>0)&&root.n%32===0&&
    [...center,half,spacing,...scale,...shift].every(Number.isFinite),"Invalid COPC cube or quantization.");
  const prefix=await io.read(0,offset),header=await plainHeader(io,prefix);
  const data=wasm.survey_input();
  new Uint8Array(wasm.memory.buffer,data,header.length).set(header);
  check(wasm.survey_las(data,header.length,BigInt(header.length+size),0,0,0,1)===0,
    "Invalid LAS point header.");
  let epsg=0,vertical=0;
  if(wasm.survey_reference(data,header.length,BigInt(header.length+size))){
    [epsg,vertical]=new Float64Array(wasm.memory.buffer,wasm.survey_xy(),2);
  }
  const bounds=[187,203,179,195].map(i=>v.getFloat64(i,true));
  check(bounds.every(Number.isFinite)&&bounds[0]<=bounds[2]&&bounds[1]<=bounds[3],"Invalid COPC bounds.");
  return {prefix,header,root,center,half,spacing,scale,shift,total,size,format,epsg,vertical,bounds};
}

function touches(h,key,[x,y,u,v]){
  const [d,i,j]=key,edge=2*h.half/2**d;
  const a=h.center[0]-h.half+i*edge,b=h.center[1]-h.half+j*edge;
  return a<=u&&b<=v&&a+edge>=x&&b+edge>=y;
}

export async function selectNodes(io,h,bounds,depth=30){
  check(bounds.length===4&&bounds.every(Number.isFinite)&&bounds[0]<bounds[2]&&bounds[1]<bounds[3],
    "Choose a finite area for LiDAR.");
  const stack=[h.root],seen=new Set(),nodes=new Map(),keys=new Set();
  let entries=0;
  while(stack.length){
    const {at,n}=stack.pop();
    check(!seen.has(at)&&seen.size<maxPages&&n%32===0&&
      (entries+=n/32)<=maxEntries,"Invalid or oversized COPC hierarchy. Zoom in.");
    seen.add(at);
    const page=view(await io.read(at,n));
    check(page.byteLength===n,"Truncated COPC page.");
    for(let p=0;p<n;p+=32){
      const key=[0,4,8,12].map(k=>page.getInt32(p+k,true)),d=key[0];
      check(d>=0&&d<=30&&key.slice(1).every(i=>i>=0&&i<2**d),"Invalid COPC node key.");
      const pos=u64(page,p+16),bytes=page.getInt32(p+24,true),count=page.getInt32(p+28,true);
      check(count>=-1&&(count!==0||!bytes),"Invalid COPC point count.");
      if(d>depth||!touches(h,key,bounds)||!count)continue;
      span(io,pos,bytes,count===-1?4*MiB:maxRange);
      if(count===-1){
        check(stack.length<maxPages,"Too many child pages. Zoom in.");
        stack.push({at:pos,n:bytes});continue;
      }
      check(count<=524288&&count*h.size<=maxRange&&pos>=h.prefix.length+8,
        "Unsupported or oversized COPC point block.");
      const id=key.join("/");
      check(!keys.has(id),"Duplicate COPC node.");keys.add(id);
      if(!nodes.has(d))nodes.set(d,[]);
      nodes.get(d).push({at:pos,n:bytes,count,key});
    }
  }
  const chosen=[];
  let visited=0,bytes=0,capped=false,maxLevel=-1;
  for(const level of [...nodes.keys()].sort((a,b)=>a-b)){
    const group=nodes.get(level);
    const count=group.reduce((n,x)=>n+x.count,0);
    const length=group.reduce((n,x)=>n+x.n,0);
    if(visited+count>1600000||chosen.length+group.length>320||bytes+length>maxRange){
      capped=true;break;
    }
    visited+=count;bytes+=length;maxLevel=level;chosen.push(...group);
  }
  check(visited<=h.total,"Point directory exceeds the declared source count.");
  if(!chosen.length&&capped)throw Error("This point level exceeds the window budget. Zoom in.");
  return {chosen,visited,bytes,pages:seen.size,capped,level:maxLevel};
}

function packWindow(h,raw){
  const header=h.header.slice(),v=view(header),data=view(raw);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  const returns=Array(15).fill(0);
  for(let i=0;i<raw.length;i+=h.size){
    const r=raw[i+14]&15;
    if(r)returns[r-1]++;
    for(let j=0;j<3;j++){
      const value=data.getInt32(i+j*4,true)*h.scale[j]+h.shift[j];
      lo[j]=Math.min(lo[j],value);hi[j]=Math.max(hi[j],value);
    }
  }
  for(let j=0;j<3;j++){
    v.setFloat64(179+16*j,hi[j],true);v.setFloat64(187+16*j,lo[j],true);
  }
  v.setBigUint64(247,BigInt(raw.length/h.size),true);
  returns.forEach((n,i)=>v.setBigUint64(255+8*i,BigInt(n),true));
  return new Blob([header,raw],{type:"application/octet-stream"});
}

// The cap applies *after* spatial filtering. If necessary a deterministic
// reservoir gives every eligible return the same chance in a dense window.
// Preserve the raw records, including time, intensity, colour and flags.
export async function pointWindow(io,h,bounds,{
  depth=30,cap=maxPoints,decoder=pointDecoder,progress=()=>{},excludeNoise=false
}={}){
  check(Number.isInteger(cap)&&cap>0&&cap<=maxPoints,"Invalid return budget.");
  const {chosen,visited,level,capped,pages}=await selectNodes(io,h,bounds,depth);
  const {size,scale,shift}=h,[west,south,east,north]=bounds;
  const end=Math.min(visited,cap),result=new Uint8Array(end*size);
  let eligible=0,withheld=0,noise=0,seed=1789,blocks=0;
  const extract=raw=>{
    const v=view(raw);
    for(let i=0;i<raw.length;i+=size){
      const x=v.getInt32(i,true)*scale[0]+shift[0],y=v.getInt32(i+4,true)*scale[1]+shift[1];
      if(x<west||x>=east||y<south||y>=north)continue;
      if(raw[i+15]&4){withheld++;continue;}
      if(excludeNoise&&(raw[i+16]===7||raw[i+16]===18)){noise++;continue;}
      let j=eligible++;
      if(j>=end){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        j=Math.floor(seed/4294967296*eligible);
        if(j>=end)continue;
      }
      result.set(raw.subarray(i,i+size),j*size);
    }
  };
  if(chosen.length){
    const reader=decoder(h.prefix,io.signal);
    try{
      // Plan a whole 4 MiB batch before reading. Nodes from different
      // depths often sit next to each other in the file. many() groups
      // them by offset and delivers them in the original sampling order.
      for(let i=0;i<chosen.length;){
        let n=0;
        const group=[];
        do{
          const e=chosen[i++];
          group.push(e);n+=e.n;
        }while(i<chosen.length&&n+chosen[i].n<=4*MiB);
        const batch=await io.many(group);
        for(let j=0;j<batch.length;j++){
          io.signal?.throwIfAborted();
          const raw=await reader.decode(batch[j],group[j].count);
          check(raw.length===group[j].count*size,"Truncated point block.");
          extract(raw);
          progress(++blocks,chosen.length);
        }
      }
    }finally{reader.close();}
  }
  io.signal?.throwIfAborted();
  const count=Math.min(eligible,cap);
  return {file:count?packWindow(h,result.subarray(0,count*size)):null,
    level,blocks,visited,pages,count,capped,eligible,withheld,noise,sampled:eligible>count};
}
