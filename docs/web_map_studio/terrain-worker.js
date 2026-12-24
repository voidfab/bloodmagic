// Keep tile decoding, terrain analysis and contour generation off the UI
// thread. Pan, zoom and the transect remain responsive while lighting changes.
import {mosaic,elevations,GRID} from "./survey.js";
import {relief,vegetation,contours} from "./terrain.js";

let wasm, heights, bandData;
const {width,height} = GRID;
const bitmap = async (id, key, data) => {
  const image = await createImageBitmap(data);
  postMessage({id,key,image},[image]);
};

async function render({id, key, options, module, terrain, frame}) {
  if (module) {
    wasm = new WebAssembly.Instance(module,{}).exports;
    if(frame)Object.assign(GRID,frame);
    heights = terrain || elevations(await mosaic("relief"));
    if(!terrain)postMessage({key:"heights",values:heights});
  }
  if (key === "contours") {
    const paths = contours(heights,options.interval);
    postMessage({key,paths,interval:options.interval},paths.map(path => path.segments.buffer));
  } else if (key === "visible") {
    await bitmap(id,key,(await mosaic(key)).canvas);
  } else if (key === "ndvi" || key === "infrared") {
    if (!bandData) {
      const ctx = await mosaic("bands");
      bandData = ctx.getImageData(0,0,width,height);
      postMessage({key:"samples",values:bandData.data});
    }
    if (key === "ndvi") {
      await bitmap(id,key,vegetation(wasm,bandData));
    } else {
      // B08 alone, in reflectance units. Use an explicit 0–60% stretch.
      const pixels = new ImageData(width,height), p = pixels.data;
      for (let i=0; i<p.length; i+=4) {
        p[i] = p[i+1] = p[i+2] = bandData.data[i]*1.7;
        p[i+3] = bandData.data[i+2] > 1 ? 255 : 0;
      }
      await bitmap(id,key,pixels);
    }
  } else {
    await bitmap(id,key,relief(wasm,heights,options));
  }
}

let queue = Promise.resolve();
self.onmessage = e => {
  queue = queue.then(() => render(e.data)).catch(error => {
    postMessage({id:e.data.id, key:e.data.key, error:error.message});
  });
};
