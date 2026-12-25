import {decodeNode} from "./copc-codec.js";

async function module(){
  const response=await fetch(new URL("./map_laz.wasm?nodes=1",import.meta.url));
  if(!response.ok)throw Error("Unable to open the point decoder.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  return instance.exports;
}

let prefix,codec;
self.onmessage=async({data})=>{
  try{
    if(data.prefix){prefix=data.prefix;return;}
    codec??=await module();
    const raw=decodeNode(codec,prefix,data.chunk,data.count);
    self.postMessage({raw},[raw.buffer]);
  }catch(e){
    self.postMessage({error:e instanceof WebAssembly.RuntimeError?"Invalid or oversized COPC point data.":e.message});
  }
};
