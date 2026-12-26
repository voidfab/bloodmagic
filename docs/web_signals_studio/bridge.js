// Reuse one aligned allocation. Views returned from envelope and beam are
// owned copies so a second chart, or a memory growth, cannot invalidate them.
export async function signals(){
  const response=await fetch(new URL("../web_map_studio/atlas_signals.wasm",import.meta.url));
  if(!response.ok)throw Error("Could not load the field module.");
  return bridge((await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports);
}

export function bridge(wasm){
  let ptr=0,capacity=0;
  function release(){
    if(ptr)wasm.blood_free(ptr,capacity);
    ptr=capacity=0;
  }
  function reserve(n){
    if(n>capacity){
      release();
      ptr=wasm.blood_alloc(n,8)>>>0;
      if(!ptr)throw RangeError("Insufficient memory for the requested field.");
      capacity=n;
    }
    return wasm.memory.buffer;
  }
  function beam(tilt,offset,step,count){
    if(!Number.isSafeInteger(count)||count<1||count>4096)throw RangeError("Invalid beam length.");
    const memory=reserve(count*16);
    if(!wasm.beam(tilt,offset,step,ptr,count*2))throw RangeError("Invalid beam geometry.");
    return new Float64Array(memory,ptr,count*2).slice();
  }
  const ms=t=>{
    if(!Number.isSafeInteger(t)||t<0)throw Error("Expected non-negative whole milliseconds.");
    return BigInt(t);
  };
  function envelope(series,start,end,width,gap=series.gap){
    const {times,values}=series,n=times.length;
    if(!(times instanceof BigUint64Array)||!(values instanceof Float64Array)||n!==values.length||
       n>1_000_000||!Number.isInteger(width)||width<1||width>16384)throw RangeError("Invalid trace dimensions.");
    const buffer=reserve(16*n+20*(width+1));
    const out=ptr+16*n,meta=out+20*width;
    new BigUint64Array(buffer,ptr,n).set(times);
    new Float64Array(buffer,ptr+8*n,n).set(values);
    if(!wasm.envelope(ms(start),ms(end),ms(gap),ptr,n,ptr+8*n,n,out,5*width,meta,5))
      throw Error("Invalid observation order, interval or value.");
    const [count,missing,gaps,low,high]=new Uint32Array(buffer,meta,5);
    return {count,missing,gaps,low,high,columns:new Uint32Array(buffer,out,5*width).slice()};
  }
  // Independent from the transient chart arena. A channel is copied once
  // when the comparison opens. Each subsequent query reads five words.
  function index(series){
    const {times,values}=series,n=times.length,gap=ms(series.gap);
    if(!(times instanceof BigUint64Array)||!(values instanceof Float64Array)||n!==values.length||n>1_000_000){
      throw RangeError("Invalid indexed trace dimensions.");
    }
    const words=wasm.signal_index_words(n)>>>0;
    const bytes=16*n+4*(words+5);
    let base=wasm.blood_alloc(bytes,8)>>>0;
    if(!base)throw RangeError("Insufficient memory for the interval index.");
    const table=base+16*n,meta=table+4*words;
    function release(){
      if(base)wasm.blood_free(base,bytes);
      base=0;
    }
    try{
      const buffer=wasm.memory.buffer;
      new BigUint64Array(buffer,base,n).set(times);
      new Float64Array(buffer,base+8*n,n).set(values);
      if(!wasm.index_signals(base,n,base+8*n,n,gap,table,words))throw Error("Invalid observation order or value.");
    }catch(e){release();throw e;}
    function stats(start,end){
      if(!base)throw Error("Interval index closed.");
      if(!wasm.indexed_stats(ms(start),ms(end),gap,base,n,base+8*n,n,table,words,meta,5)){
        throw Error("Invalid indexed time interval.");
      }
      const [count,missing,gaps,low,high]=new Uint32Array(wasm.memory.buffer,meta,5);
      return {count,missing,gaps,low,high};
    }
    return {stats,release};
  }
  function state(recorded,stamp,now,maxAge){
    if(stamp==null)return "Missing";
    return ["Recorded","Current","Stale","Future"][wasm.freshness(recorded,ms(stamp),ms(now),ms(maxAge))];
  }
  function stationOffset(origin,site){
    if(!origin||!site)return null;
    const buffer=reserve(16);
    if(!wasm.station_offset(origin.lon,origin.lat,site.lon,site.lat,ptr,2))return null;
    const [b,d]=new Float64Array(buffer,ptr,2);
    return {b,d};
  }
  return {envelope,index:wasm.indexed_stats?index:null,state,beam,range:wasm.range,stationOffset,release};
}
