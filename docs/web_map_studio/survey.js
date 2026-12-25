import {PMTiles} from "./pmtiles.js";

export const HALF=20037508.342789244;
export const WORLD=2*HALF;
export const SAMPLE=Object.freeze({
  custom:false,name:null,z:13,x:1312,y:2904,width:2048,height:1536,
  left:1312*WORLD/8192-HALF,top:HALF-2904*WORLD/8192,step:WORLD/2097152,
  low:395,high:2534,unit:"NAVD88",
});
export const GRID={...SAMPLE};

export function mercator(lon,lat) {
  const phi=Math.max(-85.0511287798066,Math.min(85.0511287798066,lat))*Math.PI/180;
  return [lon*HALF/180,6378137*Math.asinh(Math.tan(phi))];
}
export function geographic(e,n) {
  return [e*180/HALF,180/Math.PI*Math.atan(Math.sinh(n/6378137))];
}
export function pixel(lon,lat,frame=GRID) {
  const [e,n]=mercator(lon,lat);
  return [(e-frame.left)/frame.step,(frame.top-n)/frame.step];
}
export function position(x,y,frame=GRID) {
  return geographic(frame.left+x*frame.step,frame.top-y*frame.step);
}

// Metric length of the Web Mercator pixel along each local WGS 84 axis.
// Use the ellipsoid's prime vertical and meridional radii independently.
export function spacing(y,frame=GRID) {
  const lat = position(0,y,frame)[1] * Math.PI / 180;
  const e2 = 0.0066943799901413165, d = 1 - e2 * Math.sin(lat) ** 2;
  const east = frame.step * Math.cos(lat) / Math.sqrt(d);
  return [east, east * (1 - e2) / d];
}

export function projection(wasm) {
  const pair = new Float64Array(wasm.memory.buffer, wasm.survey_xy(), 2);
  return {
    wasm,
    utm: (lon,lat,epsg=0) => {
      const zone = wasm.survey_utm(lon,lat,epsg);
      return zone ? [pair[0],pair[1],zone] : null;
    },
    lonlat: (x,y,epsg) => wasm.survey_lonlat(x,y,epsg) ? [...pair] : null,
  };
}

// Every file is a small local excerpt. Read it once instead of making up to
// 48 HTTP requests. Use the same index and byte ranges as user-opened files.
export async function mosaic(name, z = SAMPLE.z) {
  // Mosaic reads also need an independent cache key after range-based inspection.
  const response = await fetch(new URL(`data/${name}.pmtiles?mosaic=1`, import.meta.url));
  if (!response.ok) throw new Error(`${name}.pmtiles • HTTP ${response.status}`);
  const archive = await PMTiles.open(await response.blob());
  const scale = 2 ** (SAMPLE.z - z);
  const w = SAMPLE.width / scale, h = SAMPLE.height / scale;
  const canvas = new OffscreenCanvas(w,h);
  const ctx = canvas.getContext("2d", {willReadFrequently: true});
  for (let y = 0; y < h; y += 256) {
    const row = [];
    for (let x = 0; x < w; x += 256) {
      row.push((async () => {
        const bytes = await archive.tile(z, SAMPLE.x / scale + x / 256, SAMPLE.y / scale + y / 256);
        if (!bytes) throw new Error(`Missing ${name} tile`);
        const bitmap = await createImageBitmap(new Blob([bytes]), {colorSpaceConversion:"none"});
        ctx.drawImage(bitmap,x,y);
        bitmap.close();
      })());
    }
    await Promise.all(row);
  }
  return ctx;
}

export function elevations(ctx) {
  const {width, height} = ctx.canvas;
  const bytes = ctx.getImageData(0,0,width,height).data;
  const output = new Float32Array(width * height);
  for (let i = 0; i < output.length; i++) {
    const j = i * 4;
    output[i] = bytes[j] * 256 + bytes[j+1] + bytes[j+2] / 256 - 32768;
  }
  return output;
}

// x and y are fractional, corner-origin raster coordinates. A pixel centre
// therefore has coordinates (i + .5, j + .5).
export function heightAt(values, x, y, w=GRID.width, h=GRID.height, strict=false) {
  if (!(x >= 0 && y >= 0 && x < w && y < h)) return null;
  const a = Math.min(w-1, Math.max(0,x-.5)), b = Math.min(h-1, Math.max(0,y-.5));
  const i = Math.floor(a), j = Math.floor(b), k = j*w + i;
  const dx = i < w-1 ? 1 : 0, dy = j < h-1 ? w : 0;
  const fx=a-i,fy=b-j;
  const p=values[k],q=values[k+dx],r=values[k+dy],s=values[k+dx+dy];
  if(Number.isFinite(p+q+r+s))return (p+(q-p)*fx)*(1-fy)+(r+(s-r)*fx)*fy;
  const weights=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy];
  let sum=0,total=0;
  for(const [idx,value] of [p,q,r,s].entries()) {
    if(Number.isFinite(value)){sum+=weights[idx]*value;total+=weights[idx];}
    else if(strict&&weights[idx]>1e-12)return null;
  }
  return total>0 ? sum/total : null;
}
