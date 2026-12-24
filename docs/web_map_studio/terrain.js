import {GRID, spacing, heightAt} from "./survey.js";

// Stops are shared by the Blood lookup table and the on-screen legend.
export const palettes = {
  terrain: ["#354f50","#49635c","#687568","#87856e","#a0957a","#b39e80","#bca68c","#ccbaa2","#ded4c1","#faf9ef"],
  slate: ["#1c343c","#39525d","#526675","#7d8b91","#adaea9","#d5cdbf","#f5efe1"],
  hillshade: ["#142129","#344249","#687377","#a2a9a8","#d3d4ca","#fffdef"],
  slope: ["#273e47","#528481","#a4bba0","#eaca79","#f09448","#d65638","#8f2f3f","#682745","#352935","#211e26"],
  ndvi: ["#162941","#244967","#4c7894","#8ca6af","#928c85","#c3a787","#d4bf82","#9eaf65","#538953","#185448","#0b3231"],
  height: ["#173c53","#409dab","#d0d494","#e89b50","#ed5728","#fff0ce"]
};

export function ramp(stops) {
  const table = new Uint8ClampedArray(1024);
  const rgb = stops.map(s => [1,3,5].map(i => parseInt(s.slice(i,i+2),16)));
  for (let i = 0; i < 256; ++i) {
    const v = i / 255 * (rgb.length-1);
    const j = Math.min(rgb.length - 2, Math.floor(v));
    for (let k = 0; k < 3; ++k) table[i*4+k] = rgb[j][k] + (v-j)*(rgb[j+1][k] - rgb[j][k]);
    table[i*4+3] = 255;
  }
  return table;
}

function buffers(wasm, palette) {
  const buffer = wasm.memory.buffer;
  new Uint8Array(buffer, wasm.survey_ramp(), 1024).set(ramp(palette));
  return [new Float32Array(buffer, wasm.survey_input(), 4096*18),
          new Uint8ClampedArray(buffer, wasm.survey_output(), 4096*16*4)];
}

export function relief(wasm, values, options) {
  const {azimuth, altitude, gain, style} = options;
  const {width:w, height:h} = GRID;
  const output = new ImageData(w,h);
  const [input,pixels] = buffers(wasm,palettes[style] || palettes.terrain);
  const mode = {hillshade:1, slope:2, normal:3}[style] || 0;
  for (let y = 0; y < h; y += 16) {
    const rows = Math.min(16,h-y);
    const [east,south] = spacing(y + rows/2);
    const first = Math.max(0,y-1) * w, last = Math.min(h, y+rows+1) * w;
    input.set(values.subarray(first,last), y ? 0 : w);
    if (!y) input.set(values.subarray(0,w));
    if (y+rows === h) input.set(values.subarray(last-w,last), (rows+1)*w);
    const count = wasm.survey_relief(w, rows, east, south, azimuth, altitude, gain, GRID.low,GRID.high,mode);
    if (count !== rows*w) throw new Error("Invalid terrain stripe");
    output.data.set(pixels.subarray(0,count*4),y*w*4);
  }
  return output;
}

export function vegetation(wasm, bands) {
  const output = new ImageData(bands.width,bands.height);
  const [input,pixels] = buffers(wasm,palettes.ndvi);
  const bytes = new Uint8Array(input.buffer,input.byteOffset,65536*4);
  for (let i = 0; i < bands.data.length; i += bytes.length) {
    const block = bands.data.subarray(i,i+bytes.length);
    bytes.set(block);
    const count = wasm.survey_ndvi(block.length/4);
    output.data.set(pixels.subarray(0,count*4),i);
  }
  return output;
}

// SCL classes 4–7 include land and water. A zero denominator or a masked
// observation is reported as missing, never as a measured zero.
export function ndviAt(bytes,i) {
  const [nir,red,c] = bytes.subarray(i*4,i*4+3);
  return c >= 4 && c <= 7 && nir + red > 0 ? (nir-red)/(nir+red) : null;
}

export function gradient(grid,x,y,native=null) {
  const {width:w, height:h} = GRID;
  const stride=native?.stride ?? 1;
  // A partial stencil would understate the slope near the dataset edge.
  const v=(i,j)=>native ? native.sample(x+i*stride,y+j*stride) : heightAt(grid,x+i,y+j,w,h);
  const [east,south] = spacing(y);
  const a = v(-1,-1), b = v(1,-1), c = v(-1,1), d = v(1,1);
  const e=v(1,0),w0=v(-1,0),n=v(0,-1),s=v(0,1);
  if([a,b,c,d,e,w0,n,s,v(0,0)].some(z=>z===null))return {slope:null,aspect:null};
  const dx = (b-a + d-c + 2*(e-w0)) / (8*east*stride);
  const dy = (c-a + d-b + 2*(s-n)) / (8*south*stride);
  return {slope:Math.atan(Math.hypot(dx,dy))*180/Math.PI,
    aspect:dx || dy ? (Math.atan2(-dx,dy)*180/Math.PI+360)%360 : null};
}

// Marching squares on cell centres. Visit only the levels crossed by the
// cell. The bilinear asymptotic decider handles saddle points without
// disconnecting a ridge at chunk boundaries.
export function contours(values, step, w=GRID.width, h=GRID.height, stride=2) {
  if (!(Number.isFinite(step) && step >= .1 && Number.isInteger(stride) && stride >= 1)) throw new Error('Invalid contour interval');
  const paths = new Map();
  let segments=0;
  for (let y=0; y<h-stride; y+=stride) {
    for (let x=0; x<w-stride; x+=stride) {
      const i = y*w+x;
      const a=values[i], b=values[i+stride], c=values[i+stride*w+stride], d=values[i+stride*w];
      const lo=Math.min(a,b,c,d), hi=Math.max(a,b,c,d);
      if(!Number.isFinite(lo+hi) || lo===hi)continue;
      const first=Math.floor(lo/step)+1,last=Math.floor(hi/step);
      if(!Number.isSafeInteger(first) || last-first>10000)throw new Error("Increase the contour interval.");
      for(let level=first;level<=last;level++) {
        const z=level*step;
        if (!paths.has(z)) paths.set(z,[]);
        const target = paths.get(z), hits = [];
        const X = x+.5, Y = y+.5;
        if ((a>=z)!==(b>=z)) hits.push(X+stride*(z-a)/(b-a), Y);
        if ((b>=z)!==(c>=z)) hits.push(X+stride, Y+stride*(z-b)/(c-b));
        if ((d>=z)!==(c>=z)) hits.push(X+stride*(z-d)/(c-d), Y+stride);
        if ((a>=z)!==(d>=z)) hits.push(X, Y+stride*(z-a)/(d-a));
        if (hits.length === 8 && (a-z)*(c-z) < (b-z)*(d-z)) {
          hits.push(hits.shift(),hits.shift());
        }
        segments+=hits.length/4;
        if(segments>1200000)throw new Error("Too many contours. Increase the contour interval.");
        target.push(...hits);
      }
    }
  }
  return [...paths].map(([level,v]) => ({level,segments:new Float32Array(v)}));
}
