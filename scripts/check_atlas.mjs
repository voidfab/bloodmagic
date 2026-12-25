// node --test scripts/check_atlas.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {address,arc,measure,pick,height,locationInput,pathGeometry,tileBounds} from "../docs/web_map_studio/spherical.js";
import {unit,view,project,wrap,rad} from "../docs/web_map_studio/globe-surface.js";

const file=name=>readFileSync(new URL("../docs/web_map_studio/"+name,import.meta.url));
const wasm=new WebAssembly.Instance(new WebAssembly.Module(file("map_atlas_studio.wasm"))).exports;
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);

test("North, south, date line and roll agree with Blood hit testing",()=>{
  for(const [x,y,roll] of [[40,90,0],[179,23,45],[0,-90,-120],[-170,-10,90]]){
    const basis=view(x,y,roll);
    for(let lat=-89;lat<90;lat+=9)for(let lon=-179;lon<180;lon+=19){
      const [px,py,depth]=project(basis,unit(lon,lat));
      close(px*px+py*py+depth*depth,1);
      if(depth<.01)continue;
      const [a,b]=pick(wasm,x,y,px*Math.cos(roll*rad)+py*Math.sin(roll*rad),
        px*Math.sin(roll*rad)-py*Math.cos(roll*rad));
      close(wrap(lon-a),0);close(lat,b);
    }
  }
  assert.equal(pick(wasm,0,0,.8,.8),null);
});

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

test("Bundled 10 minute global heights use cell centres and join at the date line",()=>{
  const buf=gunzipSync(file("data/globe/height.i16.gz"));
  const grid=new Int16Array(buf.buffer,buf.byteOffset,buf.byteLength/2);
  assert.equal(grid.length,2160*1080);
  assert.ok(height(grid,-140,1)<-3000);
  assert.ok(height(grid,86.9,27.98)>5000);
  for(const y of [-90,-70,0,10,90])close(height(grid,180,y),height(grid,-180,y));
  const world=JSON.parse(file("data/globe/world.json"));
  assert.ok(world.places.length>1200 && world.borders.length>300);
  for(const [,,lon,lat] of world.places)assert.ok(Math.abs(lon)<=180&&Math.abs(lat)<=90);
});

import {stellarCatalog,lanes,system,planetOrbit,voronoi} from "../docs/web_map_studio/stellar.js";

const starModule=new WebAssembly.Module(file("atlas_galaxy.wasm"));
const galaxy=new WebAssembly.Instance(starModule).exports;

test("Blood star catalogs reproduce 120,000 positions, named hubs, sectors and systems",()=>{
  assert.deepEqual(WebAssembly.Module.imports(starModule),[]);
  assert.equal(galaxy.stars(0,120001),0);
  assert.equal(galaxy.star_system(1,120000),0);
  const cat=stellarCatalog(galaxy,1337),one=system(galaxy,cat,cat.hubs[20].index);
  assert.equal(cat.count,120000);
  assert.ok(cat.stars.every(Number.isFinite));
  assert.equal(new Set(cat.hubs.map(h=>h.index)).size,cat.hubs.length);
  assert.equal(one.planets.length,8);assert.equal(one.spectral,"G");
  close(one.distance,Math.hypot(...one.xyz),1e-5);
  assert.equal(voronoi(cat.cells).length,10);
  for(const [i,cell] of voronoi(cat.cells).entries())for(const [x,y] of cell){
    const d=([a,b])=>Math.hypot(x-a,y-b);
    for(const c of cat.cells)assert.ok(d(cat.cells[i])<=d(c)+1e-6);
  }
  for(const p of one.planets){
    close(Math.hypot(...planetOrbit(p,0)),p.au*(1-p.eccentricity));
    close(Math.hypot(...planetOrbit(p,Math.PI)),p.au*(1+p.eccentricity));
    close(planetOrbit(p,.28)[0],planetOrbit(p,.28+8*Math.PI)[0]);
    assert.ok(p.period>0&&p.temperature>0&&p.type);
  }
  const other=stellarCatalog(galaxy,4099);
  assert.notEqual(other.stars[0],cat.stars[0]);
  assert.deepEqual(stellarCatalog(galaxy,1337).stars,cat.stars);
  assert.deepEqual(system(galaxy,cat,cat.hubs[20].index),one);
});

test("Range-limited 3D A* respects gaps and matches an independent all-pairs solution",()=>{
  const {hubs}=stellarCatalog(galaxy,494);
  for(const limit of [8,15,21,33]){
    const matrix=hubs.map(a=>hubs.map(b=>{
      const length=Math.hypot(...a.xyz.map((v,i)=>v-b.xyz[i]));
      return length<=limit?Math.ceil(length*1000):Infinity;
    }));
    for(let k=0;k<hubs.length;k++)for(let i=0;i<hubs.length;i++)for(let j=0;j<hubs.length;j++)
      matrix[i][j]=Math.min(matrix[i][j],matrix[i][k]+matrix[k][j]);
    for(const a of [0,8,19,29])for(const b of [0,2,20,24,29]){
      const path=lanes(galaxy,hubs,a,b,limit),cost=matrix[a][b];
      if(cost===Infinity){assert.equal(path.length,null);assert.deepEqual(path.hops,[]);continue;}
      assert.equal(path.hops[0],a);assert.equal(path.hops.at(-1),b);
      for(const leg of path.legs)assert.ok(leg.distance<=limit);
      close(path.length,path.legs.at(-1).total,2e-5);
      assert.ok(Math.abs(path.legs.reduce((t,leg)=>t+Math.ceil(leg.distance*1000),0)-cost)<=1);
    }
  }
});

import {sampleAt,gridData,raster,asciiGrid,transect as islandLine} from "../docs/web_map_studio/island-grid.js";
import {terrainView} from "../docs/web_map_studio/terrain-mesh.js";

test("Island raster, spectral bands, cross-section and ASCII elevations share one grid",()=>{
  const mod=new WebAssembly.Module(file("atlas_island.wasm"));
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  const w=new WebAssembly.Instance(mod).exports;
  assert.equal(w.coast(10,1025,50,40),0);
  const coast=gridData(w,1337,240,160,40);
  assert.ok(coast.min<-1000&&coast.max>1000);
  const line=islandLine(coast,[[30.5,20.5],[230.5,20.5]]);
  assert.equal(line.length,8000);
  assert.equal(line.rows.at(-1).n,5580);
  const p=sampleAt(coast,130.5,20.5);assert.equal(p.z,line.rows[100].z);
  assert.equal(sampleAt(coast,240,0),null);
  const data=asciiGrid(coast).split("\n");
  assert.equal(data[0],"ncols 240");assert.equal(data[1],"nrows 160");
  close(+data[26].split(" ")[130],p.z,.001);
  const settings={mode:0,band:0,azimuth:315,elevation:40,sea:0};
  const normal=raster(coast,settings);
  assert.ok(normal.land>raster(coast,{...settings,sea:900}).land);
  for(const [mode,count] of [2,4,6].entries())for(let band=0;band<count;band++){
    const image=raster(coast,{...settings,mode,band}).data;
    assert.equal(image.byteLength,240*160*4);
    assert.equal(image[3],255);
    assert.ok(new Set(image).size>12);
  }
});

test("Terrain picking projects a visible surface back into the same cell across camera angles",()=>{
  const g={w:180,h:140,cell:40,min:-42,max:105,z:new Float32Array(180*140).fill(105)};
  for(const tilted of [true,false])for(const yaw of [0,32,111,-130])for(const pitch of [15,57,90]){
    const v=terrainView(g,940,620,{tilted,yaw,pitch,gain:2,pan:[-19,87],scale:1.7,water:null});
    for(const [x,y] of [[72.5,14.5],[88.5,79.5],[111.5,87.5]]){
      const p=v.hit(...v.screen(x,y,105));
      close(x,p[0]);close(y,p[1]);
    }
    assert.equal(v.hit(9000,10000),null);
  }
});
