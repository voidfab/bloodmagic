// Node 22.7+ with built-in WebAssembly, fetch and DecompressionStream.
// Run from the repository root with node --test scripts/check_map_studio.mjs
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {once} from "node:events";
import {gzipSync} from "node:zlib";
import fixtures from "./map_fixtures.cjs";
import {PMTiles,tileId,readDirectory,readHeader,unpack} from "../docs/web_map_studio/pmtiles.js";
import {GRID,position,pixel,projection,heightAt} from "../docs/web_map_studio/survey.js";
import {contours,gradient,ndviAt} from "../docs/web_map_studio/terrain.js";
import {sampleLine,features,csv} from "../docs/web_map_studio/profile.js";
import {writeTiff} from "../docs/web_map_studio/geotiff-export.js";
import {readTiff} from "../docs/web_map_studio/geotiff.js";
import {warp,nativeSampler} from "../docs/web_map_studio/ingest.js";
import {readCloud} from "../docs/web_map_studio/lidar.js";
import {pointFile,readPoints} from "../docs/web_map_studio/points.js";
import {clipLine,stations,cloudFrame,traceConflict} from "../docs/web_map_studio/section.js";

import {GeoidModel,frames,monuments,rimReturn,frameTransform,sourceGrid,fromGrid,solve,mapGrid,nadZone} from "../docs/web_map_studio/reference.js";
import {readControlCSV,template,controlCSV,report} from "../docs/web_map_studio/reference-csv.js";
import {assessmentSurface,residualStats,groundPoints,assess,differenceCSV,aboveLimit} from "../docs/web_map_studio/height-check.js";
import {transect} from "../docs/web_map_studio/control-plots.js";
import {ControlViewport,observationBounds} from "../docs/web_map_studio/control-map.js";

const file=name=>readFileSync(new URL("../docs/web_map_studio/"+name,import.meta.url));
const module=new WebAssembly.Module(file("map_atlas_studio.wasm"));
const wasm=new WebAssembly.Instance(module).exports;
const proj=projection(wasm);
const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} differs from ${b}`);

test("standalone Blood WASM uses accurate XYZ and Hilbert addresses through zoom 26",()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  const pairs=[[180,85.05112878],[-180,-85.05112878],[0,0],[-122.189,46.195],[151.21,-33.88],
    [10,78],[172.301,64.312],[-73.58,40.741]];
  for(let i=0;i<1000;i++)pairs.push([175*Math.cos(.74*i),85*Math.sin(.0321*i)]);
  for(let z=0;z<=26;z++)for(const [lon,lat] of pairs){
    const n=2**z,x=Math.min(n-1,Math.floor((lon/360+.5)*n));
    const y=Math.max(0,Math.min(n-1,Math.floor((.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))*n)));
    const id=(wasm.tile_from_lonlat(lon,lat,z)>>>0)+wasm.hilbert_tile_id_hi()*2**32;
    assert.equal(id,tileId(z,x,y));
  }
  assert.throws(()=>tileId(27,0,0));
  assert.equal(tileId(13,1315,2908),36926132);
});

test("UTM controls from PROJ and corner-based image registration",()=>{
  for(const [lon,lat,zone,e,n] of [[-122.189,46.195,32610,562576.55547093,5116033.333015245],
    [151.21,-33.88,32756,334455.02334463736,6249707.43363017],[9,78,32633,360973.6036345358,8665496.99577653]]){
    const [x,y,epsg]=proj.utm(lon,lat);
    assert.equal(zone,epsg);close(x,e,1e-5);close(y,n,1e-5);
    const [u,v]=proj.lonlat(x,y,zone);close(u,lon);close(v,lat);
  }
  assert.equal(proj.utm(0,86),null);
  const p=wasm.survey_input();
  const params=new Float64Array(wasm.memory.buffer,p,6);
  params.set([10,1,1,-10,562405.5,5115595.5]);
  assert.equal(wasm.survey_affine(p,6,1),1);
  assert.deepEqual([...new Float64Array(wasm.memory.buffer,wasm.survey_xy(),2)],[562400,5115600]);
  params.fill(1);assert.equal(wasm.survey_affine(p,6,1),0);
  const xy=pixel(...position(50.5,200.25));close(xy[0],50.5);close(xy[1],200.25);
});

test("Horn slope ignores lighting, invalid cells and masked NDVI stay transparent",()=>{
  const input=wasm.survey_input(),output=wasm.survey_output();
  const lut=new Uint8Array(wasm.memory.buffer,wasm.survey_ramp(),1024);
  for(let i=0;i<1024;i++)lut[i]=i>>2;
  const z=new Float32Array(wasm.memory.buffer,input,9);
  z.set([0,10,20,0,10,20,0,10,20]);
  const pixels=new Uint8Array(wasm.memory.buffer,output,12);
  for(const gain of [.1,3]){
    assert.equal(wasm.survey_relief(3,1,10,25,300,40,gain,0,20,2),3);
    close(pixels[4],127.5,1);
  }
  z[4]=NaN;wasm.survey_relief(3,1,10,25,300,40,1,0,20,2);
  assert.equal(pixels[7],0);
  assert.equal(wasm.survey_relief(4097,1,1,1,0,0,1,0,20,0),0);
  const bands=new Uint8Array(wasm.memory.buffer,input,12);
  bands.set([150,50,4,255, 140,20,9,255, 0,0,6,255]);
  assert.equal(ndviAt(bands,0),.5);assert.equal(ndviAt(bands,1),null);assert.equal(ndviAt(bands,2),null);
  assert.equal(wasm.survey_ndvi(3),3);close(pixels[0],191,1);
  assert.equal(pixels[7],0);assert.equal(pixels[11],0);
  assert.equal(wasm.survey_ndvi(65537),0);
});

test("contours follow the bilinear saddle and stop at voids",()=>{
  const paths=contours([-4,9,1,-4],10,2,2,1);
  assert.equal(paths.length,1);assert.equal(paths[0].segments.length,8);
  // Neither segment may connect the two positive corners. The renderer
  // is free to visit the edges in either order.
  const side=(x,y)=>x===.5?"L":y===.5?"T":x===1.5?"R":y===1.5?"B":"?";
  const edges=[];
  for(let i=0;i<8;i+=4){
    const [x,y,u,v]=paths[0].segments.subarray(i,i+4);
    edges.push([side(x,y),side(u,v)].sort().join(""));
  }
  assert.deepEqual(edges.sort(),["BL","RT"]);
  assert.deepEqual(contours([NaN,1,2,-3],1,2,2,1),[]);
  assert.throws(()=>contours([1,2,3,4],0,2,2,1));
});

test("missing profile cells preserve distance and invalidate elevation gain",()=>{
  const saved={...GRID};
  try {
    Object.assign(GRID,{width:5,height:3,left:-25,top:15,step:10});
    const z=Float32Array.from([0,10,20,30,20, 0,10,20,30,20, 0,10,20,30,20]);
    close(gradient(z,2.5,1.5).slope,45);
    const line=()=>sampleLine(z,[.5,1.5],[4.5,1.5]);
    close(line().length,40);assert.equal(line().ascent,30);
    assert.equal(line().bearing,90);
    const horizontal=sampleLine(null,[2,2],[2,1]);
    assert.equal(horizontal.bearing,0);
    assert.ok(horizontal.length>9.9 && horizontal.length<10);
    assert.equal(horizontal.missing,horizontal.samples.length);
    const metrics=JSON.parse(features(horizontal,horizontal.samples[0])).features[1].properties;
    assert.equal(metrics.max_elevation_m,null);
    assert.equal(metrics.initial_bearing_deg,0);
    assert.equal(sampleLine(null,[2,1],[2,1]).bearing,null);
    z[7]=NaN;
    assert.equal(heightAt(z,2.5,1.5),null);
    const p=line();
    assert.equal(p.missing,1);assert.equal(csv(p).split("\r\n")[3].split(",")[3],"");
    const json=JSON.parse(features(p,p.samples[0]));
    assert.equal(json.features[1].properties.ascent_m,null);
    assert.equal(json.features[0].geometry.coordinates.length,2);
  } finally {Object.assign(GRID,saved);}
});

test("GeoTIFF, BigTIFF, byte order, predictor, EPSG and source interpolation",async()=>{
  for(const big of [false,true])for(const le of [true,false])for(const point of [false,true]){
    const source=await readTiff(new Blob([fixtures.tiff({big,le,point,compressed:le})]));
    assert.equal(source.epsg,32610);assert.equal(source.vertical,5703);
    assert.ok(Number.isNaN(source.values[19]));
    assert.equal(source.values[25],97);
    const t=source.transform;
    close(t[0],562400-(point?5.5:0));close(t[3],5115600+(point?4.5:0));
    const {frame,original}=warp(wasm,source);
    const reader=nativeSampler(wasm,original,frame);
    function height(x,y){
      const ll=proj.lonlat(t[0]+10*x+y,t[3]+x-10*y,32610);
      return reader.sample(...pixel(...ll,frame));
    }
    close(height(1.5,3.5),97);close(height(1.75,3.5),97.75);
    assert.equal(height(3.85,2.5),null);
    assert.equal(height(-1.5,1.5),null);
  }
  const feet=await readTiff(new Blob([fixtures.tiff()]));
  close(warp(wasm,feet,"9003").original.values[0],100*1200/3937,1e-5);
  for(const options of [{epsg:32767},{model:3},{epsg:0}])
    await assert.rejects(()=>readTiff(new Blob([fixtures.tiff(options)])),/GeoTIFF|EPSG/);
  await assert.rejects(()=>readTiff(new Blob([fixtures.tiff().subarray(0,1900)])),/Truncated/);
});

test("crater DEM preserves the distributed grid and uses the project registration for display",async()=>{
  const source=await readTiff(new Blob([file("data/rim-elevation.tif")]));
  assert.equal(source.epsg,26910);assert.equal(source.vertical,5703);
  // GDAL omits the redundant unit key for EPSG:5703. Values are in metres.
  assert.deepEqual([source.width,source.height],[1200,1200]);
  assert.deepEqual(source.transform,[561899.9999781573,1,0,5116100.000014467,0,-1]);
  const world=file("data/rim-aerial.jgw").toString().trim().split(/\s+/).map(Number);
  assert.deepEqual(world,[.6,0,0,-.6,561900.3,5116099.7]);
  assert.ok(source.values.every(Number.isFinite));
  assert.equal(nadZone(source.epsg),null);
  assert.equal(nadZone(source.epsg,true),6339);
  assert.equal(nadZone(32610,true),null);
  assert.throws(()=>warp(wasm,source),/Unsupported EPSG/);
  assert.throws(()=>warp(wasm,{...source,epsg:6339}),/epoch/);
  const registration={epsg:6339,epoch:2010};
  const {frame,original}=warp(wasm,{...source,registration});
  assert.deepEqual(original.registration,registration);
  assert.equal(original.epsg,26910);
  const reader=nativeSampler(wasm,original,frame);
  const xy=mapGrid(proj,6339,2010);
  const height=(i,j)=>reader.sample(...pixel(...xy.geographic(source.transform[0]+i,source.transform[3]-j),frame));
  // Native pixel values and junction sampled separately with rasterio.
  close(height(472.5,300.5),2282.10546875,1e-5);
  close(height(600,600),2500.8236083984375,1e-5);
  // PROJ 6339 → 6319 → 6317 → inverse 8970 → 7789 → 9753 → 9754 at h=0.
  const ll=xy.geographic(562500,5115500);
  close(ll[0],-122.19007973734132,1e-10);close(ll[1],46.19021152547048,1e-10);
  close(xy.projected(...ll)[0],562500,1e-5);
  close(xy.projected(...ll)[1],5115500,1e-5);
});

test("GeoTIFF exports preserve rotated metre grids, gaps, pixel corners and straight alpha",async()=>{
  const values=Float32Array.of(4.25,0,-3,NaN,1001,0.125);
  for(const transform of [[100,2,0,20,0,-2],[20,1,.5,40,.2,-1]]){
    const t=writeTiff({values,transform,width:3,height:2,epsg:32610,vertical:5703});
    const r=await readTiff(t);
    assert.deepEqual(r.transform,transform);
    assert.deepEqual(r.values,values);
    assert.equal(r.vertical,5703);assert.equal(r.verticalUnit,9001);
    assert.equal(r.epsg,32610);
  }
  const rgba=new Uint8ClampedArray(1023*152*4).map((_,i)=>i%251);
  const photo=await readTiff(writeTiff({rgba,width:1023,height:152,epsg:4326,transform:[0,.01,0,45,0,-.01]}));
  assert.equal(photo.epsg,4326);
  assert.deepEqual(photo.rgba,rgba);
  assert.equal(photo.vertical,undefined);
});

test("real archives use raw PNG or JPEG tiles with gzip metadata and directories",async()=>{
  for(const name of ["relief","bands","visible"]){
    const pm=await PMTiles.open(new Blob([file(`data/${name}.pmtiles`)]));
    assert.equal(pm.header.count,60);assert.equal(pm.header.minZoom,12);assert.equal(pm.header.maxZoom,13);
    const meta=await pm.metadata();
    if(name==="relief"){assert.equal(meta.encoding,"terrarium");assert.equal(meta.vertical_datum,"NAVD88");}
    else assert.match(meta.attribution,/Copernicus/);
    const data=await pm.tile(13,1315,2908);
    assert.ok(data.length>100);assert.equal(data[0],name==="visible"?255:137);
    assert.equal(await pm.tile(13,0,0),null);
    assert.equal(await pm.tile(10,0,0),null);
  }
  await assert.rejects(()=>unpack(gzipSync(Buffer.alloc(256)),2,255),/limit/);
});

function miniArchive(cycle=false) {
  const bytes=Buffer.alloc(142);bytes.write("PMTiles");bytes[7]=3;
  for(const [at,n] of [[8,127],[16,5],[24,132],[32,2],[40,134],[48,5],[56,139],[64,3]]){
    bytes.writeBigUInt64LE(BigInt(n),at);
  }
  bytes.set([1,1,1,2,0,1],96);
  bytes.set([1,0,0,5,1,123,125,1,0,...(cycle?[0,5,1]:[3,3,1]),97,98,99],127);
  return bytes;
}

test("leaf entries, runs, gaps and hostile or malformed PMTiles input",async()=>{
  const bytes=miniArchive(),header=readHeader(bytes,bytes.length);
  const pm=await PMTiles.open(new Blob([bytes]));
  assert.deepEqual(await pm.metadata(),{});
  assert.deepEqual(await pm.locate(0,0,0),{offset:139,length:3});
  assert.equal(new TextDecoder().decode(await pm.tile(1,0,0)),"abc");
  assert.equal(await pm.locate(1,1,1),null);
  assert.throws(()=>readDirectory(Uint8Array.of(1,0,1,2,0),header),/explicit/);
  assert.throws(()=>readDirectory(Uint8Array.of(2,0,1,2,1,1,1,1,0),header),/Overlapping/);
  const cycle=await PMTiles.open(new Blob([miniArchive(true)]));
  await assert.rejects(()=>cycle.tile(0,0,0),/levels/);
  for(const i of [0,7,8,24,56,101,117]){
    const bad=Buffer.from(bytes);bad[i]=127; if(i===8 || i===24)bad[i]=126;
    assert.throws(()=>readHeader(bad,bad.length));
  }
});

test("HTTP requests obey byte ranges, check validators and cap full responses",async()=>{
  const bytes=file("data/relief.pmtiles"),ranges=[];
  let behavior="range";
  const server=createServer((req,res)=>{
    if(behavior==="small"){res.writeHead(200);res.end(miniArchive());return;}
    if(behavior==="huge"){res.writeHead(200,{"Content-Length":2**25});res.end();return;}
    const m=/^bytes=(\d+)-(\d+)$/.exec(req.headers.range);
    if(!m){res.writeHead(400);res.end();return;}
    const start=+m[1],end=Math.min(bytes.length-1,+m[2]);ranges.push([start,end]);
    const content=`bytes ${start+(behavior==="invalid"?1:0)}-${end}/${bytes.length}`;
    res.writeHead(206,{"Content-Range":content,"ETag":behavior==="changed"?'"b"':'"a"'});
    res.end(bytes.subarray(start,end+1));
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  try {
    const url=`http://127.0.0.1:${server.address().port}/survey.pmtiles`;
    const pm=await PMTiles.open(url);
    const actual=await pm.tile(13,1315,2908);
    const local=await PMTiles.open(new Blob([bytes]));
    assert.deepEqual(actual,await local.tile(13,1315,2908));
    assert.deepEqual(ranges[0],[0,16383]);assert.equal(ranges.length,2);
    behavior="changed";await assert.rejects(()=>pm.metadata(),/range/);
    behavior="invalid";await assert.rejects(()=>PMTiles.open(url),/range/);
    behavior="huge";await assert.rejects(()=>PMTiles.open(url),/require HTTP/);
    behavior="small";assert.equal((await (await PMTiles.open(url)).tile(0,0,0))[0],97);
    const abort=new AbortController();abort.abort();await assert.rejects(()=>PMTiles.open(url,abort.signal));
  } finally {server.closeAllConnections();server.close();}
});

test("LAS WKT, RGB, withheld returns, chunk boundaries and truncated records",async()=>{
  const bytes=fixtures.laser(14000);
  const cloud=await readCloud(wasm,new Blob([bytes]));
  assert.equal(cloud.count,13999);assert.equal(cloud.epsg,32610);assert.equal(cloud.colorShift,8);
  for(let i=0;i<cloud.count;i++){
    const n=i<8?i:i+1;
    assert.equal(cloud.colors[i*3],n);
    assert.equal(cloud.colors[i*3+1],65535-n);
    assert.equal(cloud.colors[i*3+2],12290);
  }
  await assert.rejects(()=>readCloud(wasm,new Blob([bytes.subarray(0,bytes.length-1)])),/truncated/);
  bytes[104]|=128;
  await assert.rejects(()=>readCloud(wasm,new Blob([bytes])),/LAZ/);
});

test("standalone LAZ worker codec preserves every selected byte",()=>{
  const bytes=readFileSync(new URL("./fixtures/map-grid.laz",import.meta.url));
  const mod=new WebAssembly.Module(file("map_laz.wasm"));
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  const {memory,reserve,decode}=new WebAssembly.Instance(mod).exports;
  assert.equal(reserve(96*1024**2+1),0);
  const ptr=reserve(bytes.length);
  new Uint8Array(memory.buffer,ptr,bytes.length).set(bytes);
  const offset=bytes.readUInt32LE(96),raw=fixtures.laser();
  assert.equal(decode(offset,64,34,3),0);
  assert.equal(decode(0,64,36,1),0);
  const out=decode(offset,64,36,3);
  assert.ok(out);
  const begin=raw.readUInt32LE(96);
  for(let i=0;i<64;i+=3){
    const expected=raw.subarray(begin+i*36,begin+(i+1)*36);
    assert.deepEqual(Buffer.from(memory.buffer,out+i/3*36,36),expected);
  }
});

test("real crater cloud and oblique station/offset match projected coordinates",async()=>{
  const cloud=await readCloud(wasm,new Blob([file("data/rim.las.gz")]));
  assert.equal(cloud.count,111554);assert.equal(cloud.epsg,6339);assert.equal(cloud.vertical,5703);
  assert.equal(cloud.counts.get(2),23187);assert.equal(cloud.colors,null);
  const frame=cloudFrame(cloud,proj);
  assert.ok(frame.approximate && frame.overlap);
  const precise=cloudFrame({...cloud,registration:{epsg:6339,epoch:2010}},proj);
  assert.ok(!precise.approximate && precise.overlap);
  const location=position(...precise.locate(562499.48,5115502.53));
  close(location[0],-122.19008614090038,1e-10);close(location[1],46.190234341042746,1e-10);
  const control=55944*4;
  close(cloud.points[control],562499.48);close(cloud.points[control+1],5115502.53);
  close(cloud.points[control+2],rimReturn.h);assert.equal((cloud.points[control+3]>>>16)&255,2);
  const ll=frame.locate(562500,5115500);
  close(frame.source(...ll)[0],562500,1e-5);
  const a=[562000,5115000],b=[562600,5115800];
  const line=clipLine(a,b,cloud.lo,cloud.hi);
  const xy=stations(wasm,cloud,line);
  let count=0;
  for(let i=0;i<cloud.count;i++){
    const x=cloud.points[i*4]-a[0],y=cloud.points[i*4+1]-a[1];
    close(xy[i*2],.6*x+.8*y);close(xy[i*2+1],.6*y-.8*x);
    if(xy[i*2]>=0 && xy[i*2]<=1000 && Math.abs(xy[i*2+1])<=15)count++;
  }
  assert.ok(count>3000 && count<3650);
  assert.equal(clipLine(a,a,cloud.lo,cloud.hi),null);
  assert.equal(clipLine(a,[a[0]+500,a[1]],cloud.lo,cloud.hi),null);
  assert.equal(cloudFrame({...cloud,epsg:0},proj),null);
});

test("GeoJSON notes round trip, distinguish surface and ellipsoid height and validate input",()=>{
  const entries=[{name:"Rim",note:"Ground check",lon:-122,lat:46,z:1942.5,datum:"NAVD88"}];
  const json=pointFile(entries);
  assert.deepEqual(readPoints(json),entries);
  assert.deepEqual(JSON.parse(json).features[0].geometry.coordinates,[-122,46]);
  const other=JSON.parse(json).features[0];
  other.geometry.coordinates.push(2119);
  other.properties=null;
  const record=readPoints(JSON.stringify(other))[0];
  assert.equal(record.datum,"WGS 84 ellipsoid");assert.equal(record.z,2119);
  other.geometry.coordinates[1]=93;
  assert.throws(()=>readPoints(JSON.stringify(other)),/outside/);
  assert.throws(()=>readPoints('{"type":"FeatureCollection","features":[]}'),/No point/);
  assert.throws(()=>readPoints('{"type":"Feature","crs":{"type":"name"}}'),/CRS/);
});

const models=Object.fromEntries(["geoid12b","geoid18"].map(id=>[id,new GeoidModel(wasm,file("data/"+id+".bin"),id)]));

test("survey frames use explicit realizations, decimal epochs and the GRS 80 UTM grid",()=>{
  const p=monuments[1];
  // Independent PROJ pipelines EPSG:6319 → 6317 → inverse 8970 → 7789 → 7912.
  const r=solve(wasm,models,p,7912);
  close(r.out.lon,-122.230194238,1e-9);close(r.out.lat,46.277318704,1e-9);
  close(r.out.h,1180.526985229,1e-6);close(r.horizontal,1.398099569,1e-6);
  close(r.out.east,-1.32451942);close(r.out.north,.447583,1e-6);
  assert.ok(r.closure<1e-6);
  close(r.heights.geoid12b.n,-20.3105404860075);
  close(r.heights.geoid18.H,1201.1469311078);
  close(r.difference,-.0496093782);
  const grid=sourceGrid(wasm,p.lon,p.lat);
  assert.equal(grid[2],6339);close(grid[0],559310.5990428,1e-5);close(grid[1],5125147.768877,1e-5);
  const ll=fromGrid(wasm,...grid);
  close(ll[0],p.lon,1e-9);close(ll[1],p.lat,1e-9);
  assert.equal(fromGrid(wasm,0,0,32610),null);
  for(const src of frames.keys())for(const dst of frames.keys()){
    const a=frameTransform(wasm,p.lon,p.lat,p.h,2024.25,src,dst);
    const b=frameTransform(wasm,a.lon,a.lat,a.h,a.epoch,dst,src);
    assert.equal(b.epoch,2024.25);
    close(b.lon,p.lon,1e-10);close(b.lat,p.lat,1e-10);close(b.h,p.h,1e-6);
  }
  const later=solve(wasm,models,{...p,epoch:2024.5},7912);
  assert.ok(Math.abs(later.horizontal-r.horizontal)>.05);
  assert.equal(later.difference,null);assert.equal(later.heights,null);
  for(const code of [4326,4979,0])assert.throws(()=>solve(wasm,models,{...p,frame:code},7912),/explicit/);
  assert.throws(()=>solve(wasm,models,{...p,lon:4},7912),/area/);
  assert.throws(()=>solve(wasm,models,{...p,epoch:0},7912),/epoch/);
  assert.throws(()=>solve(wasm,models,{...p,lat:NaN},7912),/valid/);
});

test("geoid cells include outer edges, reject malformed grids and preserve the source height reference",()=>{
  const grid=models.geoid12b;
  assert.deepEqual(grid.shape,[241,181]);
  for(const lon of [-124,-120])for(const lat of [45,48])assert.ok(Number.isFinite(grid.sample(lon,lat)));
  assert.equal(grid.sample(-124.00001,45),null);assert.equal(grid.sample(NaN,48),null);
  const data=file("data/geoid12b.bin");
  assert.throws(()=>new GeoidModel(wasm,data.subarray(1),"geoid18"),/header/);
  assert.throws(()=>new GeoidModel(wasm,data.subarray(0,-4),"geoid12b"),/size/);
  assert.throws(()=>new GeoidModel(wasm,data,"toString"),/model/);
  const rim=solve(wasm,models,rimReturn,9989);
  close(rim.heights.geoid12b.H,2498.79);
  close(rim.heights.geoid18.H,2498.7404712379407);
  assert.throws(()=>solve(wasm,models,{...rimReturn,frame:9754},6319),/NAD83/);
  assert.throws(()=>solve(wasm,models,{...rimReturn,epoch:2020},6319),/2010/);
  assert.throws(()=>solve(wasm,{},rimReturn,6319),/coverage/);
  assert.throws(()=>solve(wasm,models,{...rimReturn,model:"constructor"},6319),/source geoid/);
  assert.equal(sourceGrid(wasm,181,46),null);
  const off=solve(wasm,models,{...monuments[0],lat:40},6319);
  assert.deepEqual(off.heights,{});assert.equal(off.difference,null);
  const series=transect(models,rim.nad);
  assert.equal(series[0].east,-12000);assert.equal(series[240].east,12000);
  close(series[120].change,rim.difference*100);
  assert.equal(transect(models,{...rim.nad,epoch:2020}).length,0);
});

test("the LiDAR section does not overlay profiles with conflicting registrations",()=>{
  const dem={epsg:6339,epoch:2010,model:"geoid12b"};
  assert.equal(traceConflict(dem,{...dem}),"");
  assert.equal(traceConflict(undefined,dem),"");
  assert.match(traceConflict(dem,{...dem,epoch:2018}),/epochs differ/);
  assert.match(traceConflict(dem,{...dem,model:"geoid18"}),/Geoids differ/);
});

test("control CSV validates complete files, geographic and projected forms, and exports auditable results",()=>{
  const points=[...monuments,{...rimReturn,name:'Crête, "A"'}];
  const read=s=>readControlCSV(s,wasm,models,7912);
  assert.deepEqual(read("\uFEFF"+template(points)),points);
  const csv=controlCSV(points,wasm,models,7912);
  assert.deepEqual(read(csv),points);
  const reportData=JSON.parse(report(solve(wasm,models,rimReturn,9754),models,"geoid18"));
  close(reportData.navd88.models.geoid12b.H,rimReturn.h);
  assert.equal(reportData.target.frame,9754);
  assert.equal(reportData.epoch_change,false);assert.equal(reportData.grids.length,2);
  const input="name,epsg,epoch,easting_m,northing_m,height_m,height_type,model\nRim,6339,2010,562499.48,5115502.53,2498.79,NAVD88,GEOID12B\n";
  const [p]=read(input);
  close(p.lon,rimReturn.lon,1e-9);close(p.lat,rimReturn.lat,1e-9);
  assert.equal(p.grid.epsg,6339);
  const projected=controlCSV([p],wasm,models,7912);
  assert.match(projected,/^name,epsg,epoch,easting_m,northing_m,/);
  assert.deepEqual(read(projected),[p]);
  assert.deepEqual(read(template([p])),[p]);
  assert.throws(()=>controlCSV([p,rimReturn],wasm,models,7912),/separately/);
  for(const invalid of ["=SUM(1)","-name","@fn","+cmd",'bad"field']){
    assert.throws(()=>read(input.replace("Rim",invalid)),/Row 2/);
  }
  for(const text of ["Rim,6339,0,562499,5115502,100,NAVD88,GEOID12B","Rim,6339,2010,562499,5115502,,NAVD88,GEOID12B",
                     "Rim,6339,2010,562499,5115502,100,NAVD88,", "Rim,6339,2010,562499,5115502,100,NAVD88,other", "missing"]){
    assert.throws(()=>read(input+text),/Row 3/);
  }
  assert.throws(()=>read(template(points).replace("6319","4326")),/Row 2/);
  assert.throws(()=>read(template(points).replace("name","model")),/unique columns/);
  assert.throws(()=>read(template([])),/No observations/);
  assert.throws(()=>read(template(Array(5001).fill(monuments[0]))),/5,000/);
});

test("fit the registered UTM example and regional observation lists on desktop and phones",()=>{
  const rim=readControlCSV(file("data/rim-utm.csv").toString(),wasm,models,7912);
  assert.equal(rim.length,26);
  const map=new ControlViewport();
  assert.equal(observationBounds([]),null);
  for(const sites of [rim,[rim[0]],monuments,[{lon:-77,lat:39},{lon:-122,lat:47}]]){
    map.extent=observationBounds(sites);
    map.home();
    for(const [w,h] of [[1260,708],[304,364],[900,460]]){
      map.resize(w,h);
      const fit=map.scale;
      assert.ok(fit>0 && Number.isFinite(fit));
      for(const p of sites)assert.ok(map.within(...map.at(p.lon,p.lat),20),p.name);
      map.zoom(2);map.pan(20,60);map.home();
      close(map.scale,fit);
    }
  }
});

test("compare DEM against all ground returns on the original grid, independently sampled with rasterio and SciPy",async()=>{
  const registration={epsg:6339,epoch:2010,model:"geoid12b"};
  const src=await readTiff(new Blob([file("data/rim-elevation.tif")]));
  const cloud=await readCloud(wasm,new Blob([file("data/rim.las.gz")]));
  const grid=assessmentSurface({...src,registration},"NAVD88");
  const {stats,worst,reasons,ranked}=await assess(wasm,models,grid,groundPoints({...cloud,registration}));
  assert.equal(aboveLimit(ranked,1).length,152);
  assert.equal(aboveLimit(ranked,2).length,17);
  assert.equal(aboveLimit(ranked,stats.max).length,0);
  assert.equal(ranked[0],worst);
  assert.equal(ranked[1].point.name,"LiDAR 84198");
  const flagged=differenceCSV(grid,aboveLimit(ranked,3),3).trim().split(/\r?\n/);
  assert.equal(flagged.length,5);
  assert.match(flagged[0],/limit_m,absolute_difference_rank$/);
  assert.match(flagged[4],/,3,4$/);
  assert.equal(stats.n,23187);assert.equal(reasons.size,0);
  close(stats.mean,.009867621649273302);close(stats.mae,.07794972875858712);
  close(stats.rmse,.1766122435300875);close(stats.p95,.24369396403153587);
  close(stats.max,5.3908756858986635);
  close(worst.east,562292.51);close(worst.north,5115754.5);close(worst.delta,-stats.max);
  const observations=readControlCSV(file("data/rim-utm.csv").toString(),wasm,models,7912);
  const subset=await assess(wasm,models,grid,observations);
  assert.equal(subset.stats.n,26);close(subset.worst.delta,worst.delta);
  for(const p of observations){
    const i=4*(Number(p.name.split(" ")[1])-1);
    assert.equal((cloud.points[i+3]>>>16)&255,2);
    close(p.grid.east,cloud.points[i]);close(p.grid.north,cloud.points[i+1]);close(p.h,cloud.points[i+2]);
  }
  assert.equal(residualStats(wasm,[]),null);
  const all=residualStats(wasm,Array.from({length:74000},(_,i)=>({delta:i%2?-.5:1.25})));
  close(all.mean,.375);close(all.mae,.875);close(all.rmse,Math.sqrt(.90625));
  const points=[...monuments,rimReturn,{...rimReturn,epoch:2011}];
  const compare=await assess(wasm,models,grid,points);
  assert.equal(compare.stats.n,1);
  assert.equal(compare.reasons.get("Epoch mismatch"),1);assert.equal(compare.reasons.get("Outside terrain"),4);
  const rows=differenceCSV(grid,compare.rows).trim().split(/\r?\n/);
  assert.equal(rows.length,points.length+1);
  assert.match(rows[0],/source_grid_epsg,source_easting_m,source_northing_m,source_longitude_deg,source_latitude_deg$/);
  assert.ok(rows[1].endsWith(","+points[0].lon+","+points[0].lat));
  assert.throws(()=>assessmentSurface(src,"NAVD88"),/NAD83/);
  assert.throws(()=>assessmentSurface({...src,registration},"Datum unknown"),/NAVD88/);
  assert.throws(()=>[...groundPoints(cloud)],/NAVD88/);
});

test("review thresholds compare absolute values before display rounding and exclude ties at the limit",()=>{
  const ranked=[-1, .201, -.20009, .2, -.2, 0].map(delta=>({delta}));
  assert.equal(aboveLimit(ranked,null),ranked);
  assert.deepEqual(aboveLimit(ranked,.2),ranked.slice(0,3));
  assert.deepEqual(aboveLimit(ranked,0),ranked.slice(0,5));
  for(const invalid of [NaN,Infinity,-1])assert.deepEqual(aboveLimit(ranked,invalid),[]);
  assert.equal(ranked.length,6);
});

test("height checks reconcile geoid models, respect rotated rasters and leave no-data rows blank",async()=>{
  const grid={epsg:6339,east:562499.48,north:5115502.53};
  const registration={epsg:6339,epoch:2010,model:"geoid18"};
  const input={width:2,height:2,values:Float32Array.of(2500,2600,2400,NaN),
    transform:[grid.east-1.5,2,1,grid.north+.5,1,-2],registration};
  const surface=assessmentSurface(input,"NAVD88");
  const points=[{...rimReturn,grid},{...rimReturn,grid:{...grid,east:grid.east+3,north:grid.north-1}}];
  const checked=await assess(wasm,models,surface,points);
  close(checked.rows[0].delta,2500-2498.74047123794);
  assert.equal(checked.rows[1].reason,"No elevation in cell");
  const off=await assess(wasm,{},surface,points);
  assert.equal(off.stats,null);
  assert.equal(off.reasons.size,1);
  const abort=new AbortController();
  abort.abort();
  await assert.rejects(assess(wasm,models,surface,points,abort.signal),{name:"AbortError"});
});
