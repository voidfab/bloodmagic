import {clamp} from "./drawing.js";
import {nearest} from "./volume.js";

const colours=[[0,6,11,19],[9,18,35,51],[16,22,63,92],[22,29,122,170],[28,94,202,237],[33,224,245,240],[37,255,180,91],[43,251,81,27],[48,179,44,30],[54,255,191,201]];
function rgb(v){
 let i=1;while(i<colours.length-1&&colours[i][0]<v)i++;
 const a=colours[i-1],b=colours[i],t=clamp((v-a[0])/(b[0]-a[0]),0,1);
 return a.slice(1).map((a,i)=>Math.round(a+(b[i+1]-a)*t));
}
const pal=Array.from({length:256},(_,i)=>i?rgb(i/2-33):[6,10,14]);
export const ramp=Uint8Array.from(pal.flatMap(([r,g,b])=>[r,g,b,255]));
const lut=new Uint32Array(pal.map(([r,g,b])=>0xff000000|b<<16|g<<8|r));
export const css=pal.map(([r,g,b])=>'rgb('+[r,g,b].join(',')+')');

// The plan is sampled at pixel centres. Cache only the discrete angular
// lookup. The section and point inspector always use the full azimuth.
export function raster(s,side){
  const r=6371*4/3,rad=Math.PI/180,scale=300/side;
  const bytes=new Uint32Array(side*side);
  const lookup=Uint16Array.from({length:36000},(_,i)=>nearest(s,i/100));
  const cos=s.el.map(t=>Math.cos(t*rad)),sin=s.el.map(t=>Math.sin(t*rad));
  for(let y=0;y<side;y++){
    const north=(side/2-y-.5)*scale;
    for(let x=0;x<side;x++){
      const east=(x+.5-side/2)*scale,d=Math.sqrt(north*north+east*east);
      if(d>150)continue;
      const b=Math.round(Math.atan2(east,north)/rad*100+36000)%36000;
      const i=lookup[b],arc=Math.tan(d/r);
      const slant=r*arc/(cos[i]-sin[i]*arc);
      const j=Math.round((slant-s.offset)/s.step);
      const v=j>=0&&j<s.cols?s.codes[i*s.cols+j]:0;
      bytes[y*side+x]=lut[v];
    }
  }
  return new Uint8ClampedArray(bytes.buffer);
}
