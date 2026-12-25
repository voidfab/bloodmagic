// A comparison always has one fixed, north-up reference grid. A column or
// row names a pixel centre. Source transforms describe pixel corners.
import {openTiff,tiffWindow} from "../web_map_studio/geotiff.js";
import {SurveySource,check} from "../web_map_studio/survey-bytes.js";
import {heightAt} from "../web_map_studio/survey.js";
import {rasterPixel} from "../web_blueprint_studio/facility-field.js";
import {chronological} from "./change.js";
import {imageSeries} from "./satellite.js";
import {sentinel,attribution} from "./cogs.js";

export const metres=new Map([[9001,1],[9002,.3048],[9003,1200/3937]]);
const MiB=1024*1024;
const maxPixels=8*MiB;

export function dateHint(name){
  // Accept a single recognizable date, never file creation time or a
  // coordinate epoch. The operator can correct each candidate.
  const matches=[...name.matchAll(/(?:^|\D)(\d{4})[-_]?(\d{2})(?:[-_]?(\d{2}))?(?!\d)/g)];
  if(matches.length!==1)return "";
  return matches[0].slice(1).filter(Boolean).join("-");
}

function suitable(meta){
  const {epsg,transform,dem,verticalUnit}=meta;
  const within=(a,b)=>Number.isInteger(epsg)&&epsg>=a&&epsg<=b;
  check(within(32601,32660)||within(32701,32760)||within(26901,26919)||within(6328,6348),
    "Choose WGS 84, NAD83 or NAD83(2011) UTM rasters in metres.");
  check(transform.every(Number.isFinite),"Invalid grid coordinates.");
  rasterPixel(meta);
  if(dem&&verticalUnit)check(metres.has(verticalUnit),"Use heights in metres, feet or US survey feet.");
}

export function compatible(sheets){
  check(sheets.length>=2&&sheets.length<=32,"Choose between 2 and 32 surveys.");
  const {epsg,dem}=sheets[0].meta;
  const datums=new Set();
  for(const {meta} of sheets){
    suitable(meta);
    check(epsg===meta.epsg,"All surveys must share the same horizontal EPSG code. Reproject first.");
    check(dem===meta.dem,"Compare elevations together or colour images together.");
    if(dem&&meta.vertical)datums.add(meta.vertical);
  }
  check(datums.size<=1,"Vertical reference codes disagree. Transform the heights to one datum first.");
  const missing=dem&&sheets.some(f=>!f.meta.vertical);
  return {epsg,dem,missing,vertical:!missing&&dem?sheets[0].meta.vertical:undefined};
}

export async function indexSources(inputs,signal,progress=()=>{}){
  check(inputs.length>=2&&inputs.length<=32,"Choose between 2 and 32 surveys.");
  const sheets=[];
  for(const [i,input] of inputs.entries()){
    signal?.throwIfAborted();
    const scene=sentinel(input);
    const source=new SurveySource(input,{cache:512*1024,immutable:!!scene});
    progress(i,inputs.length);
    const meta=await openTiff(await source.open({signal,limit:4*MiB}),{bandInfo:true});
    suitable(meta);
    if(scene)check(!meta.dem,"Expected a Sentinel-2 colour image.");
    sheets.push({source,meta,scene,date:scene?.date??dateHint(source.name),unit:meta.verticalUnit??0});
  }
  compatible(sheets);
  return sheets;
}

export function gridLimit(meta,count){
  const [,dx,r,,s,dy]=meta.transform;
  if(!(dx>0)||r||s||Math.abs(dx+dy)>1e-8*dx)return 0;
  return Math.min(meta.width,meta.height,1025,Math.floor(Math.sqrt(maxPixels/count)));
}

export function reference(sheets,{ref=0,x,y,n}){
  const sheet=sheets[ref];
  check(sheet&&Number.isInteger(ref),"Choose a reference survey.");
  const {meta}=sheet,{width,height,transform:[left,step]}=meta;
  const limit=gridLimit(meta,sheets.length);
  check(limit>=2,"Select a north-up reference survey with square pixels.");
  check([x,y,n].every(Number.isInteger)&&n>=2&&n<=limit&&x>=0&&y>=0&&x+n<=width&&y+n<=height,
    "Select a complete square up to "+limit+" pixels per side.");
  const span=(n-1)*step,west=left+(x+.5)*step,north=meta.transform[3]-(y+.5)*step;
  check(Number.isFinite(west+north)&&span>=.1&&span<=1e7,"Select a window spanning 0.1 m to 10,000 km.");
  return {n,step,west,north,span};
}

// Include one neighbouring sample around the projected corners. Read
// full-resolution blocks only. Thumbnails never contribute measurements.
export function bounds(meta,{n,step,west,north}){
  const inv=rasterPixel(meta),right=west+(n-1)*step,south=north-(n-1)*step;
  const corners=[inv(west,north),inv(right,north),inv(right,south),inv(west,south)];
  const u=corners.map(p=>p[0]),v=corners.map(p=>p[1]);
  const x=Math.max(0,Math.floor(Math.min(...u)-.5)),y=Math.max(0,Math.floor(Math.min(...v)-.5));
  const r=Math.min(meta.width,Math.ceil(Math.max(...u)+.5)),b=Math.min(meta.height,Math.ceil(Math.max(...v)+.5));
  check(x<r&&y<b,"A survey does not cover this window. Move or shrink the square.");
  return [x,y,r,b];
}

// Snap roundoff at pixel centres only. Extrapolating a DEM by half a
// sample at its boundary would turn unobserved edges into measured area.
function snap(x){
  const k=Math.round(x);
  return Math.abs(x-k)<1e-7?k:x;
}

export function register(tile,grid,unit){
  const {n,west,north,step}=grid,{width:w,height:h,values,rgba,transform}=tile;
  const inverse=rasterPixel(tile),scale=metres.get(tile.verticalUnit||unit);
  if(values)check(scale,"Choose the source height units for each elevation file.");
  const z=values?new Float32Array(n*n).fill(NaN):null;
  const pixels=z?null:new Uint8ClampedArray(n*n*4);
  let valid=0,low=Infinity,high=-Infinity;
  for(let j=0;j<n;j++){
    const y=north-step*j;
    for(let i=0;i<n;i++){
      const k=j*n+i,[a,b]=inverse(west+step*i,y);
      if(z){
        const u=snap(a-.5),v=snap(b-.5);
        if(!(u>=0&&u<=w-1&&v>=0&&v<=h-1))continue;
        const value=heightAt(values,u+.5,v+.5,w,h,true);
        if(value===null)continue;
        const m=value*scale;
        check(Number.isFinite(m)&&Math.abs(m)<=1e6,"Invalid elevation. Check the units and no-data value.");
        low=Math.min(low,m);high=Math.max(high,m);
        z[k]=m;
      }else{
        const x=Math.floor(snap(a)),y=Math.floor(snap(b));
        if(!(x>=0&&x<w&&y>=0&&y<h))continue;
        const q=4*(x+y*w);
        if(rgba[q+3]!==255)continue;
        pixels[4*k]=rgba[q];pixels[4*k+1]=rgba[q+1];pixels[4*k+2]=rgba[q+2];pixels[4*k+3]=255;
      }
      valid++;
    }
  }
  const [,a,b,,c,d]=transform;
  const spacing=Math.sqrt(Math.abs(a*d-b*c));
  return {valid,spacing,...(z?{z,low,high}:{rgba:pixels})};
}

function centre(n,a,b){
  let score=Infinity,mark;
  const mid=(n-1)/2;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i;
    if(a.z?!Number.isFinite(a.z[k]+b.z[k]):!a.rgba[k*4+3]||!b.rgba[k*4+3])continue;
    const d=(i-mid)**2+(j-mid)**2;
    if(d<score){score=d;mark=[i,j];}
  }
  return mark;
}

export function reliefStyle(low,high,span){
  const rise=high-low;
  const target=Math.max(.001,rise/30);
  const power=10**Math.floor(Math.log10(target));
  const interval=Number(([1,2,5,10].find(d=>power*d>=target)*power).toPrecision(5));
  const exaggeration=rise?Math.min(1,.75*span/rise):1;
  const extent=Math.max(.01,rise*.5);
  const thresholdStep=10**Math.min(0,Math.floor(Math.log10(extent))-2);
  const threshold=Number((Math.round(.03*extent/thresholdStep)*thresholdStep).toPrecision(5));
  return {interval,zero:low,threshold,thresholdStep,extent,exaggeration,
    decimals:rise<2?3:rise<80?2:1,
    maxThreshold:Math.max(1,Math.ceil(rise))};
}

export async function buildSeries(sheets,options,clock,signal,progress=()=>{}){
  const {epsg,dem,missing,vertical}=compatible(sheets);
  const {confirm,epoch=null,title="",credit="",ref=0}=options;
  const grid=reference(sheets,options);
  check(!missing||confirm,"Confirm a common height datum before comparing.");
  check(epoch===null||Number.isFinite(epoch)&&epoch>=1&&epoch<10000,"Enter the coordinate epoch as a decimal year or leave it blank.");
  const ordered=chronological(sheets,clock);
  if(dem)for(const f of ordered)
    check(metres.has(f.meta.verticalUnit||f.unit),"Choose height units for "+f.date+".");
  const frames=[];
  let transferred=0;
  for(const [i,f] of ordered.entries()){
    const {source,meta,unit,date}=f;
    signal?.throwIfAborted();
    progress(i,ordered.length);
    const io=source.window({signal,limit:Math.min(64*MiB,192*MiB-transferred)});
    const tile=await tiffWindow(io,meta,bounds(meta,grid),{limit:maxPixels});
    signal?.throwIfAborted();
    transferred+=io.stats().bytes;
    const frame=register(tile,grid,unit);
    check(frame.valid>0,"No usable samples on "+date+" in this window.");
    frames.push({date,...frame,sceneId:f.scene?.id,sourceUnit:dem?meta.verticalUnit||unit:undefined,
      sourceScale:meta.band?.scale,sourceOffset:meta.band?.offset,
      sourceTransform:meta.transform.slice(),sourceShape:[meta.height,meta.width]});
  }
  const {n,span}=grid;
  // All observations must meet the reference. Other pairs may have no
  // common data. That case is presented as an empty comparison.
  const base=frames.findIndex(f=>f.date===sheets[ref].date);
  const kind=dem?"surface":"image";
  const info={...grid,kind,frames};
  for(let i=0;i<frames.length;i++)if(i!==base){
    const result=clock.compare(info,Math.min(i,base),Math.max(i,base),0);
    check(result.measured>0,"No shared "+(dem?"surface":"pixels")+" with "+frames[i].date+". Try another window.");
  }
  const last=frames.length-1;
  const full=base===0||base===last||clock.compare(info,0,last,0).measured>0;
  const first=[0,full?last:base];
  const mark=centre(n,frames[first[0]],frames[first[1]]);
  const clean=s=>s.replace(/\s+/g," ").trim();
  const common={id:"field",local:true,epsg,epoch,refDate:frames[base].date,vertical,
    title:clean(title).slice(0,14)||"Field study",subtitle:dem?"Elevation":sheets.every(f=>f.scene)?"Sentinel-2 TCI":"Orthophoto",
    credit:attribution(sheets,clean(credit).slice(0,96))||(sheets.every(f=>f.source.local)?"Local GeoTIFF":"Remote GeoTIFF"),
    ...info,mark,start:first};
  if(!dem)return imageSeries({...common,tick:f=>f.date.slice(0,7)});
  const low=Math.min(...frames.map(f=>f.low)),high=Math.max(...frames.map(f=>f.high));
  return {...common,datum:vertical===5703?"NAVD88":vertical?"EPSG "+vertical:"Shared Z",
    ...reliefStyle(low,high,span)};
}
