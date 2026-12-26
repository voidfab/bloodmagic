// The file is a gzip stream with one JSON header line followed by byte
// grids in sweep / ray / slant-range order. No external references.
export async function bounded(stream,limit){
  const source=stream.getReader(),parts=[];
  let size=0;
  try{
    for(;;){
      const {value,done}=await source.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit)throw Error("The data exceeds the read limit.");
      parts.push(value);
    }
  }catch(error){
    await source.cancel().catch(()=>{});
    throw error;
  }finally{source.releaseLock()}
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}
  return bytes;
}

const between=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&between(n,lo,hi);
const check=ok=>{if(!ok)throw Error("Invalid radar volume. Use a complete Field Signals conversion.")};

export function unpack(bytes){
  const end=bytes.indexOf(10);
  check(end>0&&end<=1048576);
  const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,end)));
  check(v?.version===1&&typeof v.station==="string"&&/^[A-Z0-9]{4}$/.test(v.station));
  check(between(v.lon,-180,180)&&between(v.lat,-90,90)&&integer(v.start,0,253402300799999)&&
        integer(v.end,v.start,Math.min(v.start+3600000,253402300799999))&&Array.isArray(v.slices)&&integer(v.slices.length,1,32));
  check(Array.isArray(v.points)&&v.points.length<=12);
  for(const p of v.points){
    check(typeof p?.name==="string"&&/^[\w .-]{1,24}$/.test(p.name)&&between(p.b,0,360)&&
          between(p.d,0,150)&&between(p.lon,-180,180)&&between(p.lat,-90,90));
  }
  let offset=end+1,last=0;
  for(const s of v.slices){
    check(s&&integer(s.id,last+1,1024)&&integer(s.cols,1,4096)&&between(s.step,.01,10)&&between(s.offset,0,150)&&
          s.offset+(s.cols-1)*s.step<=150.000001&&between(s.tilt,-5,85));
    last=s.id;
    check(Array.isArray(s.az)&&Array.isArray(s.el)&&Array.isArray(s.ms));
    const n=s.az.length;
    check(integer(n,90,2048)&&s.el.length===n&&s.ms.length===n);
    for(let i=0;i<n;i++){
      check(between(s.az[i],0,360)&&between(s.el[i],-5,85)&&integer(s.ms[i],v.start,v.end));
      const separation=s.az[i]-(i?s.az[i-1]:s.az[n-1]-360);
      check(separation>0&&separation<=2.1);
    }
    s.codes=bytes.subarray(offset,offset+n*s.cols);
    check(s.codes.length===n*s.cols);
    offset+=n*s.cols;
  }
  check(offset===bytes.length&&bytes.length-end-1<=16777216);
  return v;
}

export async function readRadar(stream){
  const bytes=await bounded(stream.pipeThrough(new DecompressionStream("gzip")),17825793);
  return unpack(bytes);
}

export function nearest(s,angle){
  const b=(angle%360+360)%360;
  let lo=0,hi=s.az.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(s.az[mid]<b)lo=mid+1;
    else hi=mid;
  }
  const left=(lo+s.az.length-1)%s.az.length,right=lo%s.az.length;
  return (b-s.az[left]+360)%360 < (s.az[right]-b+360)%360?left:right;
}
export function probe(kernel,s,angle,ground){
  const ray=nearest(s,angle),slant=kernel.range(s.el[ray],ground);
  const gate=Math.round((slant-s.offset)/s.step);
  const inside=slant>=0&&gate>=0&&gate<s.cols;
  const code=inside?s.codes[ray*s.cols+gate]:0;
  const km=inside?s.offset+s.step*gate:null;
  const pos=inside?kernel.beam(s.el[ray],km,s.step,1):null;
  return {ray,gate:inside?gate:null,bearing:s.az[ray],tilt:s.el[ray],time:s.ms[ray],
          dbz:code?code/2-33:null,slant:km,ground:pos?.[0]??null,height:pos?.[1]??null};
}
