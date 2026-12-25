// node --test scripts/check_strata_studio.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {bridge} from "../docs/web_strata_studio/kernel.js";
import {ridge} from "../docs/web_strata_studio/ridge.js";
import {meridian} from "../docs/web_strata_studio/meridian.js";
import {assembly,anchor,deviceAt,nextDevice,selectFloor} from "../docs/web_strata_studio/station.js";
import {register,onFlow,flowBox,strands} from "../docs/web_strata_studio/flow.js";
import {globePoint,worldPlate,route,selectSite,cycle} from "../docs/web_strata_studio/relay.js";
import {indexTerrain,overview,windowPlate,localPlate} from "../docs/web_strata_studio/terrain.js";
import {rimPlate} from "../docs/web_strata_studio/crater.js";
import {dotColor,pigments,stops} from "../docs/web_strata_studio/screen.js";
import {projection,home,locate,section,tween,inks} from "../docs/web_strata_studio/plate.js";
import {random} from "../docs/web_strata_studio/geometry.js";
import {screenGrid} from "../docs/web_strata_studio/stage.js";
import {station} from "../docs/web_blueprint_studio/station.js";
import {geometry} from "../docs/web_blueprint_studio/geometry.js";
import {readCloud} from "../docs/web_map_studio/lidar.js";
import {readTiff} from "../docs/web_map_studio/geotiff.js";

const file=path=>readFileSync(new URL("../docs/"+path,import.meta.url));
const map=path=>file("web_map_studio/"+path);
const instance=bytes=>{
  const m=new WebAssembly.Module(bytes);
  assert.deepEqual(WebAssembly.Module.imports(m),[]);
  return new WebAssembly.Instance(m).exports;
};
const create=()=>bridge(instance(file("web_strata_studio/strata.wasm")));
const atlas=()=>instance(map("map_atlas_studio.wasm"));
const near=(x,y,tolerance=.00001)=>assert.ok(Math.abs(x-y)<tolerance,x+" != "+y);

test("host buffers survive repeated growth, layout and SVG calls",()=>{
  const k=create();
  const raw=k.ridge(431,385);
  assert.equal(raw.length,385**2);
  const first=k.section(.29);
  const settings={title:"BLACKPINE",credit:"MODEL & <ridge>",span:640,u:.296,v:.29};
  const bytes=k.print(settings);
  const text=new TextDecoder().decode(bytes);
  assert.match(text,/^<svg /);
  assert.match(text,/147\.5 m/);
  assert.match(text,/MODEL &amp; &lt;ridge&gt;/);
  assert.doesNotMatch(text,/NaN|Infinity|<image|<script/);
  assert.match(text,/<\/svg>\n$/);
  assert.notDeepEqual(k.print({...settings,paper:true}),bytes);
  for(let i=0;i<3;i++){
    assert.deepEqual([...k.flow([1,3,0,1],2,2,101,1)],[10,10,20,50,51,60,0,0,0,91,91,20]);
    assert.deepEqual(k.print(settings),bytes);
    assert.deepEqual(k.section(.29),first);
    assert.deepEqual(k.ridge(431,385),raw);
  }
  assert.throws(()=>k.flow([1,-1],1,2));
  assert.throws(()=>k.flow([1,2],1,2,50,52));
  assert.throws(()=>k.setGrid(2,2,[0]));
  assert.throws(()=>k.ridge(0,100000));
  assert.throws(()=>k.envelope(8,[new Float32Array(4)]));
  assert.throws(()=>k.print({...settings,title:"X".repeat(97)}));
  k.dispose();
});

test("rectangular grid sections resolve both triangle halves and bin each node once",()=>{
  const k=create();
  const w=19,h=11,rng=random(12),z=Float32Array.from({length:w*h},rng);
  k.setGrid(w,h,z);
  for(const row of [0,.012,.31,.5,1]){
    const pairs=k.section(row);
    assert.equal(pairs.length,4*w-2);
    for(let j=0;j<pairs.length-2;j+=2){
      const [x,y,x1,y1]=pairs.subarray(j,j+4);
      assert.ok(x<=x1+.000001);
      near(k.height((x+x1)*.5-.5,row-.5),.5*(y+y1));
    }
  }
  near(k.halftone(1,1)[0],z.reduce((a,b)=>a+b,0)/z.length);
  assert.throws(()=>k.halftone(20,1));
  assert.throws(()=>k.section(Infinity));
  assert.ok(Number.isNaN(k.height(-.65,.1)));
  k.setGrid(3,2,[NaN,1,2,NaN,3,4]);
  const grid=k.halftone(2,1);
  assert.ok(Number.isNaN(grid[0]));
  assert.equal(grid[1],2.5);
  k.dispose();
});

// Independent oracle. Project every triangle, then choose the barycentric
// hit of greatest camera depth. The production walk only visits ray cells.
function closest(data,w,h,m,x,y){
  const points=data.map((z,i)=>{
    const u=(i%w)/(w-1)-.5,v=Math.floor(i/w)/(h-1)-.5;
    const screen=j=>m[j]*u+m[j+1]*v+m[j+2]*z;
    return [screen(0),screen(3),screen(6),u,v,z];
  });
  let result;
  function triangle(a,b,c){
    const ax=b[0]-a[0],ay=b[1]-a[1],bx=c[0]-a[0],by=c[1]-a[1],det=ax*by-ay*bx;
    const u=((x-a[0])*by-(y-a[1])*bx)/det,v=(ax*(y-a[1])-ay*(x-a[0]))/det;
    if(!(u>=0&&v>=0&&u+v<=1))return;
    const q=a.map((s,i)=>s+u*(b[i]-s)+v*(c[i]-s));
    if(!result||result[2]<q[2])result=q;
  }
  for(let i=0;i<points.length-w;i++)if(i%w!==w-1){
    triangle(points[i],points[i+1],points[i+w]);
    triangle(points[i+w+1],points[i+w],points[i+1]);
  }
  return result?.slice(3);
}

test("exact picks agree with brute force at glancing, axial and rotated angles",()=>{
  const k=create(),w=9,h=13,rng=random(484);
  const z=Array.from({length:w*h},()=>Math.fround(.55*rng()));
  z[11]=NaN;
  k.setGrid(w,h,z);
  for(const yaw of [0,.483,-1.4,Math.PI,5.02])for(const pitch of [0,.054,.65,1.25,Math.PI/2]){
    const m=k.camera(yaw,pitch);
    for(let i=0;i<80;i++){
      const x=rng()*1.5-.75,y=rng()*1.35-.85;
      const expected=closest(z,w,h,m,x,y),hit=k.pick(yaw,pitch,x,y);
      assert.equal(!!hit,!!expected);
      if(hit)hit.forEach((a,i)=>near(a,expected[i],.00004));
    }
  }
});

test("the skyline section includes the narrow clearing below the high rises",()=>{
  const k=create(),s=meridian(k);
  assert.equal(s.n,513);
  for(let row=0;row<s.n;row++){
    const pairs=k.section(row/(s.n-1));
    for(let i=0;i<s.n;i++)assert.equal(pairs[i*4+1],s.z[row*s.n+i]);
  }
  assert.equal(k.section(197/512)[260*4+1],0);
  const dots=screenGrid(k,s);
  for(const i of [2,4125,5113,9215])near(dots.height(dots.tones[i]),dots.values[i]*1536,.001);
  const v=projection(k,home(s,"matrix"),1312,865,1);
  const point=locate(k,v,...v.screen(.15,-.37));
  near(point[0],.65);near(point[1],.13);
});

test("the Screen legend, shader stops and software dots agree for all inks and the spectrum",()=>{
  for(const ink of Object.values(inks))for(const spectral of [false,true]){
    const levels=stops(ink,spectral),table=pigments(ink,spectral);
    assert.equal(table.length,24);
    assert.equal(levels[0][0],0);
    assert.equal(levels.at(-1)[0],1);
    for(let i=0;i<6;i++){
      if(i)assert.ok(table[i*4+3]>table[i*4-1]);
      if(i===levels.length)continue;
      const [t,hex]=levels[i];
      near(table[i*4+3],t);
      const channels=hex.slice(1).match(/../g).map(h=>parseInt(h,16));
      assert.equal(dotColor(table,t),"rgb("+channels.join(",")+")");
    }
  }
});

test("Blackpine layer views preserve ground height, footprint and probe registration",()=>{
  const k=create(),s=ridge(k);
  const {z}=section(k,s,...s.mark);
  near(z*s.span,147.5046,.001);
  const v=projection(k,home(s,"plan"),950,600,2);
  const cursor=locate(k,v,...v.screen(s.mark[0]-.5,s.mark[1]-.5,z));
  near(cursor[0],s.mark[0]);near(cursor[1],s.mark[1]);
  assert.equal(locate(k,v,-500,-500),null);
  assert.ok(s.trees>1900);
});

test("all 256 placements resolve to exactly one floor-to-system strand",()=>{
  const k=create(),s=assembly(station(),geometry(instance(file("web_blueprint_studio/atlas_plans.wasm"))));
  s.flow=register(k,s);
  assert.equal(s.devices.length,256);
  assert.equal(new Set(s.devices.map(d=>d.tag)).size,256);
  assert.deepEqual(s.floors.map(f=>f.count),[13,109,71,52,8,3]);
  assert.equal(s.flow.bands.flatMap(b=>b.items).length,256);
  near(s.flow.bands.reduce((a,b)=>a+b.width,0),1);
  const probe=s.devices[s.mark];
  assert.equal(probe.tag,"CAM-202");
  near(probe.mount,3.35);
  const band=s.flow.bands.find(b=>b.items.includes(probe));
  assert.equal(band.items.length,33);
  assert.equal(s.flow.groups[band.col].count,64);
  assert.equal(nextDevice(s,nextDevice(s,probe,-1),1),probe);
  assert.equal(selectFloor(s,92,probe).floor,5);
  for(const [w,h] of [[390,650],[1300,800],[690,320]]){
    const box=flowBox(w,h),bands=strands(s,box),v=projection(k,home(s,"flow"),w,h,1);
    for(const b of bands){
      near(b.thickness/b.items.length,(box.bottom-box.top-box.gap*5)/256);
      const selected=onFlow(s,probe,v,box.x0+.001,b.y0);
      assert.ok(b.items.includes(selected));
    }
    for(const view of ["layers","plan","matrix"]){
      const cam=projection(k,home(s,view),w,h,1);
      const found=deviceAt(s,probe,cam,...anchor(probe,cam));
      assert.equal(found.tag,probe.tag);
    }
  }
});

test("St. Helens elevations match the original pixel centres and coordinate system",async()=>{
  const k=create(),dem=await readTiff(new Blob([map("data/rim-elevation.tif")]));
  const cloud=await readCloud(atlas(),new Blob([map("data/rim.las.gz")]));
  const s=rimPlate(dem,cloud);
  assert.equal(s.n,1003);
  assert.equal(s.groups.find(g=>g.role==="returns").vertices.length,111554*4);
  assert.deepEqual(s.origin,[dem.transform[0]+99.5,dem.transform[3]-99.5]);
  k.setGrid(s.n,s.n,s.z);
  let worst=0;
  for(let j=0;j<s.n;j++){
    const cut=k.section(j/s.span);
    for(let i=0;i<s.n;i++){
      const z=dem.values[(99+j)*dem.width+99+i];
      worst=Math.max(worst,Math.abs(z-(cut[4*i+1]*s.span+s.zero)));
    }
  }
  assert.ok(worst<.001,"Maximum section difference "+worst+" m");
  near(k.height(.14,-.187)*s.span+s.zero,2292.5,.05);
  assert.throws(()=>rimPlate({...dem,epsg:4326},cloud),/registration/);
  assert.throws(()=>rimPlate(dem,{...cloud,vertical:null}),/registration/);
});

test("local windows preserve pixel centres and the original measured heights",async()=>{
  const blob=new Blob([map("data/rim-elevation.tif")]);
  const sheet=await indexTerrain(blob);
  assert.equal(sheet.n,1025);
  assert.equal(sheet.dx,1);
  const source=await overview(sheet);
  assert.equal(source.width,1200);
  const spec={x:105,y:309,n:257,title:"West   rim",unit:9001};
  const s=await windowPlate(sheet,spec);
  assert.equal(s.title,"WEST RIM");
  assert.equal(s.span,256);
  near(s.origin[0],source.transform[0]+105.5);
  near(s.origin[1],source.transform[3]-309.5);
  for(let j=0;j<s.n;j++)for(let i=0;i<s.n;i++)
    near(s.zero+s.z[j*s.n+i]*s.span,source.values[(spec.y+j)*source.width+spec.x+i],.001);
  const k=create();
  k.setGrid(s.n,s.n,s.z);
  const v=projection(k,home(s,"relief"),960,600,1);
  const pos=v.screen(0,0,k.height(0,0));
  const hit=locate(k,v,...pos);
  // An intervening ridge hides the central node in this oblique view.
  const first=closest([...s.z],s.n,s.n,v.camera,(pos[0]-v.x)/v.zoom,(pos[1]-v.y)/v.zoom);
  near(hit[0],first[0]+.5);near(hit[1],first[1]+.5);
  assert.ok(hit[0]<.4);
  const plan=projection(k,home(s,"plan"),960,600,1);
  const center=locate(k,plan,...plan.screen(0,0,k.height(0,0)));
  near(center[0],.5);near(center[1],.5);
  const doc=new TextDecoder().decode(k.print({title:"WEST RIM & SUMMIT",credit:s.credit,
    span:s.span,zero:s.zero,u:.5,v:.5,paper:true}));
  assert.match(doc,/WEST RIM &amp; SUMMIT/);
  assert.match(doc,/textLength="790"/);
  assert.match(doc,/EPSG 26910/);
  assert.throws(()=>k.print({title:"Edge\uFFFF",credit:"",span:s.span,u:.5,v:.5}));
  await assert.rejects(windowPlate(sheet,{...spec,n:1026}));
  await assert.rejects(windowPlate(sheet,{...spec,y:1000}));
  const cancel=new AbortController();
  cancel.abort();
  await assert.rejects(windowPlate(sheet,spec,cancel.signal),{name:"AbortError"});
});

test("local terrain requires explicit units, rejects holes and honors both foot definitions",()=>{
  const grid={transform:[300000,.5,0,5100000,0,-.5],values:new Float32Array([-1,0,1,2]),
    epsg:32752,width:2,height:2};
  for(const [verticalUnit,factor] of [[9001,1],[9002,.3048],[9003,1200/3937]]){
    const s=localPlate({...grid,verticalUnit},9001);
    near(s.zero+s.z[0]*s.span,-factor);
    near(s.zero+s.z[3]*s.span,2*factor);
    assert.deepEqual(s.origin,[300000.25,5099999.75]);
  }
  assert.throws(()=>localPlate(grid),/units/);
  assert.throws(()=>localPlate({...grid,values:new Float32Array([NaN,0,0,0])},9001),/Missing/);
  assert.throws(()=>localPlate({...grid,epsg:4326},9001),/UTM/);
  assert.throws(()=>localPlate({...grid,verticalUnit:9999},9001),/height units/);
  assert.throws(()=>localPlate({...grid,transform:[0,1,0,0,.5,-1]},9001),/north-up/);
  assert.throws(()=>localPlate({...grid,transform:[0,1,0,0,0,-.5]},9001),/square/);
  const flat=localPlate({...grid,values:new Float32Array(4)},9001);
  assert.ok(flat.high>0);
  const k=create();k.setGrid(2,2,flat.z);
  const screen=screenGrid(k,flat);
  assert.equal(screen.height(0),0);
  assert.ok(screen.tones.every(t=>t===0));
});

test("globe places, night pixel centres, routes and unfolded map share the same coordinates",()=>{
  const k=create(),world=JSON.parse(map("data/globe/world.json"));
  const h=gunzipSync(map("data/globe/height.i16.gz"));
  const grid=new Int16Array(h.buffer,h.byteOffset,h.byteLength/2);
  const w=360,data=new Uint8ClampedArray(w*180*4);
  data[4*(w*51+122)]=255;data[4*(w*132+271)]=255;
  const s=worldPlate(atlas(),world,{w,h:180,data},grid);
  const lights=s.groups.find(g=>g.role==="cities").vertices;
  assert.equal(lights.length,8);
  near(lights[0]*360,-57.5);near(-lights[1]*360,38.5);
  near(lights[4]*360,91.5);near(-lights[5]*360,-42.5);
  const p=route(s);
  near(p.active.metres/1000,5567,.5);
  near(p.active.bearing,288,.5);
  assert.equal(p.samples.length,361);
  assert.ok(p.samples.every(Number.isFinite));
  assert.equal(p.rays.length,s.sites.length-1);
  assert.notEqual(cycle(s,p,1,0).to,p.to);
  for(const [a,b] of [["Sydney","Vancouver"],["Santiago","Cape Town"],["Tokyo","Buenos Aires"]]){
    const selected=route(s,a,b);
    const v=projection(k,home(s,"layers",selected),960,540,1);
    for(const site of [selected.from,selected.to])assert.ok(globePoint(v,site.ll).visible);
    const center=globePoint(v,selected.active.points[180]);
    near(center.x,v.x,.001);
    near(center.y,v.y,.001);
  }
  for(const u of [0,.25,.5,.75,1]){
    const pose=tween(home(s,"relief"),home(s,"plan"),u);
    const v=projection(k,pose,1200,750,1);
    const q=globePoint(v,p.to.ll);
    assert.ok(q.visible);
    if(u===1){
      near(q.x,v.x+v.zoom*p.to.ll[0]/360);
      near(q.y,v.y-v.zoom*p.to.ll[1]/360);
    }
    assert.equal(selectSite(s,p,v,q.x,q.y).from.name,"New York");
  }
});
