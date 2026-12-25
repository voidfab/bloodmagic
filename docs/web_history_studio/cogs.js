// Immutable 10 m Sentinel-2 true-colour COGs published by Element 84.
// Construct only the documented asset URL for an explicit scene ID.
// User-entered addresses are never included in a report or shared link.
const root="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/";

export function sceneAddress(id){
  const parts=/^S2[ABC]_(\d{2})([A-Z])([A-Z]{2})_(\d{4})(\d\d)(\d\d)_\d+_L2A$/.exec(id);
  if(!parts)throw Error("Invalid Sentinel-2 item ID.");
  const [,zone,band,tile,year,month]=parts;
  return root+[Number(zone),band,tile,year,Number(month),id,"TCI.tif"].join("/");
}

export function sentinel(input){
  if(typeof input!=="string"||!input.startsWith(root))return null;
  const id=input.split("/").at(-2);
  if(sceneAddress(id)!==input)throw Error("Use the 10 m true-colour TCI.tif asset for a Sentinel-2 scene.");
  return {id,date:id.split("_")[2].replace(/(\d{4})(\d\d)(\d\d)/,"$1-$2-$3")};
}

export const powell=["S2A_12SWG_20230417_0_L2A","S2B_12SWG_20230628_0_L2A","S2A_12SWG_20230805_0_L2A"];

export function exampleWindow(sheets){
  if(sheets.length===powell.length&&sheets.every((s,i)=>s.scene?.id===powell[i]&&
    s.meta.width===10980&&s.meta.height===10980&&s.meta.epsg===32612)){
    return {ref:0,x:2048,y:5120,n:1024,title:"Lake Powell"};
  }
}

export function attribution(sheets,custom=""){
  const years=Array.from(new Set(sheets.filter(s=>s.scene).map(s=>s.scene.date.slice(0,4)))).sort();
  const source=years.length?"Contains modified Copernicus Sentinel data "+years.join(", "):"";
  return !source||custom.includes(source)?custom:source+(custom?"  /  "+custom:"");
}
