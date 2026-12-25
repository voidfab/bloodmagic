export async function timeline(){
  const response=await fetch(new URL("../web_map_studio/atlas_time.wasm",import.meta.url));
  if(!response.ok)throw Error("Could not load the comparison module.");
  const {instance,module}=await WebAssembly.instantiate(await response.arrayBuffer(),{});
  return {...bridge(instance.exports),module};
}

// Put both sources and their difference in a single allocation. Return a
// copy of the result so that a later comparison cannot detach the field.
export function bridge(wasm){
  let ptr=0,capacity=0;
  function release(){
    if(ptr)wasm.blood_free(ptr,capacity);
    ptr=capacity=0;
  }
  function reserve(samples){
    const size=56+samples*12;
    if(capacity>=size)return;
    release();
    ptr=wasm.blood_alloc(size,8)>>>0;
    if(!ptr)throw RangeError("Insufficient comparison memory.");
    capacity=size;
  }
  function period(date){
    if(typeof date!=="string"||!/^\d{4}-\d\d(-\d\d)?$/.test(date))throw Error("Use a calendar date.");
    const [y,m,d=0]=date.split("-").map(Number);
    reserve(0);
    if((date.length===10&&!d)||!wasm.acquired(y,m,d,ptr,2))throw Error("Invalid date "+date+".");
    const [first,last]=new Uint32Array(wasm.memory.buffer,ptr,2);
    return {first,last};
  }
  function compare(data,a,b,threshold){
    const first=data.frames[a],last=data.frames[b],n=data.n,size=n*n;
    if(!first||!last||!Number.isInteger(n)||n<2||n>2048||!Number.isFinite(threshold))
      throw RangeError("Invalid comparison.");
    const image=data.kind==="image";
    const left=image?first.rgba:first.z,right=image?last.rgba:last.z;
    const count=image?size*4:size;
    if(left?.length!==count||right?.length!==count)throw Error("Both dates must use the same grid.");
    reserve(size);
    const Scalar=image?Uint8Array:Float32Array;
    const memory=wasm.memory.buffer,start=ptr+56,len=4*size,out=start+2*len;
    new Scalar(memory,start,count).set(left);
    new Scalar(memory,start+len,count).set(right);
    const pairs=[start,count,start+len,count,out,size,ptr];
    const ok=image?wasm.photo(threshold,...pairs,3)
      :wasm.measure(n,n,data.step**2,threshold,...pairs,7);
    if(!ok)throw Error("Invalid survey grid or threshold.");
    const diff=new Float32Array(wasm.memory.buffer,out,size).slice();
    const values=new Float64Array(wasm.memory.buffer,ptr,7);
    if(image){
      const [measured,changed,mean]=values;
      return {diff,threshold,measured,changed,mean:measured?mean:null,coverage:measured/size};
    }
    const [extent,measured,rise,fall,gain,loss,nodes]=values;
    return {diff,threshold,extent,measured,rise,fall,gain,loss,nodes,
      coverage:measured/extent,net:measured?gain-loss:null};
  }
  return {period,compare,dispose:release};
}

// Each label denotes a distinct observation, even when intervals are
// unequal. Never interpolate a date or assign a day to a monthly product.
export function chronological(frames,clock){
  const list=frames.map(f=>({...f,...clock.period(f.date)})).sort((a,b)=>a.first-b.first);
  for(let i=1;i<list.length;i++)if(list[i-1].last>=list[i].first)
    throw Error("Choose distinct, non-overlapping acquisition dates.");
  return list;
}
