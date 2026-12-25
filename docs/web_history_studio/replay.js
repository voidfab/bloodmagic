import {snowCounts} from "./satellite.js";

const budget=32*1024*1024;

// A series is capped at eight million samples. Cache one field per B
// for the current A and threshold. Never build a quadratic table of
// pairings. A direct user selection always takes priority over prefetch.
export function replay(clock){
  let worker,data,a,threshold,batch=0,job=0,sent=-1,inFlight=false;
  const pairs=new Map();
  function stop(){
    worker?.terminate();worker=null;
    clearTimeout(job);job=0;inFlight=false;
  }
  function send(payload){
    try{worker?.postMessage(payload);}catch{stop();}
  }
  if(clock.module&&typeof Worker!=="undefined"){
    try{
      worker=new Worker(new URL("./prepare.js",import.meta.url),{type:"module"});
      worker.onerror=e=>{e.preventDefault();stop();};
      worker.onmessage=({data:done})=>{
        inFlight=false;
        if(done.batch===batch&&data){
          if(done.light)data.frames[done.index].light??=done.light;
          if(!pairs.has(done.index))pairs.set(done.index,done.result);
        }
        next();
      };
      send({module:clock.module});
    }catch{stop();}
  }
  function reset(){
    clearTimeout(job);job=0;
    if(data)send({reset:true});
    data=null;pairs.clear();batch++;
  }
  function next(){
    if(!worker||!data||inFlight||job)return;
    const {n,step,kind,frames}=data;
    if((frames.length-a-1)*n*n*4>budget)return;
    let index=a+1;
    while(index<frames.length&&pairs.has(index))index++;
    if(index===frames.length)return;
    const read=f=>kind==="surface"?{z:f.z}:{rgba:f.rgba};
    const first=sent===batch?undefined:read(frames[a]);
    sent=batch;inFlight=true;
    send({batch,first,index,n,step,kind,threshold,next:read(frames[index]),
      relief:kind==="surface"&&!frames[index].light});
  }
  function compare(series,early,late,band){
    if(series!==data||early!==a||threshold!==band){
      reset();data=series;a=early;threshold=band;
      if(worker&&data.frames.length>2)job=setTimeout(()=>{job=0;next();},120);
    }
    const result=pairs.get(late)??clock.compare(data,early,late,threshold);
    if(data.classified&&!result.snow)
      result.snow=snowCounts(data.frames[early].codes,data.frames[late].codes);
    if((data.frames.length-a-1)*result.diff.byteLength<=budget)pairs.set(late,result);
    return result;
  }
  return {compare,reset,stop};
}
