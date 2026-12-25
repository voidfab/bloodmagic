// node --test scripts/check_vectors.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {PMTiles} from "../docs/web_map_studio/pmtiles.js";
import {address} from "../docs/web_map_studio/spherical.js";
import {unpackVector,vectorFeatures} from "../docs/web_map_studio/vector.js";

const file=name=>readFileSync(new URL("../docs/web_map_studio/"+name,import.meta.url));
const module=name=>new WebAssembly.Instance(new WebAssembly.Module(file(name+".wasm"))).exports;
const wasm=module("atlas_vector");
const decode=b=>vectorFeatures(unpackVector(wasm,b),b);

function fixture({geometry=[9,1,2],type=1,tags=[0,0],value=[10,3,82,101,100],extent=[128,32]}={}){
  const block=(n,a)=>[n,a.length,...a];
  const feature=[8,255,255,255,255,255,255,255,255,255,1,...block(18,tags),24,type,...block(34,geometry)];
  const layer=[...block(10,[114,100]),...block(18,feature),...block(26,[99]),...block(34,value),40,...extent,120,2];
  return new Uint8Array(block(26,layer));
}

test("MVT typed properties, buffered vertices, extents and exact feature IDs",()=>{
  const t=decode(fixture({extent:[128,16]}));
  assert.deepEqual(t.layers.get("rd"),{version:2,extent:2048,count:1});
  assert.deepEqual(t.features[0].parts,[[-2,2]]);
  assert.equal(t.features[0].id,"18446744073709551615");
  assert.equal(t.features[0].props.c,"Red");
  assert.equal(Object.getPrototypeOf(t.features[0].props),null);
  for(const [value,expected] of [
    [[21,0,0,128,63],1],[[25,0,0,0,0,0,0,0,192],-2],[[40,8],8],[[48,15],-8],
    [[32,255,255,255,255,255,255,255,255,255,1],-1],[[56,1],true],
  ])assert.equal(decode(fixture({value})).features[0].props.c,expected);
  assert.equal(t.features[0].props.c,"Red","later Wasm scratch never aliases the decoded features");
});

test("MVT rejects truncated messages, invalid tags and polygons collapsed during quantization",()=>{
  const bytes=fixture();
  for(let i=1;i<bytes.length;i++)assert.throws(()=>decode(bytes.subarray(0,i)),/Invalid MVT/);
  for(const params of [{geometry:[9,4,6,10,2,7,15],type:3},{tags:[0,1]},{extent:[0]},
    {geometry:[9,1,2,10,4,5,15],type:2},{tags:[0]},{value:[10,255]}]){
    assert.throws(()=>decode(fixture(params)),/Invalid MVT/);
  }
  assert.throws(()=>unpackVector(wasm,new Uint8Array(8388609)),/8 MiB/);
});

const source=async name=>PMTiles.open(new Blob([file("data/streets/"+name+".pmtiles")]));
for(const name of ["seattle","sound"])test("Every addressed tile is decodable in "+name,async()=>{
  const pm=await source(name),h=pm.header,meta=await pm.metadata();
  assert.match(meta.attribution,/OpenStreetMap/);
  assert.ok(meta.bm_index.some(p=>p[0]==="Seattle"));
  let count=0,total=0;
  const layers=new Set();
  for(let z=h.minZoom;z<=h.maxZoom;z++){
    const tl=address(h.bounds[0],h.bounds[3],z),br=address(h.bounds[2],h.bounds[1],z);
    for(let y=tl.y;y<=br.y;y++)for(let x=tl.x;x<=br.x;x++){
      const bytes=await pm.tile(z,x,y);
      if(!bytes)continue;
      const tile=decode(bytes);
      for(const k of tile.layers.keys())layers.add(k);
      count++;total+=tile.features.length;
    }
  }
  assert.equal(count,h.count);
  assert.ok(total>100000);
  for(const layer of ["water","transportation","landuse",name==="seattle"?"building":"boundary"])assert.ok(layers.has(layer));
});

import {Camera,tileCentre,tileForId,xyz,archiveURL,sampleArchive,sources} from "../docs/web_map_studio/tile-source.js";
import {tileId} from "../docs/web_map_studio/pmtiles.js";

test("Each bundled PMTiles archive uses a single bounded response",async t=>{
  let reads=0;
  const signal=new AbortController().signal;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    reads++;
    assert.equal(opts.signal,signal);
    assert.equal(opts.credentials,"omit");
    assert.equal(new Headers(opts.headers).has("range"),false);
    assert.ok(url.search);
    return new Response(readFileSync(url),{headers:{etag:'"build-'+reads+'"'}});
  });
  for(const [name,[,path]] of Object.entries(sources)){
    const bytes=await sampleArchive(name,signal);
    assert.ok(bytes instanceof Uint8Array&&bytes.byteLength<5*1024*1024);
    assert.deepEqual(Buffer.from(bytes),file(path));
    const pm=await PMTiles.open(bytes);
    assert.equal(pm.source.size,bytes.byteLength);
    await assert.rejects(()=>pm.source.read(bytes.byteLength-3,4),/Short buffer read/);
    await pm.metadata();
  }
  await assert.rejects(()=>sampleArchive("__proto__"),/Unknown/);
  assert.equal(reads,Object.keys(sources).length);
});

test("A sliced memory view reads the same Seattle tile as a local file without copying the archive",async()=>{
  const bytes=file("data/streets/seattle.pmtiles");
  const padded=new Uint8Array(bytes.byteLength+40);
  padded.set(bytes,17);
  const memory=await PMTiles.open(padded.subarray(17,bytes.byteLength+17));
  const disk=await source("seattle");
  assert.deepEqual(memory.header,disk.header);
  const key=[15,5248,11443];
  const span=await memory.locate(...key);
  assert.ok(span);
  const stored=await memory.source.read(span.offset,span.length);
  assert.equal(stored.buffer,padded.buffer);
  assert.deepEqual(await memory.tile(...key),await disk.tile(...key));
});

test("Partial and oversized sample responses cannot become offline archives",async t=>{
  for(const response of [
    new Response(new Uint8Array(127),{status:206}),
    new Response("tiny",{headers:{"Content-Length":9*1024*1024}}),
    new Response(new Uint8Array(8*1024*1024+1))
  ]){
    const mock=t.mock.method(globalThis,"fetch",async()=>response);
    await assert.rejects(()=>sampleArchive("world"),/unavailable|Size limit/);
    mock.mock.restore();
  }
});

test("Inspector Hilbert IDs round-trip every supported zoom without 32-bit truncation",()=>{
  for(let z=0;z<=26;z++){
    const n=2**z;
    for(const x of [0,n-1,Math.floor(n*.3)])for(const y of [0,n-1,Math.floor(n*.7)]){
      const key=z+"/"+x+"/"+y,t=tileForId(tileId(z,x,y));
      assert.equal(t.key,key);
      assert.deepEqual(t,xyz(key));
      assert.deepEqual(t,xyz(String(t.id)));
      assert.equal(address(...tileCentre(t),z).key,key);
    }
  }
  for(const bad of ["", "1/4/0","27/0/0","1/1","-1","9e100",String((4**27-1)/3)])assert.equal(xyz(bad),null);
  for(const bad of ["data:text/html,abc","http://example.org","https://user@example.org/"])assert.throws(()=>archiveURL(bad));
});

test("Viewport retains a wheel anchor, respects archive edges and only requests native levels",async()=>{
  const pm=await source("seattle"),cam=new Camera(pm.header);
  cam.resize(950,700);
  const q=cam.coordinate(330,220);
  cam.magnify(4,330,220);
  assert.ok(Math.hypot(...cam.screen(q).map((v,i)=>v-[330,220][i]))<1e-5);
  assert.equal(cam.z,15);
  assert.ok(cam.visible().length<12);
  cam.pan(1e10,1e10);
  assert.ok(cam.contains(cam.center));
  assert.equal(cam.contains([-1,50]),false);
  cam.magnify(.00001);
  assert.equal(cam.z,11);
  cam.fit([[-122.339,47.61],[-122.336,47.616]]);
  assert.ok(cam.zoom>15);
});

import {WalkNetwork,searchIndex} from "../docs/web_map_studio/walk.js";
import {Plan,importPlan,item} from "../docs/web_map_studio/planning.js";

const geo=module("map_atlas_studio");

test("Offline walk preserves via points, follows source links and round-trips through GeoJSON",async()=>{
  const meta=await (await source("seattle")).metadata();
  const index=searchIndex(meta),network=new WalkNetwork(wasm,meta.bm_walk);
  const names=["Space Needle","Olympic Sculpture Park","Pike Place Market"];
  const stops=names.map(name=>index.find(row=>row[0]===name).slice(2,4));
  const plan=new Plan(geo,network,[item("walk","Waterfront",stops,[],names)]);
  const {metres,path,legs}=plan.stats;
  assert.ok(metres>1990&&metres<2025);
  assert.equal(legs.length,2);
  assert.ok(path.length>130);
  assert.deepEqual(path[0],network.point(network.snap(stops[0])));
  for(let i=1;i<path.length;i++){
    const a=network.snap(path[i-1]),b=network.snap(path[i]);
    assert.ok(network.streets.has(network.edge(a,b))||network.point(a).every((v,j)=>v===network.point(b)[j]));
  }
  assert.throws(()=>plan.put([-122.37,47.6]),/200 m/);
  const out=plan.geojson("© OpenStreetMap");
  const copy=new Plan(geo,network,importPlan(out,true));
  assert.deepEqual(copy.stats.path,path);
  const nonRouting=importPlan(out);
  assert.equal(nonRouting[0].kind,"line");
  assert.equal(nonRouting[0].points.length,path.length);
  plan.erase(1);
  assert.ok(plan.stats.metres<metres);
  plan.undo();assert.equal(plan.stats.metres,metres);
  plan.undo(true);assert.ok(plan.stats.metres<metres);
});

test("Plan import preserves polygon holes, removes duplicate closure and reports net area",()=>{
  const square=[[0,0],[1,0],[1,1],[0,1],[0,0]],hole=[[.1,.1],[.8,.1],[.8,.8],[.1,.8],[.1,.1]];
  const items=importPlan({type:"MultiPolygon",coordinates:[[square,hole],[square]]});
  const plan=new Plan(geo,null,items);
  assert.equal(plan.current.points.length,4);
  assert.ok(plan.stats.metres>755000);
  assert.ok(Math.abs(plan.stats.area/plan.result(items[1]).area-.51)<.001);
  const out=plan.geojson("test");
  assert.equal(out.features[0].geometry.coordinates[0].length,5);
  assert.equal(out.features[0].geometry.coordinates[1].length,5);
  assert.equal(importPlan(out)[0].holes.length,1);
  assert.throws(()=>plan.put([.1,.2],"",0,true),/inside|cross/);
  assert.deepEqual(plan.current.points[0],[0,0]);
  assert.throws(()=>importPlan({type:"Point",coordinates:[1,89]}),/WGS/);
  assert.throws(()=>importPlan({type:"Polygon",coordinates:[square.slice(0,-1)]}),/closed/);
  assert.throws(()=>new WalkNetwork(wasm,{base:[0,0],xy:[1,2],paths:[[0,0,2]],names:["test"]}),/Invalid/);
});

test("Invalid edit preserves the previous measurement and history",()=>{
  const plan=new Plan(geo,null,[item("area","Draft",[[0,0],[1,0],[1,1]])]);
  assert.throws(()=>plan.put([.5,-1]),/cross/);
  assert.equal(plan.current.points.length,3);
  assert.equal(plan.history.length,0);
  plan.put([0,1]);plan.undo();plan.undo(true);
  assert.equal(plan.current.points.length,4);
});

import {along} from "../docs/web_map_studio/playback.js";
import {track} from "../docs/web_map_studio/planning.js";

test("Natural Earth covers every cell at zooms 0 to 5, including empty ocean tiles",async()=>{
  const pm=await PMTiles.open(new Blob([file("data/globe/world.pmtiles")]));
  assert.equal(pm.header.count,1365);
  for(let z=0;z<=5;z++)for(let x=0;x<2**z;x++)for(let y=0;y<2**z;y++){
    const bytes=await pm.tile(z,x,y);assert.ok(bytes);
    const {layers}=decode(bytes);if(!z)assert.ok(layers.has("land")&&layers.has("boundary"));
  }
});

test("E7 rounding at coverage edges does not include a phantom raster row",async()=>{
  const pm=await PMTiles.open(new Blob([file("data/visible.pmtiles")]));
  const cam=new Camera(pm.header);cam.resize(2400,2400);
  assert.equal(cam.visible().length,12);
  cam.set(pm.header.center,13);
  assert.equal(cam.visible().length,48);
});

test("Distance trace passes through waypoints and follows a short arc across 180°",()=>{
  const path=[[178,30],[-178,30],[-175,30]],t=track(geo,path);
  const first=track(geo,path.slice(0,2));
  assert.deepEqual(along(t,0).p,path[0]);
  assert.deepEqual(along(t,t.metres).p,path[2]);
  assert.ok(Math.abs(Math.abs(along(t,first.metres/2).p[0])-180)<1e-6);
});

test("Local plans use the WGS 84 tangent plane for dimensions, holes and playback",()=>{
  // At the equator these angles give 24 m east and 40 m north.
  const x=24/6378137*180/Math.PI,y=40/6335439.32729282*180/Math.PI;
  const ring=[[0,0],[x,0],[x,y],[0,y]];
  const hole=ring.map(([u,v])=>[x/4+u/2,y/4+v/2]);
  const plan=new Plan(geo,null,[item("area","Deck",ring),item("area","Cutout",ring,[hole]),
    item("line","Path",ring),item("line","Regional",[[0,0],[1,0]]),
    item("line","Long arc",[[0,0],[179.9999,0]])]);
  const [deck,cutout,path,region,far]=plan.items.map(s=>plan.result(s));
  assert.equal(deck.basis,"WGS 84 tangent plane");
  assert.ok(Math.abs(deck.area-960)<1e-5&&Math.abs(deck.metres-128)<1e-6);
  assert.ok(Math.abs(cutout.area-720)<1e-5&&Math.abs(cutout.metres-192)<1e-6);
  assert.equal(path.metres,path.track.metres);
  assert.ok(Math.abs(path.track.cumulative[2]-64)<1e-6);
  assert.equal(region.basis,"Mean sphere");
  assert.ok(far.metres>20000000);
  assert.equal(plan.geojson("test").features[0].properties.measurement,deck.basis);
  plan.put([.1,0],"",1,true);assert.equal(plan.stats.basis,"Mean sphere");
  plan.undo();assert.equal(plan.stats.basis,deck.basis);
});
