import {cloudFrame,clipLine,stations,groundTrace,traceConflict} from "./section.js";
import {GRID} from "./survey.js";
import {nadZone,fromGrid} from "./reference.js";
import {unpack} from "./pmtiles.js";
import {clamp} from "./cartography.js";
import {ramp, palettes} from "./terrain.js";
import {resizeCanvas} from "./profile.js";

const CAP=240000;
const INPUT=4096*18*4;
const HEADER=384;
const classes={0:"Created",1:"Unclassified",2:"Ground",3:"Low vegetation",4:"Medium vegetation",
  5:"High vegetation",6:"Building",7:"Low noise",9:"Water",11:"Road",12:"Overlap",17:"Bridge",18:"High noise"};
const className=n=>classes[n] || "Class "+n;
const classColors=["#b8bebf","#9bc7d7","#e3b47a","#6d9660","#8abc6d","#bae580",
  "#e0cdbe","#ff603f","#b198c4","#4c9eca","#7dbbba","#a5a7ac","#cebc84","#967d70","#8eb4c3",
  "#db8f5d","#efce9b","#d6b2bb","#ff603f","#7492b3","#c4a3b1","#f6efe1"];
const rgb=s=>parseInt(s.slice(1,3),16) | parseInt(s.slice(3,5),16)<<8 | parseInt(s.slice(5,7),16)<<16 | 0xff000000;
const pointsTable = new Uint32Array(ramp(["#235263","#257c8f","#5ab0b7","#b5d7bf","#e1cf9e","#ecac6e","#f5844d","#ffdcb8","#fff3db"]).buffer);
const intensityTable = new Uint32Array(ramp(palettes.hillshade).buffer);
const categoryTable=classColors.map(rgb);

function unpackLAZ(file,layout,signal) {
  if(typeof Worker==="undefined")throw new Error("LAZ requires a browser worker.");
  signal?.throwIfAborted();
  const worker=new Worker(new URL("./laz-worker.js",import.meta.url),{type:"module"});
  let cancel;
  return new Promise((resolve,reject)=>{
    cancel=()=>reject(signal.reason);
    signal?.addEventListener("abort",cancel,{once:true});
    worker.onerror=()=>reject(new Error("Could not load the LAZ reader."));
    worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.records);
    worker.postMessage({file,...layout});
  }).finally(()=>{
    if(signal)signal.removeEventListener("abort",cancel);
    worker.terminate();
  });
}

// The shared Blood decoder validates the public header before allocating
// points. For large local LAS files read a systematic sample of records in
// chunks. Raw coordinates stay double precision until camera subtraction.
export async function readCloud(wasm, file, signal, progress=()=>{}) {
  let header = new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
  if(header[0]===31 && header[1]===139) {
    if (file.size > 96*1024**2) throw new Error("Open large clouds as uncompressed LAS.");
    const data=await unpack(new Uint8Array(await file.arrayBuffer()),2,160*1024**2);
    file=new Blob([data]); header=data.subarray(0,HEADER);
  }
  signal?.throwIfAborted();
  const start=wasm.survey_input(), bytes=new Uint8Array(wasm.memory.buffer,start,INPUT);
  const out=new Float64Array(wasm.memory.buffer,wasm.survey_output(),8192*4);
  bytes.set(header);
  let size=BigInt(file.size);
  let result=wasm.survey_las(start,header.length,size,0,0,0,1);
  const compressed=result===-2;
  if(compressed){
    // Validate the layout the decompressor must produce. Keep the original
    // file intact for the codec and use the plain LAS path for coordinates.
    const info=new DataView(header.buffer,header.byteOffset,header.byteLength);
    const total=(header[25]===4 && info.getBigUint64(247,true)) || BigInt(info.getUint32(107,true));
    const record=info.getUint16(105,true);
    if(file.size>96*1024**2 || total>25000000n || record>128){
      throw new Error("Large LAZ file. Extract a smaller area with the local tool in the guide.");
    }
    size=BigInt(info.getUint32(96,true))+total*BigInt(record);
    header=header.slice();
    header[104]&=127;
    bytes.set(header);
    result=wasm.survey_las(start,header.length,size,0,0,0,1);
  }
  if(result===-3)throw new Error("Use LAS 1.2, 1.3 or 1.4.");
  if(result!==0)throw new Error("Invalid or truncated LAS header.");
  const [offset,recordBytes,total,format]=out;
  if(!total)throw new Error("This LAS file contains no points.");
  let epsg=0,vertical=0;
  if(offset<=INPUT) {
    bytes.set(new Uint8Array(await file.slice(0,offset).arrayBuffer()));
    if(compressed)bytes[104]=header[104];
    if(wasm.survey_reference(start,offset,size)){
      [epsg,vertical]=new Float64Array(wasm.memory.buffer,wasm.survey_xy(),2);
    }
  }
  const stride=Math.max(1,Math.ceil(total/CAP)), count=Math.ceil(total/stride);
  let records=null;
  if(compressed){
    progress(0,"Decompressing LAZ · "+pretty(total)+" returns…");
    records=await unpackLAZ(file,{offset,total,recordBytes,stride},signal);
    if(records.length!==count*recordBytes)throw new Error("Incomplete LAZ sample.");
  }
  const present=records?count:total,step=records?1:stride;
  const points=new Float64Array(count*4);
  const colors=[2,3,5,7,8,10].includes(format)?new Uint16Array(count*3):null;
  let highColor=0;
  const batch=Math.min(6553,Math.floor((INPUT-HEADER)/recordBytes));
  const block=Math.max(batch,Math.floor(8*1024**2/recordBytes));
  let used=0;
  for(let base=0; base<present; base+=block) {
    signal?.throwIfAborted();
    const length=Math.min(present-base,block);
    const chunk=records?records.subarray(base*recordBytes,(base+length)*recordBytes):
      new Uint8Array(await file.slice(offset+base*recordBytes,offset+(base+length)*recordBytes).arrayBuffer());
    if(chunk.length!==length*recordBytes)throw new Error("Truncated LAS point records.");
    for(let row=0;row<length;row+=batch){
      const n=Math.min(length-row,batch);
      const first=(step-(row+base)%step)%step;
      if (first>=n) continue;
      bytes.set(header);
      bytes.set(chunk.subarray(row*recordBytes,(row+n)*recordBytes),HEADER);
      const got=wasm.survey_las(start,header.length,size,start+HEADER,n*recordBytes,first,step);
      if(got<0)throw new Error("Invalid LAS point record.");
      for(let k=0;k<got;k++,used++) {
        const q=k*5,i=used*4;
        points[i]=out[q];points[i+1]=out[q+1];points[i+2]=out[q+2];points[i+3]=out[q+3];
        if(colors) {
          const packed=out[q+4],r=packed&65535,g=(packed>>>16)&65535,b=Math.floor(packed/4294967296);
          colors[used*3]=r;colors[used*3+1]=g;colors[used*3+2]=b;
          highColor=Math.max(highColor,r,g,b);
        }
      }
    }
    progress((base+length)/present);
  }
  if(!used)throw new Error("The sampled points are all withheld.");
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity], counts=new Map();
  const intensities=new Uint16Array(used);
  for(let i=0;i<used;i++){
    for(let k=0;k<3;k++){
      const v=points[4*i+k];lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);
    }
    const attr=points[i*4+3],cls=(attr>>>16)&255;
    counts.set(cls,(counts.get(cls)||0)+1);intensities[i]=attr&65535;
  }
  if(hi.some((v,k)=>!Number.isFinite(v-lo[k])))throw new Error("Invalid cloud bounds.");
  intensities.sort();
  return {points:points.subarray(0,used*4),count:used,total,format,stride,compressed,lo,hi,counts,epsg,vertical,colors,colorShift:highColor>255?8:0,
    top:Math.max(1,intensities[Math.floor(.99*used)])};
}

const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text;};
const pretty=n=>n.toLocaleString("en-US");
const font='10px "JetBrains Mono",monospace';

function colorFor(mode,cloud,i){
  const p=cloud.points, attr=p[i+3];
  if(mode==="rgb" && cloud.colors) {
    const {colors:c,colorShift:s}=cloud,j=i/4*3;
    return (c[j]>>s)|((c[j+1]>>s)<<8)|((c[j+2]>>s)<<16)|0xff000000;
  }
  if(mode==="class")return categoryTable[(attr>>>16)&255] ?? rgb("#d0b6c2");
  if(mode==="intensity")return intensityTable[Math.round(255*Math.sqrt(Math.min(1,(attr&65535)/cloud.top)))];
  return pointsTable[Math.round(255*(p[i+2]-cloud.lo[2])/(cloud.hi[2]-cloud.lo[2]||1))];
}

// Orthographic point rasterizer. Each pixel stores the nearest return, so
// picking, visible colors and the selection cross refer to the same record.
// No triangles or invented returns across voids.
class PointView {
  constructor(canvas,overlay,onPick) {
    this.canvas=canvas;this.overlay=overlay;this.onPick=onPick;
    const active=new Map();
    let drag;
    const span=()=>{const [a,b]=active.values();return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));};
    canvas.onpointerdown=e=>{
      active.set(e.pointerId,e);
      canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,pan:e.shiftKey || e.button===1,moved:active.size>1};
      if (active.size>1)drag.span=span();
    };
    canvas.onpointermove=e=>{
      if(!this.cloud)return;
      if(!drag || !active.has(e.pointerId)) {
        if(!this.lock)this.pick(e);
        return;
      }
      active.set(e.pointerId,e);
      if(active.size>1){
        const d=span();this.zoom(d/drag.span);drag.span=d;return;
      }
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<3)return;
      drag.moved=true;
      if(drag.pan){this.x+=dx;this.y+=dy;}
      else {
        this.yaw+=dx*.008;
        this.tilt=clamp(this.tilt+dy*.008,.04,Math.PI/2);
      }
      drag.x=e.clientX;drag.y=e.clientY;this.request();
    };
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(!active.delete(e.pointerId))return;
      if(active.size) {
        const [p]=active.values();drag={x:p.clientX,y:p.clientY,moved:true};
        if(active.size>1)drag.span=span();
        return;
      }
      if(drag && !drag.moved && e.type==="pointerup"){
        this.lock=this.pick(e);
      }
      drag=null;
    };
    canvas.onwheel=e=>{e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-300,300)*.002));};
    canvas.onkeydown=e=>{
      const key=e.key;
      if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","+","=","-","Home","Escape"].includes(key))return;
      e.preventDefault();
      if(key==="Home")this.reset();
      if(key==="Escape")this.lock=false;
      if(key==="+" || key==="=")this.zoom(1.25);
      if(key==="-")this.zoom(.8);
      if(key==="ArrowLeft")this.yaw-=.1;
      if(key==="ArrowRight")this.yaw+=.1;
      if(key==="ArrowUp")this.tilt=clamp(this.tilt+.1,.04,Math.PI/2);
      if(key==="ArrowDown")this.tilt=clamp(this.tilt-.1,.04,Math.PI/2);
      this.request();
    };
    this.reset();
  }
  reset(){
    this.yaw=-.36;this.tilt=.65;this.x=0;this.y=0;this.mag=1;
    this.lock=false;this.selected=-1;this.request();
  }
  zoom(factor) {this.mag=clamp(this.mag*factor,.35,20);this.request();}
  request(){
    if(this.queued)return;
    this.queued=requestAnimationFrame(()=>{
      this.queued=0;
      if(this.cloud && this.canvas.clientWidth)this.render();
    });
  }
  pick(e) {
    if(!this.hit)return false;
    const r=this.canvas.getBoundingClientRect(),px=(e.clientX-r.left)*this.dpr,py=(e.clientY-r.top)*this.dpr;
    let best=Infinity, id=-1;
    const w=this.canvas.width,h=this.canvas.height,n=8*this.dpr;
    for(let y=Math.max(0,Math.floor(py-n));y<Math.min(h,py+n);y++) {
      for(let x=Math.max(0,Math.floor(px-n));x<Math.min(w,px+n);x++) {
        const i=this.hit[y*w+x];
        if(i<0)continue;
        const d=(x-px)**2+(y-py)**2;
        if(d<best){id=i;best=d;}
      }
    }
    if(id<0)return false;
    this.select(id);return true;
  }
  select(id) {
    this.selected=id;
    this.onPick(id);
    this.annotation();
  }
  annotation(){
    if (!this.project)return;
    const box=resizeCanvas(this.overlay);if(!box)return;
    const {ctx:c,w,h}=box;
    c.save();c.translate(w-62,h-68);c.font=font;
    c.lineWidth=1.5;
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw),s=Math.sin(this.tilt),t=Math.cos(this.tilt);
    for(const [name,dx,dy,color] of [["E",a,-b*s,"#ff8357"],["N",-b,-a*s,"#9bdeca"],["Z",0,-t,"#9ccbdb"]]){
      c.strokeStyle=c.fillStyle=color;c.beginPath();c.moveTo(0,0);c.lineTo(dx*33,dy*33);c.stroke();
      c.fillText(name,dx*45-3,dy*45+4);
    }
    c.restore();
    if(this.selected<0 || this.selected>=this.cloud.count)return;
    const i=this.selected*4,p=this.cloud.points;
    const [x,y]=this.project(p[i],p[i+1],p[i+2]);
    c.lineWidth=3;c.strokeStyle="#14171a";c.strokeRect(x-6,y-6,12,12);
    c.lineWidth=1.6;c.strokeStyle="#fff";c.strokeRect(x-6,y-6,12,12);
    const text=p[i+2].toFixed(2)+(this.local?"":" m");
    c.font=font;c.fillStyle="#0a0c0fef";c.fillRect(x+10,y-25,c.measureText(text).width+12,20);
    c.fillStyle="#fff";c.fillText(text,x+16,y-12);
  }
  render() {
    const {canvas,cloud}=this;
    const {lo,hi,points:p}=cloud;
    const vw=canvas.clientWidth,vh=canvas.clientHeight;
    if (!vw || !vh)return;
    const dpr=this.dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(4000000/(vw*vh)));
    const width=Math.round(vw*dpr),height=Math.round(vh*dpr);
    const c=canvas.getContext("2d");
    if(canvas.width!==width || canvas.height!==height || !this.image) {
      canvas.width=width;canvas.height=height;
      this.image=c.createImageData(width,height);
      this.zbuffer=new Float32Array(width*height);
      this.hit=new Int32Array(width*height);
      this.surface=new OffscreenCanvas(width,height);
    }
    const cen=lo.map((v,k)=>v+(hi[k]-v)/2);
    const span=lo.map((v,k)=>hi[k]-v);
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw),s=Math.sin(this.tilt),t=Math.cos(this.tilt);
    const gain=+$("cloud-gain").value, mode=$("cloud-mode").value, filter=+$("cloud-filter").value;
    const sx=Math.max(.01,Math.abs(a)*span[0]+Math.abs(b)*span[1]);
    const sy=Math.max(.01,(Math.abs(b)*span[0]+Math.abs(a)*span[1])*s+span[2]*gain*t);
    const scale=Math.min(vw*.91/sx,vh*.87/sy)*this.mag;
    const cx=vw/2+this.x,cy=vh*.50+this.y;
    this.project=(x,y,z)=>{
      const dx=x-cen[0],dy=y-cen[1],dz=(z-cen[2])*gain;
      return [cx+(dx*a-dy*b)*scale,cy-((dx*b+dy*a)*s+dz*t)*scale];
    };
    c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle="#080b0d";c.fillRect(0,0,vw,vh);
    c.strokeStyle="#253039";c.lineWidth=.7;c.beginPath();
    for(let j=0;j<=10;j++){
      const x=lo[0]+span[0]*j/10,y=lo[1]+span[1]*j/10;
      c.moveTo(...this.project(x,lo[1],lo[2]));c.lineTo(...this.project(x,hi[1],lo[2]));
      c.moveTo(...this.project(lo[0],y,lo[2]));c.lineTo(...this.project(hi[0],y,lo[2]));
    }
    c.stroke();
    c.setLineDash([3,5]);c.strokeStyle="#45535b";c.beginPath();
    for(const x of [lo[0],hi[0]]) for(const y of [lo[1],hi[1]]){
      c.moveTo(...this.project(x,y,lo[2]));c.lineTo(...this.project(x,y,hi[2]));
    }
    c.stroke();c.setLineDash([]);
    const depth=this.zbuffer, hit=this.hit, pixels=new Uint32Array(this.image.data.buffer);
    pixels.fill(0);depth.fill(-Infinity);hit.fill(-1);
    const size=Math.max(1,Math.round(+$("cloud-size").value*dpr));
    const slice=this.slice, clipped=$("cloud-clip").checked;
    const stripe=[];
    let first=-1,last=-1;
    let shown=0;
    for(let i=0;i<p.length;i+=4){
      if(filter>=0 && ((p[i+3]>>>16)&255)!==filter)continue;
      const station=slice.line?slice.stations[i/2]:0;
      const across=slice.line ? station>=0 && station<=slice.line.length &&
        Math.abs(slice.stations[i/2+1])<=slice.half : Math.abs(p[i+1]-slice.y)<=slice.half;
      if(across){
        stripe.push(i/4);
        if(slice.line) {
          if(first<0 || station<slice.stations[first/2])first=i;
          if(last<0 || station>slice.stations[last/2])last=i;
        }
      }
      if(clipped && !across)continue;
      shown++;
      const dx=p[i]-cen[0],dy=p[i+1]-cen[1],dz=(p[i+2]-cen[2])*gain;
      const north=dx*b+dy*a;
      const x=Math.round((cx+(dx*a-dy*b)*scale)*dpr-size/2);
      const y=Math.round((cy-(north*s+dz*t)*scale)*dpr-size/2);
      if(x>=width || y>=height || x+size<=0 || y+size<=0)continue;
      const z=dz*s-north*t;
      const color=colorFor(mode,cloud,i);
      for(let r=Math.max(0,y);r<Math.min(y+size,height);r++){
        for(let col=Math.max(0,x);col<Math.min(x+size,width);col++){
          const k=r*width+col;
          if(z<=depth[k])continue;
          depth[k]=z;hit[k]=i/4;pixels[k]=color;
        }
      }
    }
    // Eye-dome shading attenuates returns behind a nearer neighbour.
    const data=this.image.data, d=Math.max(1,size);
    for(let y=d;y<height-d;y++)for(let i=y*width+d;i<(y+1)*width-d;i++){
      if(hit[i]<0)continue;
      const near=Math.max(depth[i-d],depth[i+d],depth[i-d*width],depth[i+d*width]);
      const f=1/(1+.16*Math.min(8,Math.max(0,(near-depth[i])*scale)));
      data[4*i]*=f;data[4*i+1]*=f;data[4*i+2]*=f;
    }
    this.surface.getContext("2d").putImageData(this.image,0,0);
    c.drawImage(this.surface,0,0,vw,vh);
    if(!clipped && this.showSlice) {
      c.strokeStyle="#ff995c";c.lineWidth=1;c.setLineDash([4,4]);c.beginPath();
      for(const d of [-slice.half,slice.half]){
        const l=slice.line;
        const a=l?l.at(l.start,d):[lo[0],slice.y+d];
        const b=l?l.at(l.end,d):[hi[0],slice.y+d];
        c.moveTo(...this.project(...a,lo[2]));
        c.lineTo(...this.project(...a,hi[2]));
        c.lineTo(...this.project(...b,hi[2]));
        c.lineTo(...this.project(...b,lo[2]));
      }
      c.stroke();c.setLineDash([]);
    }
    if(slice.line && this.showSlice && first>=0) {
      c.textAlign="center";c.textBaseline="middle";c.font=font;
      for(const [i,label] of [[first,"A"],[last,"B"]]){
        const [x,y]=this.project(p[i],p[i+1],p[i+2]);
        c.lineWidth=1.5;c.strokeStyle="#ff713d";
        c.beginPath();c.moveTo(x,y);c.lineTo(x,y-24);c.stroke();
        c.fillStyle="#ff713d";c.fillRect(x-9,y-42,18,18);
        c.fillStyle="#111";c.fillText(label,x,y-33);
      }
    }
    this.stripe=stripe;
    set("cloud-count",pretty(shown)+" points");
    if(this.selected>=0 && clipped && !stripe.includes(this.selected))this.select(-1);
    this.annotation();
    // Camera changes only affect the 3D canvas. Avoid sorting and
    // repainting thousands of section points on every orbit frame.
    const plot=$("cloud-chart");
    const signature=[plot.clientWidth,plot.clientHeight,this.dpr,filter,mode].join("/");
    if(this.lastSlice!==slice || signature!==this.lastPlot){
      this.lastSlice=slice;this.lastPlot=signature;this.onSlice(stripe);
    }
  }
}

function slicePlot(cloud,ids,mode,slice) {
  const box=resizeCanvas($("cloud-chart"));if(!box)return;
  const {ctx:c,w,h}=box;
  const {lo,hi,points}=cloud, top=12,bottom=h-23,left=60,right=w-38;
  const line=slice.line, begin=line?line.start:lo[0],end=line?line.end:hi[0];
  let low=lo[2],high=hi[2];
  if(line && ids.length){
    low=Infinity;high=-Infinity;
    for(const id of ids){low=Math.min(low,points[id*4+2]);high=Math.max(high,points[id*4+2]);}
    for(const [,z] of slice.trace||[])if(z!==null){low=Math.min(low,z);high=Math.max(high,z);}
    const pad=Math.max(.1,(high-low)*.07);
    low-=pad;high+=pad;
  }
  const X=d=>left+(d-begin)/(end-begin||1)*(right-left);
  const Y=z=>bottom-(z-low)/(high-low||1)*(bottom-top);
  c.font=font;
  c.lineWidth=1;c.textBaseline="middle";c.fillStyle="#acb2b3";c.strokeStyle="#303539";
  const ticks=h<120?2:3;
  for(let j=0;j<=ticks;j++){
    const y=top+(bottom-top)*j/ticks;
    c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();
    c.textAlign="right";c.fillText((high-(high-low)*j/ticks).toFixed(1),left-8,y,50);
  }
  c.textAlign="center";
  const n=Math.max(2,Math.floor((right-left)/140));
  for(let i=0;i<=n;i++){
    const x=left+(right-left)*i/n;
    c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();
    c.fillText((begin+(end-begin)*i/n).toFixed(0)+(line?" m":""),x,h-9,68);
  }
  const projected=[];
  for(const id of ids){
    const i=4*id;
    const x=X(line?slice.stations[2*id]:points[i]);
    const y=Y(points[i+2]);
    const color=colorFor(mode,cloud,i);
    c.fillStyle=`rgb(${color&255} ${(color>>>8)&255} ${(color>>>16)&255})`;c.fillRect(x-1,y-1,2,2);
    projected.push([x,y,id]);
  }
  if(ids.length && slice.trace){
    c.beginPath();let active=false;
    for(const [d,z] of slice.trace){
      if(z===null){active=false;continue;}
      if(active)c.lineTo(X(d),Y(z));else c.moveTo(X(d),Y(z));
      active=true;
    }
    c.lineWidth=3.5;c.strokeStyle="#0a0d10";c.stroke();
    c.lineWidth=1.75;c.strokeStyle="#ff713d";c.stroke();
  }
  if(!ids.length){c.fillStyle="#bbc2c6";c.fillText("No points in this strip",(left+right)/2,(top+bottom)/2);}
  return projected;
}

export class Lidar {
  constructor(survey) {
    this.survey=survey;
    this.view=new PointView($("point-cloud"),$("cloud-overlay"),id=>this.inspect(id));
    this.view.onSlice=ids=>{
      set("slice-count",pretty(ids.length));
      this.plotted=slicePlot(this.cloud, ids, $("cloud-mode").value,this.view.slice)?.sort((a,b)=>a[0]-b[0]);
      if(this.selectMiddle && this.plotted?.length){
        this.selectMiddle=false;
        this.view.select(this.plotted[Math.floor(this.plotted.length/2)][2]);
      }else this.inspect(this.view.selected);
    };
    this.observe=new ResizeObserver(()=>this.view.request());
    this.observe.observe($("point-cloud"));
    this.observe.observe($("cloud-chart"));
    this.bind();
  }
  get active(){return this.survey.active && this.survey.mode===5;}

  // Use the current survey for local LAS. The packaged cloud always
  // belongs to the packaged DEM, even after opening a separate site.
  // Render each return at its projected location once. Preserve gaps,
  // using the highest visible return where multiple records hit one pixel.
  pointLayer(ctx,v){
    const frame=this.frame;
    if(!this.cloud || !frame?.overlap)return;
    const mode=$("cloud-mode").value,filter=+$("cloud-filter").value;
    const key=[mode,filter,GRID.left,GRID.top,GRID.step,this.cloud.registration?.epoch].join("/");
    if(this.plan?.key!==key) {
      const xs=frame.corners.map(p=>p[0]),ys=frame.corners.map(p=>p[1]);
      const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
      if(!w || !h)return;
      const length=clamp(Math.sqrt(this.cloud.count)*3,256,1400);
      const scale=length/Math.max(w,h);
      const W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale));
      const canvas=new OffscreenCanvas(W,H),c=canvas.getContext("2d");
      const image=c.createImageData(W,H),u32=new Uint32Array(image.data.buffer);
      const z=new Float64Array(W*H).fill(-Infinity);
      const p=this.cloud.points;
      for(let i=0;i<p.length;i+=4){
        if(filter!==-1 && (p[i+3]>>>16 & 255)!==filter)continue;
        const loc=frame.locate(p[i],p[i+1]);
        if(!loc)continue;
        const px=Math.floor((loc[0]-x)*W/w),py=Math.floor((loc[1]-y)*H/h);
        const color=colorFor(mode,this.cloud,i);
        for(let row=Math.max(0,py-1);row<=Math.min(H-1,py+1);row++){
          for(let col=Math.max(0,px-1);col<=Math.min(W-1,px+1);col++){
            const index=row*W+col;
            if(z[index]<p[i+2]){u32[index]=color;z[index]=p[i+2];}
          }
        }
      }
      c.putImageData(image,0,0);
      this.plan={key,canvas,x,y,w,h};
    }
    const {canvas,x,y,w,h}=this.plan;
    ctx.save();ctx.globalAlpha=+$("returns-opacity").value/100;
    ctx.drawImage(canvas,...v.screen(x,y),w*v.scale,h*v.scale);
    ctx.restore();
  }
  get matched() {return this.cloud && (!GRID.custom || GRID.rim || this.local);}
  get frame(){
    if(!this.matched && ((GRID.custom && !GRID.rim) || this.local))return null;
    const sample={lo:[562000,5115000],hi:[563000,5116000],epsg:6339,registration:{epsg:6339,epoch:2010}};
    return cloudFrame(this.cloud||sample,this.survey.proj);
  }
  get coverage(){
    const frame=this.frame;
    return frame?.overlap ? frame.corners : null;
  }
  get line() {
    const frame=this.frame;
    if(!this.matched || !frame?.overlap || !$("section").checked)return null;
    const ends=this.survey.ends.map(p=>frame.source(...p));
    return clipLine(...ends,this.cloud.lo,this.cloud.hi);
  }
  // Centre the cloud in the visible map, then collect two actual pixels
  // in the footprint. A cancelled measurement leaves the prior line intact.
  toMap(draw) {
    const s=this.survey;
    s.selectScene(this.local || GRID.rim?s.sources.name:"field",0);
    $("field-overlay").focus({preventScroll:true});
    $("map-view").scrollIntoView({block:"nearest"});
    if(!this.coverage){s.notify("No overlapping survey.",true);return;}
    $("footprint").checked=true;$("returns").checked=true;s.controls();
    const f=this.frame, v=s.camera;
    if(draw){
      const xs=f.corners.map(p=>p[0]),ys=f.corners.map(p=>p[1]);
      v.x=(Math.max(...xs)+Math.min(...xs))/2;
      v.y=(Math.max(...ys)+Math.min(...ys))/2;
      v.scale=.81*Math.min(v.w/(Math.max(...xs)-Math.min(...xs)),v.h/(Math.max(...ys)-Math.min(...ys)));
      v.limit();
      s.comparing=false;$("swipe").hidden=true;
      s.cancelMeasure();
      $("measure").click();
      this.drawing=true;
      s.status();s.invalidate(true);
      return;
    }
    const i=this.view.selected*4,p=this.cloud.points;
    const {lo,hi}=this.cloud;
    const q=i>=0?f.locate(p[i],p[i+1]):f.locate((lo[0]+hi[0])/2,(lo[1]+hi[1])/2);
    if(!q || !v.onMap(...q)){s.notify("The selected return is outside this survey.");return;}
    s.locate(q);
    if(f.approximate)s.notify("Approximate location · NAD83(2011) shown in WGS 84");
  }
  accepts(p) {
    const f=this.frame,q=f?.source(...p);
    return q && f.contains(...q);
  }
  refreshLink(){
    const f=this.frame;
    const usable=!!(this.cloud && (this.local?f?.overlap:true));
    set("ground-view",this.local && this.survey.photoOnly?"Show on image":"Show on terrain");
    $("ground-view").hidden=!usable;
    $("draw-strip").hidden=!usable;
    const line=this.line;
    $("slice-direction").hidden=!usable;
    $("slice-direction").options[1].disabled=!line;
    if(!line)$("slice-direction").value="east";
    this.sectionLine=line;
    this.cached=null;
    if(line && this.useDrawing){
      $("slice-direction").value="map";
      $("cloud-plane").checked=true;
      $("cloud-clip").checked=false;
      this.view.lock=false;this.view.select(-1);
      this.selectMiddle=true;
    }
    this.useDrawing=false;
  }
  bind(){
    $("cloud-control").onclick=()=>{
      const id=this.view.selected;
      if(!this.cloud || id<0)return;
      const {registration:g,points:p}=this.cloud;
      const east=p[id*4],north=p[id*4+1];
      const ll=fromGrid(this.survey.wasm,east,north,g.epsg);
      if(!ll){this.survey.notify("This return lies outside the registered grid.",true);return;}
      this.survey.control.inspect({
        name:"LiDAR "+(id+1),source:"LiDAR",classification:(p[id*4+3]>>>16)&255,frame:6319,epoch:g.epoch,model:g.model,kind:"navd88",
        h:p[id*4+2],lon:ll[0],lat:ll[1],grid:{epsg:g.epsg,east,north}
      });
    };
    $("open-cloud").onclick=()=>$("las-file").click();
    $("las-file").onchange=e=>{
      const file=e.target.files[0];e.target.value="";
      if(file)this.load(file);
    };
    $("sample-cloud").onclick=()=>this.load();
    $("cloud-unlock").onclick=()=>{this.view.lock=false;this.view.select(-1);};
    $("cloud-chart").onpointermove=e=>{if (!this.view.lock)this.pickChart(e);};
    $("cloud-chart").onclick=e=>{this.view.lock=this.pickChart(e);};
    $("cloud-chart").onkeydown=e=>{
      if(!this.plotted?.length)return;
      if(e.key==="Escape"){this.view.lock=false;this.view.select(-1);return;}
      if(!["Home","End","ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      const i=this.plotted.findIndex(row=>row[2]===this.view.selected);
      const j=e.key==="Home"?0:e.key==="End"?this.plotted.length-1:
        clamp(i+(e.shiftKey?10:1)*(e.key==="ArrowLeft"?-1:1),0,this.plotted.length-1);
      this.view.lock=true;this.view.select(this.plotted[j][2]);
    };
    for(const id of ["cloud-mode","cloud-filter","cloud-clip","cloud-plane","cloud-size","cloud-gain","slice-at","slice-width"]) {
      $(id).oninput=()=>{
        if (!this.cloud)return;
        if(id==="cloud-filter" || id==="cloud-clip" || $("cloud-clip").checked) {
          this.view.lock=false;this.view.select(-1);
        }
        this.controls();
      };
    }
    $("top-down").onclick=()=>{this.view.reset();this.view.tilt=Math.PI/2;this.view.yaw=0;};
    $("ground-view").onclick=()=>this.toMap(false);
    $("draw-strip").onclick=()=>this.toMap(true);
    $("open-strip").onclick=()=>this.survey.selectScene($("scene").value,5);
    $("slice-direction").onchange=()=>{
      this.view.lock=false;this.view.select(-1);
      $("cloud-plane").checked=$("slice-direction").value==="map";
      this.controls();
    };
  }
  pickChart(e){
    if(!this.plotted)return false;
    const r=$("cloud-chart").getBoundingClientRect();
    let best=15,id=-1;
    for (const [x,y,index] of this.plotted){
      const d=Math.hypot(x+r.left-e.clientX,y+r.top-e.clientY);
      if(d<best){id=index;best=d;}
    }
    if(id<0)return false;
    this.view.select(id);return true;
  }
  async load(file) {
    this.loader?.abort();
    const {signal}=this.loader=new AbortController();
    this.loading=true;
    this.error=null;
    this.fromDialog=$("data-dialog").open;
    $("file-message").removeAttribute("data-error");
    if(this.fromDialog)$("file-inputs").inert=true;
    const message=value=>{
      set("file-message",value);
      if(this.active)this.survey.notify(value);
    };
    message("Reading LAS points…");
    try {
      let data=file;
      if(!data){
        const response=await fetch(new URL("data/rim.las.gz",import.meta.url),{signal});
        if(!response.ok)throw new Error("Crater survey unavailable (HTTP "+response.status+").");
        data=await response.blob();
      }
      const cloud=await readCloud(this.survey.wasm,data,signal,(value,status)=>message(status||"Reading points · "+Math.round(value*100)+"%"));
      signal.throwIfAborted();
      const code=nadZone(cloud.epsg,!file || $("file-realization").checked);
      if(code){
        const epoch=file?$("file-epoch").valueAsNumber:2010;
        const model=file?$("file-geoid").value:"geoid12b";
        if(Number.isFinite(epoch) && (epoch<1||epoch>=10000))throw new Error("Check the NAD83(2011) coordinate epoch.");
        cloud.registration={epsg:code,epoch,model};
      }
      this.plan=null;
      this.cloud=cloud;
      this.view.cloud=cloud;
      this.local=file?.name;
      this.view.local=!!file;
      this.loading=false;
      this.error=null;
      $("cloud-mode").querySelector('[value="rgb"]')?.remove();
      if(cloud.colors)$("cloud-mode").add(new Option("Recorded RGB","rgb"));
      const filters=$("cloud-filter");
      filters.replaceChildren(new Option("All classes","-1"));
      for(const [key,count] of cloud.counts) filters.add(new Option(className(key)+" · "+pretty(count),key));
      this.reset();
      if (this.fromDialog && $("data-dialog").open) {
        $("data-dialog").close();
        document.querySelector('[data-mode="5"]').click();
        $("point-cloud").focus({preventScroll:true});
        $("map-view").scrollIntoView({block:"nearest"});
      }
      if(this.active)this.show();
      set("file-message","Local files stay in this browser.");
    } catch(error) {
      if(signal.aborted)return;
      this.loading=false;this.error=error.message;
      if(this.fromDialog){$("file-inputs").inert=false;$("file-message").setAttribute("data-error","");}
      set("file-message",this.error);if(this.active)this.survey.notify(this.error,true);
    } finally {
      // A map layer can request the example cloud without opening the
      // orbit view. The active dataset may change during the download.
      if(!signal.aborted && !this.active && !this.fromDialog && !file){
        const s=this.survey;
        if(!this.cloud)$("returns").checked=false;
        s.controls();s.invalidate(true);
        if(this.error)s.notify(this.error,true);else s.status();
      }
    }
  }
  reset(){
    if (!this.cloud)return;
    this.view.reset();
    this.cached=null;
    $("slice-direction").value="east";
    $("cloud-mode").selectedIndex=0;$("cloud-filter").selectedIndex=0;
    for(const id of ["cloud-size","cloud-gain","slice-at","slice-width"])$(id).value=$(id).defaultValue;
    $("cloud-clip").checked=$("cloud-plane").checked=false;
    this.controls();
    this.view.select(Math.floor(this.cloud.count/2));
  }
  show(){
    set("survey-location",this.local?"Local point cloud":"Crater rim");
    set("survey-source",this.local?"LAS · Source coordinates":"Mount St. Helens · USGS · 2018");
    set("credit",this.local?"Local LAS · Original scale and units":"USGS 3DEP · WA_FEMAHQ_2018_D18 · 10TES6215");
    set("map-hint","Drag to orbit · Shift + drag to pan · Scroll to zoom · Click to pick a return");
    set("source-detail",this.local || "NAD83(2011) / UTM 10N · 2010.00");
    this.refreshLink();
    $("cloud-units").textContent=this.cloud?.vertical===5703?"m NAVD88":this.local?"Source units":"m NAVD88";
    set("cloud-x-label",this.local?"X":"Easting");set("cloud-y-label",this.local?"Y":"Northing");
    if(!this.cloud){
      set("tile-detail","LAS 1.4");
      if(!this.loading)this.load();
      return;
    }
    const {total,stride,format,epsg,vertical,compressed}=this.cloud;
    const kind=compressed?"LAZ":"LAS";
    if(this.local){
      const horizontal=epsg?"EPSG:"+epsg:"Unregistered";
      const g=this.cloud.registration;
      const epoch=g?Number.isFinite(g.epoch)?" · NAD83(2011) @ "+g.epoch:" · Approximate · No epoch":"";
      set("survey-source",kind+" · "+horizontal+epoch);
      set("credit","Local "+kind+" · "+horizontal+(vertical?" · Height EPSG:"+vertical:" · Source units"));
    }
    set("tile-detail",`${kind} · Format ${format} · ${stride>1?"1/"+stride+" of ":""}${pretty(total)} pts`);
    this.controls();
    this.view.request();
    if(!this.loading)this.survey.notify();
  }
  controls(){
    const {lo,hi,counts}=this.cloud;
    const mode=$("cloud-mode").value;
    const key=$("cloud-key");
    key.replaceChildren();
    if(mode==="rgb"){
      key.textContent=this.cloud.colorShift?"Recorded RGB · 16 bits per channel":"Recorded RGB · 8-bit range";
    } else if(mode==="class"){
      for (const [cls,n] of counts) {
        const el=document.createElement("div");el.className="classes";
        el.style.setProperty("--swatch",classColors[cls] || "#d0b6c2");
        el.textContent=className(cls)+" · "+pretty(n);key.append(el);
      }
    } else {
      const colors=mode==="elevation"?pointsTable:intensityTable;
      const el=document.createElement("div");el.className="stripe";
      const stops=[];
      for(let i=0;i<=8;i++){
        const k=colors[Math.round(i*255/8)];
        stops.push(`rgb(${k&255} ${(k>>8)&255} ${(k>>16)&255})`);
      }
      el.style.background="linear-gradient(90deg,"+stops.join(",")+")";key.append(el);
      const scale=document.createElement("div");scale.className="samples";
      const values=mode==="elevation"?[lo[2].toFixed(1),hi[2].toFixed(1)]:["0","P99 · "+this.cloud.top];
      for(const value of values){const node=document.createElement("span");node.textContent=value;scale.append(node);}
      key.append(scale);
    }
    const y=lo[1]+(hi[1]-lo[1])*(+$("slice-at").value/100);
    const half=(hi[1]-lo[1])*(+$("slice-width").value/200);
    const unit=this.local && !this.frame?"":" m";
    const line=$("slice-direction").value==="map"?this.sectionLine:null;
    if(line && !this.cached){
      const s=this.survey;
      this.cached={stations:stations(s.wasm,this.cloud,line),trace:groundTrace(s,this.cloud,this.frame,line)};
    }
    this.view.slice={y,half,line,...(line?this.cached:null)};
    this.view.showSlice=$("cloud-plane").checked;
    $("slice-at").parentElement.hidden=!!line;
    set("slice-axis",line?"A — B":"W — E");
    set("slice-coordinate",line?"From A":this.local?"Y":"Northing");
    set("slice-y",line?line.start.toFixed(0)+"–"+line.end.toFixed(0)+" m":y.toFixed(1));
    $("slice-dem").hidden=!(line && this.cached.trace);
    $("cloud-chart").setAttribute("aria-label",line?"Laser returns by station from A to B, in metres.":"West to east cross-section of laser returns.");
    const conflict=line && GRID.unit==="NAVD88" && this.cloud.vertical===5703 && traceConflict(GRID.registration,this.cloud.registration);
    const alignment=line && this.frame.approximate?" Approximate NAD83 to WGS 84 alignment.":"";
    set("slice-note",line?(conflict||"Distance along the line in the cloud grid.")+alignment:"");
    $("slice-note").hidden=!line;
    set("slice-span",(2*half).toFixed(1)+unit);
    set("slice-at-val",$("slice-at").value+"%");set("slice-width-val",(2*half).toFixed(1)+unit);
    set("cloud-size-val",$("cloud-size").value+" px");set("cloud-gain-val",$("cloud-gain").value+"×");
    this.survey.sliders();
    this.view.request();
  }
  crosshair(id){
    const hit=id>=0 && this.plotted?.find(v=>v[2]===id);
    $("cloud-cursor").hidden=!hit;
    if(hit){
      const plot=$("cloud-chart");
      $("cloud-cursor").style.transform=`translate(${hit[0]+plot.offsetLeft}px,${hit[1]+plot.offsetTop}px)`;
    }
  }
  inspect(id){
    this.crosshair(id);
    const g=this.cloud?.registration;
    const enabled=g?.epoch===2010 && g.model && this.cloud.vertical===5703;
    $("cloud-control").hidden=!enabled;
    $("cloud-control").disabled=id<0;
    $("cloud-reference").hidden=!g || !!enabled || this.cloud.vertical!==5703;
    if(!$("cloud-reference").hidden)set("cloud-reference","Control requires epoch 2010.00 and a documented geoid. Set these in Open data.");
    const line=this.view.slice?.line;
    $("station-row").hidden=!line || id<0;
    if(line && id>=0 && 2*id<this.view.slice.stations.length) {
      const along=this.view.slice.stations[2*id],across=this.view.slice.stations[2*id+1];
      set("station-value",along.toFixed(1)+" m / "+across.toFixed(1)+" m");
    }
    if(id<0) {
      for(const k of ["height","x","y","intensity","class","return"])set("cloud-"+k,"—");
      return;
    }
    const p=this.cloud.points,i=id*4,attr=p[i+3];
    set("cloud-height",p[i+2].toFixed(2));set("cloud-x",p[i].toFixed(2));
    set("cloud-y",p[i+1].toFixed(2));set("cloud-intensity",attr&65535);
    set("cloud-class",className((attr>>>16)&255));set("cloud-return",((attr>>>24)&15)+" of "+(attr>>>28));
  }
  csv(){
    const {line,stations}=this.view.slice;
    const colors=this.cloud.colors;
    const rows=["x,y,z,intensity,classification,return_number,number_of_returns"+(line?",station_m,offset_m":"")+(colors?",red,green,blue":"")];
    for(const id of this.view.stripe){
      const i=id*4,p=this.cloud.points,a=p[i+3];
      const row=[p[i],p[i+1],p[i+2],a&65535,(a>>>16)&255,(a>>>24)&15,a>>>28];
      if(line)row.push(stations[id*2],stations[id*2+1]);
      if(colors)row.push(colors[id*3],colors[id*3+1],colors[id*3+2]);
      rows.push(row.join(","));
    }
    return rows.join("\r\n")+"\r\n";
  }
}
