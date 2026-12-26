import {local} from "./sources.js";

self.onmessage=async e=>{
  try{
    const data=await local(e.data.file,e.data.position);
    const transfer=[];
    if(data.terrain)transfer.push(data.terrain.z.buffer);
    else if(data.volume)transfer.push(data.volume.slices[0].codes.buffer);
    else for(const site of data.stations){
      transfer.push(site.clock.buffer);
      for(const ch of site.channels)for(const field of Object.values(ch)){
        if(ArrayBuffer.isView(field))transfer.push(field.buffer);
      }
    }
    self.postMessage({data},transfer);
  }catch(error){self.postMessage({error:error.message})}
};
