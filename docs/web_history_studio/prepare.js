// Background replay preparation only. The posted payloads are numeric
// grids. This worker has no source URLs, file handles or UI state.
import {bridge} from "./change.js";
import {lighting} from "./relief.js";

let clock,base;
self.onmessage=({data})=>{
  if(data.module){
    clock=bridge(new WebAssembly.Instance(data.module,{}).exports);
    return;
  }
  if(data.reset){
    base=null;clock.dispose();
    return;
  }
  const {batch,index,n,step,kind,first,next,threshold,relief}=data;
  if(first)base=first;
  const result=clock.compare({n,step,kind,frames:[base,next]},0,1,threshold);
  const light=relief?lighting(next.z,n,step):null;
  self.postMessage({batch,index,result,light},light?[result.diff.buffer,light.buffer]:[result.diff.buffer]);
};
