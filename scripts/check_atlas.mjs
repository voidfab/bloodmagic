// node --test scripts/check_atlas.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {address,arc,measure,locationInput,pathGeometry,tileBounds} from "../docs/web_map_studio/spherical.js";

const file=name=>readFileSync(new URL("../docs/web_map_studio/"+name,import.meta.url));
const wasm=new WebAssembly.Instance(new WebAssembly.Module(file("map_atlas_studio.wasm"))).exports;
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);

test("Sampled routes preserve end points, handle the seam, and never expose Wasm scratch",()=>{
  const a=[179,40],b=[-175,40],path=arc(wasm,a,b,64);
  const line=pathGeometry(path.points);
  assert.equal(line.type,"MultiLineString");
  const [west,east]=line.coordinates;
  assert.equal(west.at(-1)[0],180);assert.equal(east[0][0],-180);
  assert.equal(west.at(-1)[1],east[0][1]);
  close(arc(wasm,b,a).metres,path.metres);
  assert.deepEqual(path.points[0],a);assert.deepEqual(path.points[64],b);
  close(path.metres,510985.6933,.001);
  assert.equal(arc(wasm,a,a).bearing,null);
  assert.equal(arc(wasm,[0,0],[180,0]),null);
  assert.equal(arc(wasm,a,b,8193),null);
  const loop=[[0,0],[.01,0],[.01,.01],[0,.01]];
  const m=measure(wasm,loop,true);
  close(m.area,1236434.57,.01);close(m.metres,4447.803,.001);
  close(measure(wasm,[...loop,loop[0]].reverse(),true).area,m.area);
  assert.equal(measure(wasm,loop,false).area,null);
  assert.equal(measure(wasm,[[0,0],[0,92]]),null);
});

test("Atlas location entry and Mercator addressing have explicit domains",()=>{
  assert.deepEqual(locationInput("-23.3, +148.9"),[148.9,-23.3]);
  for(const bad of ["",",","-91, 70","20 NaN","20, 181","3.2, 40, 10","Paris"])assert.equal(locationInput(bad),null);
  assert.equal(address(0,86,4),null);assert.equal(address(0,0,27),null);
  for(const z of [0,4,11,19,26])for(const ll of [[0,0],[180,85],[-180,-85],[144.56,-34.2]]){
    const {x,y,id}=address(...ll,z),[w,s,e,n]=tileBounds(z,x,y);
    assert.ok(ll[0]>=w-1e-8 && ll[0]<=e+1e-8 && ll[1]>=s-1e-8 && ll[1]<=n+1e-8);
    assert.equal(id,(wasm.tile_from_lonlat(...ll,z)>>>0)+wasm.hilbert_tile_id_hi()*2**32);
  }
});

// The viewer and section tests now live in bm_coast and bm_coast_view.
// Keep the public low-level generator ABI independently usable.
test("The legacy island module still exposes local elevation and band planes",()=>{
  const mod=new WebAssembly.Module(file("atlas_island.wasm"));
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  const w=new WebAssembly.Instance(mod).exports;
  assert.equal(w.coast(10,1025,50,40),0);
  assert.equal(w.coast(1337,240,160,40),240*160);
  assert.ok(w.island_ptr()+240*160*12<=w.memory.buffer.byteLength);
});
