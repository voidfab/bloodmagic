import {nadZone,mapGrid} from "./reference.js";
import {PMTiles} from "./pmtiles.js";
import {MAX_PIXELS,readTiff} from "./geotiff.js";
import {HALF,WORLD,mercator,geographic,heightAt,projection} from "./survey.js";

const LIMIT=2048;
const check=(ok,reason)=>{if(!ok)throw new Error(reason);};

function affine(wasm,list,worldFile=false){
  check(list.length===6 && list.every(Number.isFinite),"Expected six finite transform values.");
  const ptr=wasm.survey_input();
  new Float64Array(wasm.memory.buffer,ptr,6).set(list);
  check(wasm.survey_affine(ptr,6,+worldFile),"Invalid or singular raster transform.");
  const [x,y]=new Float64Array(wasm.memory.buffer,wasm.survey_xy(),2);
  return worldFile?[x,list[0],list[2],y,list[1],list[3]]:list;
}

export async function imageFile(wasm,files,epsg){
  const image=files.find(f=>/\.(png|jpe?g|webp)$/i.test(f.name));
  const world=files.find(f=>/\.(jgw|jpgw|jpe?gw|pgw|pngw|wld|webpw)$/i.test(f.name));
  check(image && world && files.length===2,"Choose an orthophoto and its world file together.");
  check(world.size<4096,"The world file should contain six numbers.");
  const values=(await world.text()).trim().split(/\s+/).map(Number);
  const transform=affine(wasm,values,true);
  const data=await createImageBitmap(image,{imageOrientation:"none"});
  const {width,height}=data;
  check(width*height<=MAX_PIXELS,"Crop the orthophoto to 16 megapixels or less.");
  const c=new OffscreenCanvas(width,height).getContext("2d");
  c.drawImage(data,0,0);data.close();
  return {rgba:c.getImageData(0,0,width,height).data,width,height,epsg,transform,name:image.name};
}

// Read a bounded overview from the archive at the finest level fitting
// the display budget. The supplied area must intersect the tile set.
async function archive(input,kind,target) {
  const pm=await PMTiles.open(input);
  const {type,bounds,minZoom,maxZoom}=pm.header;
  check([2,3,4,5].includes(type),"Open a raster PMTiles archive. Vector tiles require a map style.");
  const meta=await pm.metadata();
  const encoding=kind==="auto"?meta.encoding:kind;
  const dem=["terrarium","mapbox"].includes(encoding);
  check(!dem || type===2,"Elevation tiles must be lossless PNG.");
  const [x0,y0]=mercator(bounds[0],bounds[3]),[x1,y1]=mercator(bounds[2],bounds[1]);
  check(x1>x0 && y1<y0 && x0>=-HALF && x1<=HALF,"Invalid PMTiles bounds.");
  const west=target?Math.max(x0,target.left):x0, north=target?Math.min(y0,target.top):y0;
  const east=target?Math.min(x1,target.left+target.step*target.width):x1;
  const south=target?Math.max(y1,target.top-target.step*target.height):y1;
  check(west<east && south<north,"Archive and survey do not overlap.");
  let x,y,nx,ny,z=maxZoom,step;
  for(;z>=minZoom;z--){
    step=WORLD/(2**z);
    // Bounds are stored at 1e-7 degree precision. Round subpixel noise at tile edges.
    const epsilon=Math.min(.001,.02/step);
    x=Math.max(0,Math.floor((west+HALF)/step+epsilon));
    y=Math.max(0,Math.floor((HALF-north)/step+epsilon));
    nx=Math.max(1,Math.min(2**z,Math.ceil((east+HALF)/step-epsilon))-x);
    ny=Math.max(1,Math.min(2**z,Math.ceil((HALF-south)/step-epsilon))-y);
    if(nx<=8 && ny<=8)break;
  }
  check(z>=minZoom,"Archive is too large for a single survey. Include a lower zoom or overlay a smaller area.");
  let ctx,tileSize,hits=0;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const bytes=await pm.tile(z,x+i,y+j);
    if(!bytes)continue;
    const b=await createImageBitmap(new Blob([bytes]), {colorSpaceConversion:"none"});
    if(!ctx){
      tileSize=b.width;
      check(tileSize>0 && tileSize<=1024 && nx*ny*tileSize*tileSize<=MAX_PIXELS,"PMTiles overview exceeds 16 megapixels.");
      ctx=new OffscreenCanvas(nx*tileSize,ny*tileSize).getContext("2d");
    }
    check(b.width===tileSize && b.height===tileSize,"Inconsistent raster tile dimensions.");
    ctx.drawImage(b,i*tileSize,j*tileSize);b.close();hits++;
  }
  check(hits,"No raster tiles in the selected area.");
  const {width,height}=ctx.canvas;
  const rgba=ctx.getImageData(0,0,width,height).data;
  const common={epsg:3857,width,height,transform:[x*step-HALF,step/tileSize,0,HALF-y*step,0,-step/tileSize],
    name:typeof meta.name==="string"?meta.name:undefined,
    source:`PMTiles v3 · z${z} · ${hits} tiles`,
    credit:typeof meta.attribution==="string"?meta.attribution:"Local PMTiles"};
  if(!dem)return {...common,rgba};
  const values=new Float32Array(width*height);
  for(let i=0;i<values.length;i++){
    const k=i*4;
    values[i]=!rgba[k+3]?NaN:encoding==="terrarium"?rgba[k]*256+rgba[k+1]+rgba[k+2]/256-32768:
        (rgba[k]*65536+rgba[k+1]*256+rgba[k+2])*.1-10000;
  }
  return {...common,values,vertical:meta.vertical_datum==="NAVD88" ? 5703 : undefined};
}

function register(wasm,source){
  const {width:w,height:h,epsg}=source;
  const [x,a,b,y,c,d]=affine(wasm,source.transform);
  const det=a*d-b*c, proj=projection(wasm);
  const grid=mapGrid(proj,source.registration?.epsg??epsg,source.registration?.epoch);
  check(epsg===3857 || epsg===4326 || grid,`Unsupported EPSG:${epsg}. Check the reference frame or reproject the raster.`);
  check(!grid?.approximate,"Enter the NAD83(2011) coordinate epoch under Coordinates, units and remote tiles.");
  const map=(i,j)=>{
    const e=x+i*a+j*b,n=y+i*c+j*d;
    if (epsg===3857)return [e,n];
    const p=grid?grid.geographic(e,n):[e,n];
    check(p && Math.abs(p[0])<=180 && Math.abs(p[1])<=85.05112878,"Raster outside the projection domain.");
    return mercator(...p);
  };
  const inverse=(e,n)=>{
    const point=epsg===3857?[e,n]:geographic(e,n);
    const xy=grid?grid.projected(...point):point;
    if(!xy)return [NaN,NaN];
    const dx=xy[0]-x,dy=xy[1]-y;
    return [(d*dx-b*dy)/det,(a*dy-c*dx)/det];
  };
  const boundary=[];
  for(let i=0;i<=16;i++){
    const t=i/16;
    boundary.push(map(t*w,0),map(t*w,h),map(0,t*h),map(w,t*h));
  }
  const xs=boundary.map(p=>p[0]),ys=boundary.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.max(...ys),right=Math.max(...xs),bottom=Math.min(...ys);
  check(left>=-HALF-.01 && top<=HALF+.01 && right<=HALF+.01 && bottom>=-HALF-.01,
    "Invalid projected bounds or a date-line crossing.");
  const dx=right-left,dy=top-bottom;
  const step=Math.max(dx/LIMIT,dy/LIMIT,Math.sqrt(dx*dy/(w*h)));
  check(Number.isFinite(step) && step>0 && dx>0 && dy>0,"Degenerate projected bounds.");
  const width=Math.max(1,Math.min(LIMIT,Math.ceil(dx/step-1e-7)));
  const height=Math.max(1,Math.min(LIMIT,Math.ceil(dy/step-1e-7)));
  check(width>=2 && height>=2,"A survey must be at least two pixels wide and high.");
  return {frame:{left,top,step,width,height,custom:true,z:null,x:0,y:0},inverse};
}

// Warp to a north-up Web Mercator display grid. Interpolate source pixel
// coordinates only over short spans, checking curvature against the exact
// projection. Numeric elevations are never read from a display color ramp.
export function warp(wasm,source,unit="auto") {
  const {frame,inverse}=register(wasm,source);
  const {step,left,top,width,height}=frame;
  const {values,rgba,width:w,height:h}=source;
  let low=Infinity,high=-Infinity,valid=0;
  const result=values ? new Float32Array(width*height).fill(NaN) : new Uint8ClampedArray(width*height*4);
  const units=unit==="auto"?source.verticalUnit || 9001:Number(unit);
  check(!values || [9001,9002,9003].includes(units),"Select the elevation units for this raster.");
  const factor=units===9002?.3048:units===9003?1200/3937:1;
  // Convert once. The inspector and exported profiles use this grid at
  // its native resolution, even when the display has been downsampled.
  if(values) {
    for(let i=0;i<values.length;i++){
      const z=values[i]*factor;
      values[i]=Number.isFinite(z) && Math.abs(z)<=1e6 ? z : NaN;
    }
  }
  const read=(x,y,k)=>{
    if(!(x>=0 && x<w && y>=0 && y<h))return;
    if(values){
      // Retain the original hole mask. Interpolate with valid neighbours
      // only when the containing pixel is also valid.
      if(!Number.isFinite(values[Math.floor(y)*w+Math.floor(x)]))return;
      const z=heightAt(values,x,y,w,h);
      if(z===null)return;
      result[k]=z;
      low=Math.min(low,z);high=Math.max(high,z);valid++;
    } else {
      const a=Math.max(0,x-.5),b=Math.max(0,y-.5);
      const i=Math.floor(a),j=Math.floor(b),q=4*(j*w+i),dx=i<w-1?4:0,dy=j<h-1?4*w:0;
      const fx=a-i,fy=b-j;
      for(let band=0;band<4;band++){
        const f=q+band;
        const v=rgba[f]*(1-fx)+rgba[f+dx]*fx;
        const u=rgba[f+dy]*(1-fx)+rgba[f+dy+dx]*fx;
        result[4*k+band]=v*(1-fy)+u*fy;
      }
      if(result[4*k+3])valid++;
    }
  };
  for(let y=0;y<height;y++){
    const at=i=>inverse(left+(i+.5)*step,top-(y+.5)*step);
    for(let x=0;x<width;x+=32){
      const n=Math.min(32,width-x);
      const [a,b]=at(x),[c,d]=at(x+n-1),[mx,my]=at(x+(n-1)/2);
      const linear=Math.hypot(mx-(a+c)*.5,my-(b+d)*.5)<.005;
      for(let i=0;i<n;i++){
        const f=i/Math.max(n-1,1),k=y*width+x+i;
        if(linear)read(a+(c-a)*f,b+(d-b)*f,k);
        else read(...at(x+i),k);
      }
    }
  }
  check(valid,"No valid data in the raster.");
  const datum=source.vertical===5703?"NAVD88":source.vertical && source.vertical!==32767?"EPSG:"+source.vertical:"Datum unknown";
  Object.assign(frame,{low:values?low:null,high:values?Math.max(low+.01,high):null,
    unit:values?datum:"",sourceCode:source.epsg,name:source.name,registration:source.registration,
    source:source.source || `GeoTIFF · EPSG:${source.epsg}`,credit:source.credit || "Local file"});
  if (values) {
    const {epsg,transform}=source;
    return {frame,values:result,original:{values,epsg,transform,width:w,height:h,registration:source.registration}};
  }
  return {frame,pixels:new ImageData(result,width,height)};
}

// Curved inverse projections make a second interpolation of the display
// grid inaccurate, particularly at sharp ridges and along a no-data edge.
// Locate each probe in the original grid instead. Never fill a masked cell.
export function nativeSampler(wasm,original,frame){
  const {inverse}=register(wasm,original);
  const {width:w,height:h,values}=original;
  const {left,top,step}=frame;
  const locate=(x,y)=>inverse(left+x*step,top-y*step);
  const sample=(x,y)=>{
    const [i,j]=locate(x,y);
    if(!(i>=0 && j>=0 && i<w && j<h && Number.isFinite(values[Math.floor(j)*w+Math.floor(i)])))return null;
    return heightAt(values,i,j,w,h);
  };
  const x=frame.width/2,y=frame.height/2;
  const [i,j]=locate(x,y),[a,b]=locate(x+1,y),[c,d]=locate(x,y+1);
  const scale=Math.max(1,Math.hypot(a-i,b-j),Math.hypot(c-i,d-j));
  return {sample,locate,stride:Number.isFinite(scale)?1/scale:1};
}

export async function importSurvey({module,files,url,epsg,kind,unit,target,epoch,model,assume2011=false}) {
  const wasm=new WebAssembly.Instance(module,{}).exports;
  const file=files?.[0];
  let source;
  if(url || /\.pmtiles$/i.test(file?.name)) {
    source=await archive(url||file,kind,target);
  } else if(files?.length===1 && /\.tiff?$/i.test(file.name)){
    source=await readTiff(file);
  } else {
    source=await imageFile(wasm,files,epsg);
    source.source="World file · EPSG:"+epsg;
  }
  source.name=(source.name || file?.name || "PMTiles").replace(/\.(pmtiles|tiff?|png|jpe?g|webp)$/i,"").slice(0,100);
  const code=nadZone(source.epsg,assume2011);
  if(!code && nadZone(source.epsg,true))throw new Error("This NAD83 raster lacks a realization. Confirm NAD83(2011) and epoch under Coordinates only if the project specifies it.");
  if(code){
    source.registration={epsg:code,epoch,model};
    source.source=(source.source||"GeoTIFF · EPSG:"+source.epsg)+" · NAD83(2011) @ "+epoch;
  }
  const result=warp(wasm,source,unit);
  if(target) {
    check(!result.values,"For a new elevation grid, choose New survey.");
    const a=result.frame, b=target;
    check(a.left+a.step*a.width>b.left && b.left+b.step*b.width>a.left &&
          a.top-a.step*a.height<b.top && b.top-b.step*b.height<a.top,
          "No overlap. Open as a new survey or check the coordinate system.");
  }
  if(result.pixels) {
    result.image=await createImageBitmap(result.pixels);
    delete result.pixels;
  }
  return result;
}
