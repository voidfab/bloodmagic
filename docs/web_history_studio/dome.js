import {unpack} from "../web_map_studio/pmtiles.js";

export async function fetchSample(name,signal){
  try{
    const result=await fetch(new URL("./data/"+name,import.meta.url),{signal});
    if(result.ok)return result;
  }catch(e){
    if(signal?.aborted)throw e;
  }
  throw Error("Could not load the survey series. Check your connection and select it again.");
}

// Each frame is independent. Missing nodes remain missing even when a
// neighbouring date has coverage. Preserve the acquisition precision.
export async function decodeDome(meta,bytes){
  const {base,n,west,north,frames,step,epsg,vertical}=meta;
  if(meta.format!==1||n!==481||step!==2||frames.length!==27)throw Error("Invalid dome survey index.");
  const size=n*n,length=size*2*frames.length;
  const raw=await unpack(bytes,2,length);
  if(raw.length!==length)throw Error("Incomplete dome measurements.");
  const q=new Uint16Array(size);
  const layers=frames.map((frame,index)=>{
    const z=new Float32Array(size);
    let count=0;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*n+i,offset=index*size*2+k;
      const pred=(i?q[k-1]:0)+(j?q[k-n]:0)-(i&&j?q[k-n-1]:0);
      q[k]=pred+raw[offset]+(raw[offset+size]<<8);
      if(q[k])count++;
      z[k]=q[k]?base+q[k]/100:NaN;
    }
    if(count!==frame.valid)throw Error("Survey coverage differs from the index.");
    return {...frame,z};
  });
  return {id:"dome",title:"St. Helens",subtitle:"Lava dome",kind:"surface",
    reference:"https://doi.org/10.3133/ofr20081169",credit:"USGS  /  OFR 2008–1169",n,step,west,north,epsg,vertical,
    datum:"NAVD88",frames:layers,zero:2010,interval:10,threshold:5,extent:200,
    start:[0,26],mark:[179,264],yaw:-.605,pitch:.745};
}

export async function dome(signal){
  const [meta,data]=await Promise.all([
    fetchSample("dome.json",signal).then(r=>r.json()),
    fetchSample("dome.bin",signal).then(r=>r.arrayBuffer())
  ]);
  return decodeDome(meta,new Uint8Array(data));
}
