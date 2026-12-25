import {gridData} from "./island-grid.js";

let atlas;
self.onmessage=async e=>{
  const {seed}=e.data;
  try{
    atlas??=fetch("atlas_island.wasm").then(async r=>{
      if(!r.ok)throw Error("Terrain module unavailable.");
      return (await WebAssembly.instantiate(await r.arrayBuffer())).instance.exports;
    });
    const data=gridData(await atlas,seed);
    self.postMessage({data},[data.z,data.east,data.north,data.extra,data.visible].map(a=>a.buffer));
  }catch(error){
    atlas=null;
    self.postMessage({error:error.message});
  }
};
