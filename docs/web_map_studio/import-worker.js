import {importSurvey} from "./ingest.js";

async function asset(name){
  try {
    const response=await fetch(new URL("data/"+name,import.meta.url));
    if(response.ok)return new File([await response.blob()],name);
  } catch {
    // Network failures and an absent file share the same recovery path.
  }
  throw new Error("Crater survey unavailable. Close this window to use the regional map, or check your connection and select Crater rim again.");
}

// Use the same GeoTIFF and world-file registration as local imports. Keep
// both source resolutions and leave the regional map in its own dataset.
async function crater(module){
  const [dem,photo,world]=await Promise.all(["rim-elevation.tif","rim-aerial.jpg","rim-aerial.jgw"].map(asset));
  const result=await importSurvey({module,files:[dem],unit:"auto"});
  const aerial=await importSurvey({module,files:[photo,world],epsg:32610,target:result.frame});
  Object.assign(result.frame,{name:"Crater rim",rim:true,source:"USGS 3DEP · 1 m · NAVD88",credit:"USGS 3DEP · WA_FEMAHQ_2018_D18"});
  Object.assign(aerial.frame,{aerial:true,credit:"USGS / USDA · NAIP"});
  result.aerial=aerial;
  return result;
}

self.onmessage=async({data})=>{
  try {
    const result=data.rim?await crater(data.module):await importSurvey(data);
    const transfer=result.values ? [result.values.buffer,result.original.values.buffer] : [result.image];
    if(result.aerial)transfer.push(result.aerial.image);
    postMessage(result,transfer);
  } catch(error) {
    postMessage({error:error.message});
  }
};
