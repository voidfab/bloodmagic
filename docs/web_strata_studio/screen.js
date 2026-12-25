import {clamp} from "./geometry.js";

// Identical stop positions and interpolation for the shader, the Canvas
// fallback and the legend. A spectrum encodes height, never time or speed.
const spectrum=[[0,"#13266b"],[.18,"#00b6ee"],[.38,"#5355ff"],
  [.60,"#f038ac"],[.81,"#ff6929"],[1,"#fff493"]];
export function stops(colors,spectral){
  return spectral?spectrum:[[0,colors.ink],[.4,colors.light],[.71,colors.ice],[.94,colors.spot],[1,colors.spot]];
}
export function pigments(colors,spectral){
  const table=stops(colors,spectral);
  const result=new Float32Array(24);
  for(let i=0;i<6;i++){
    const [t,color]=table[i]??[2,colors.spot];
    for(let k=0;k<3;k++)result[4*i+k]=parseInt(color.slice(1+2*k,3+2*k),16)/255;
    result[4*i+3]=t;
  }
  return result;
}
export function dotColor(table,t){
  let i=4;
  while(i<20&&t>table[i+3])i+=4;
  const f=clamp((t-table[i-1])/(table[i+3]-table[i-1]));
  const s=f*f*(3-2*f);
  return "rgb("+[0,1,2].map(j=>Math.round(255*(table[i+j-4]*(1-s)+table[i+j]*s))).join(",")+")";
}
