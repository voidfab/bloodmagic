// node --test scripts/check_survey_window.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {openAsBlob} from "node:fs";
import {fileURLToPath} from "node:url";
import {createServer} from "node:http";
import {once} from "node:events";
import {geometry} from "../docs/web_blueprint_studio/geometry.js";
import {campusTie as site} from "../docs/web_blueprint_studio/station.js";
import {readWindow,openLayers,offlineLayer,windowGrid,centerOf,sampleIndex} from "../docs/web_blueprint_studio/window-data.js";
import {frame} from "../docs/web_blueprint_studio/window-plot.js";
import {readCloud} from "../docs/web_map_studio/lidar.js";
import {readTiff,openTiff,tiffWindow} from "../docs/web_map_studio/geotiff.js";
import {writeTiff} from "../docs/web_map_studio/geotiff-export.js";
import {decodeNode} from "../docs/web_map_studio/copc-codec.js";
import {openCopc,selectNodes,pointWindow} from "../docs/web_map_studio/copc.js";
import {SurveySource,maxRange} from "../docs/web_map_studio/survey-bytes.js";
import {HttpRangeError} from "../docs/web_map_studio/pmtiles.js";

const dir=new URL("../docs/web_map_studio/",import.meta.url);
const instance=async p=>(await WebAssembly.instantiate(await readFile(new URL(p,dir)),{})).instance.exports;
const wasm=await instance("map_atlas_studio.wasm"),codec=await instance("map_laz.wasm");
const kernel=geometry(await instance("../web_blueprint_studio/atlas_plans.wasm"));
const decoder=prefix=>({decode:(b,n)=>decodeNode(codec,prefix,b,n),close(){}});
const [dem,aerial,points]=await Promise.all(sampleIndex().map(p=>openAsBlob(fileURLToPath(p))));
const spec={zero:2242,epoch:2010,assume:true,cap:240000,clean:true};
const pose={x:30,y:16,width:144},params={wasm,site,kernel,decoder,pose,spec};
const bounds=[562496,5115875,562640,5115987];
const bytes=async b=>new Uint8Array(await b.arrayBuffer());
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);

test("local ranges coalesce in address order, return in caller order and never alias cache memory",async()=>{
  const input=Uint8Array.from({length:70000},(_,i)=>i%251);
  const file=new SurveySource(new Blob([input]),{cache:16384});
  const io=await file.open();
  assert.equal(io.stats().reads,1);
  const ranges=[{at:30300,n:300},{at:110,n:8},{at:30000,n:266}];
  const blocks=await io.many(ranges);
  assert.equal(io.stats().reads,2);
  for(const [i,{at,n}] of ranges.entries())assert.deepEqual(blocks[i],input.slice(at,at+n));
  blocks[2].fill(0);
  assert.deepEqual(await io.read(30000,183),input.slice(30000,30183));
  assert.equal(io.stats().reads,2);
  assert.ok(io.stats().resident<=16384);
  const fresh=file.window({limit:1});
  assert.deepEqual(await fresh.read(30000,72),input.slice(30000,30072));
  await assert.rejects(fresh.read(0,14),/budget/);
  for(const args of [[0,0],[-1,8],[70000,1],[0,Infinity],[.5,12],[0,maxRange+1]]){
    await assert.rejects(io.read(...args),/range/);
  }
  const controller=new AbortController(),aborted=file.window({signal:controller.signal});
  controller.abort();
  await assert.rejects(aborted.read(30000,72),{name:"AbortError"});
  const direct=await new SurveySource(Buffer.from(input)).open();
  const [part]=await direct.many([{at:90,n:5}]);
  structuredClone(part,{transfer:[part.buffer]});
  assert.deepEqual(await direct.read(90,5),input.slice(90,95));
});

test("HTTP partial responses require matching bounds, source size and validators",async t=>{
  const requests=[];
  const payload=Buffer.alloc(65000,105);
  const server=createServer((req,res)=>{
    const [a,z]=req.headers.range.slice(6).split("-").map(Number);
    const b=Math.min(z,payload.length-1);
    requests.push([a,b]);
    if(req.url==="/whole")return res.writeHead(200).end(payload);
    const len=payload.length+Number(req.url==="/resize"&&a!==0);
    const tag=req.url==="/change"&&a!==0?"b":"a";
    res.writeHead(206,{"Content-Range":"bytes "+(a+Number(req.url==="/bad"))+"-"+b+"/"+len,"ETag":tag});
    res.end(payload.subarray(a,b+1-Number(req.url==="/short")));
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>{server.close();server.closeAllConnections();});
  const url="http://127.0.0.1:"+server.address().port;
  const file=new SurveySource(url+"/data?secret=local");
  const io=await file.open();
  assert.equal(file.name,"data");assert.equal(io.size,65000);
  assert.deepEqual(await io.read(34000,16),new Uint8Array(16).fill(105));
  await io.read(34001,9);
  assert.deepEqual(requests,[[0,16383],[34000,34015]]);
  assert.equal(file.received,16400);
  assert.throws(()=>new SurveySource("file:///art.tif"),/HTTPS/);
  assert.throws(()=>new SurveySource("https://u:p@example.org/file"),/HTTPS/);
  assert.throws(()=>new SurveySource("http://example.org/s.tif"),/HTTPS/);
  await assert.rejects(new SurveySource(url+"/whole").open(),/range/);
  for(const [path,reason] of [["bad",/different bytes/],["short",/Truncated/]]){
    const source=new SurveySource(url+"/"+path);
    await assert.rejects(source.open(),e=>e instanceof HttpRangeError&&reason.test(e.message));
    assert.equal(source.size,undefined);
    assert.equal(source.received,0);
  }
  const sample=new SurveySource(url+"/whole",{sample:true});
  await sample.open();assert.equal(sample.received,payload.length);
  for(const path of ["change","resize"]){
    const source=new SurveySource(url+"/"+path);
    const io=await source.open(),n=requests.length;
    await assert.rejects(io.read(43000,1),e=>e instanceof HttpRangeError&&/source changed/.test(e.message));
    assert.equal(requests.length,n+1,"A user URL must not be retried");
    assert.equal(source.size,payload.length);
    assert.equal(source.received,16384);
    assert.equal(source.hit(43000,1),null);
  }
});

test("native COG windows match the ordinary raster decoder including tile seams and overview placement",async()=>{
  for(const file of [dem,aerial]){
    const source=new SurveySource(file),io=await source.open(),meta=await openTiff(io);
    assert.deepEqual(meta.levels.map(l=>l.factor),[1,2,4,8]);
    assert.ok(io.stats().bytes<file.size/10);
    const r=await tiffWindow(io,meta,[116.2,103,279,183.9]);
    assert.deepEqual([r.width,r.height,r.blocks],[163,81,6]);
    const whole=await readTiff(file);
    const k=meta.dem?"values":"rgba",n=meta.dem?1:4;
    for(let y=0;y<r.height;y++){
      const start=((y+103)*whole.width+116)*n;
      assert.deepEqual(r[k].subarray(y*r.width*n,(y+1)*r.width*n),whole[k].subarray(start,start+r.width*n));
    }
    const coarse=await tiffWindow(io,meta,[116,104,280,184],{factor:4});
    const [x,a,b,y,c,d]=meta.transform;
    assert.deepEqual(coarse.transform,[x+a*116+b*104,a*4,b*4,y+c*116+d*104,c*4,d*4]);
    assert.deepEqual([coarse.factor,coarse.width,coarse.height,coarse.blocks],[4,41,20,1]);
    assert.ok(io.stats().bytes<file.size/2);
    await assert.rejects(tiffWindow(io,meta,[-5,-5,-1,-1]),/cover/);
    await assert.rejects(tiffWindow(io,meta,[0,0,117,202],{limit:100}),/large/);
  }
});

test("a rotated crop keeps both affine terms, nodata and converted vertical units",async()=>{
  const values=Float32Array.from({length:800},(_,k)=>k/2);
  values[7*40+13]=NaN;
  const source=writeTiff({width:40,height:20,epsg:6339,transform:[999,.6,.1,500,.2,-.6],values});
  const io=await new SurveySource(source).open(),meta=await openTiff(io);
  const local=await tiffWindow(io,meta,[10,6,15,9]);
  assert.deepEqual(local.transform,[1005.6,.6,.1,498.4,.2,-.6]);
  assert.ok(Number.isNaN(local.values[8]));
  const exported=offlineLayer({output:{terrain:{...local,verticalUnit:9002}}},"terrain");
  const saved=await readTiff(exported);
  assert.deepEqual(saved.transform,local.transform);
  assert.equal(saved.values[0],Math.fround(125*.3048));
  assert.ok(Number.isNaN(saved.values[8]));
});

test("COPC spatial selection reproduces the published 118,447-return control box",async()=>{
  const io=await new SurveySource(points).open();
  const meta=await openCopc(io,wasm);
  assert.equal(meta.epsg,6339);assert.equal(meta.total,348402);
  assert.equal(meta.format,6);
  assert.ok(io.stats().bytes<points.size/8);
  const coarse=await pointWindow(io,meta,bounds,{depth:0,decoder});
  const result=await pointWindow(io,meta,bounds,{decoder});
  assert.equal(result.count,118447);
  assert.ok(result.blocks>coarse.blocks&&result.count>coarse.count);
  assert.ok(result.visited<meta.total);
  assert.equal(result.sampled||result.capped,false);
  assert.ok(io.stats().bytes<points.size);
  const saved=await readCloud(wasm,result.file);
  assert.equal(saved.count,result.count);
  assert.equal(saved.epsg,6339);
  for(let j=0;j<saved.count*4;j+=4){
    const x=saved.points[j],y=saved.points[j+1];
    if(x<bounds[0]||x>=bounds[2]||y<bounds[1]||y>=bounds[3])assert.fail([x,y].join());
  }
  const buf=await bytes(result.file),v=view(buf);
  assert.equal(buf[104],6);
  assert.equal(Number(v.getBigUint64(247,true)),saved.count);
  assert.equal(v.getUint32(96,true)+saved.count*30,buf.length);
  const outside=await pointWindow(io,meta,[0,0,3,3],{decoder});
  assert.equal(outside.file,null);assert.equal(outside.visited,0);
});

test("the point cap follows spatial clipping and returns a deterministic sample, preserving the cached source",async()=>{
  const src=new SurveySource(points),io=await src.open(),meta=await openCopc(io,wasm);
  const options={decoder,cap:2048};
  const first=await pointWindow(io,meta,bounds,options);
  const again=src.window();
  const second=await pointWindow(again,meta,bounds,options);
  assert.ok(first.sampled);assert.equal(first.eligible,118447);assert.equal(first.count,2048);
  assert.deepEqual(await bytes(first.file),await bytes(second.file));
  assert.equal(again.stats().bytes,0);
  await assert.rejects(pointWindow(io,meta,bounds,{decoder,cap:240001}),/budget/);
  const ctr=new AbortController();
  let closed=0;
  await assert.rejects(pointWindow(src.window({signal:ctr.signal}),meta,bounds,{
    decoder:prefix=>({...decoder(prefix),close:()=>closed++}),progress:()=>ctr.abort()
  }),{name:"AbortError"});
  assert.equal(closed,1);
});

test("bad point headers, chunk lengths, counts and recursive pages stop at the boundary",async()=>{
  const io=await new SurveySource(points).open(),meta=await openCopc(io,wasm);
  const {chosen}=await selectNodes(io,meta,bounds);
  const {at,n,count}=chosen[0],chunk=await io.read(at,n);
  assert.throws(()=>decodeNode(codec,meta.prefix,chunk,count+1),/Inconsistent/);
  assert.throws(()=>decodeNode(codec,meta.prefix,chunk.subarray(0,-1),count),/Inconsistent/);
  const bogus=chunk.slice();
  view(bogus).setUint32(meta.size+4,0xffffffff,true);
  assert.throws(()=>decodeNode(codec,meta.prefix,bogus,count),/Inconsistent/);
  const prefix=meta.prefix.slice();
  prefix[104]=131;
  await assert.rejects(openCopc(await new SurveySource(prefix).open(),wasm),/format/);
  const circular=new Uint8Array(32),v=view(circular);
  v.setBigUint64(16,BigInt(meta.root.at),true);v.setInt32(24,32,true);v.setInt32(28,-1,true);
  const repeat={...io,read:async()=>circular},single={...meta,root:{at:meta.root.at,n:32}};
  await assert.rejects(selectNodes(repeat,meta,bounds),/Truncated COPC/);
  await assert.rejects(selectNodes(repeat,single,bounds),/hierarchy/);
  v.setInt32(0,34,true);
  await assert.rejects(selectNodes(repeat,single,bounds),/key/);
  await assert.rejects(selectNodes(io,{...meta,total:1},bounds),/count/);
  await assert.rejects(selectNodes(io,meta,[0,0,1,Infinity]),/finite/);
});

test("the display, registered grid and pointer use reciprocal project metres",()=>{
  const rect=frame(pose,933,712);
  assert.deepEqual(centerOf(windowGrid(pose)),pose);
  for(const [a,b] of [[0,0],[30,16],[-42,-41.6],[102,73.6]]){
    const [u,v]=rect.local(...rect.pt(a,b));
    assert.ok(Math.abs(u-a)<1e-10&&Math.abs(v-b)<1e-10);
  }
  for(const width of [NaN,1,9601,Infinity])assert.throws(()=>windowGrid({...pose,width}),/width/);
});

test("the full site loads progressively and every final source crop reopens offline",async()=>{
  const layers=await openLayers([aerial,dem,points],params);
  const preview=await readWindow(layers,{...params,preview:true});
  assert.ok(preview.stats.terrain.factor>1&&preview.stats.imagery.factor>1);
  assert.throws(()=>offlineLayer(preview,"terrain"),/finish/);
  const final=await readWindow(layers,params),g=final.grid;
  assert.equal(g.valid,20769);assert.equal(g.cloud.ids.length,121558);
  assert.ok(Math.abs(g.zero+g.heights[10384]-2239.1628)<.001);
  assert.equal(g.photo.width,242);assert.equal(g.photo.height,195);
  assert.equal(final.stats.points.visible,g.cloud.ids.length);
  // These 47 uncached nodes span 14 contiguous byte ranges across levels.
  assert.ok(final.stats.points.reads<=14);
  assert.ok(final.stats.points.bytes<=822000);
  assert.ok(preview.stats.points.level<final.stats.points.level);
  for(const k of ["terrain","imagery"]){
    const crop=await readTiff(offlineLayer(final,k));
    const raster=final.output[k];
    assert.deepEqual(crop.transform,raster.transform);
    assert.deepEqual(crop.values??crop.rgba,raster.values??raster.rgba);
    assert.equal(crop.epsg,raster.epsg);
  }
  const raw=await readCloud(wasm,offlineLayer(final,"points"));
  assert.equal(raw.count,final.stats.points.count);
  assert.deepEqual(raw.points,g.cloud.source.points);
  const repeat=await readWindow(layers,params);
  for(const s of Object.values(repeat.stats))assert.equal(s.bytes,0);
  const miss=await readWindow(layers,{...params,pose:{x:3000,y:2000,width:20}});
  assert.equal(miss.available,0);assert.equal(miss.grid.cloud,undefined);
  assert.deepEqual(miss.output,{});
});

test("incompatible or ambiguous input fails before a new surface can be applied",async()=>{
  await assert.rejects(openLayers([dem,dem],params),/one source/i);
  await assert.rejects(openLayers([],params),/one elevation/);
  await assert.rejects(openLayers([dem],{...params,spec:{...spec,zero:NaN}}),/zero/);
  await assert.rejects(openLayers([dem],{...params,spec:{...spec,assume:false}}),/NAD83/);
  const layers=await openLayers([dem,points],params);
  const signal=AbortSignal.abort();
  await assert.rejects(readWindow(layers,{...params,signal}),{name:"AbortError"});
  const bad=(await bytes(dem)).slice();
  const v=view(bad),at=v.getUint32(4,true);
  v.setUint32(at+2+v.getUint16(at,true)*12,at,true);
  await assert.rejects(openTiff(await new SurveySource(bad).open()),/overview chain/);
});
