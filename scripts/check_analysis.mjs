// node --test scripts/check_analysis.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {analysisBridge,sampleMesh,world,section} from "../docs/web_map_studio/terrain-analysis.js";
import {partition,integrate,footprintArea,withinRing} from "../docs/web_map_studio/survey-area.js";
import {heightAt} from "../docs/web_map_studio/survey.js";
import {readTiff} from "../docs/web_map_studio/geotiff.js";
import {writeTiff} from "../docs/web_map_studio/geotiff-export.js";
import {geometry,rect} from "../docs/web_blueprint_studio/geometry.js";
import {Drawing} from "../docs/web_blueprint_studio/drawing.js";
import {station} from "../docs/web_blueprint_studio/station.js";
import {extents} from "../docs/web_blueprint_studio/facility-view.js";
import {footprint,registeredRaster} from "../docs/web_blueprint_studio/facility-field.js";
import {boundary,AnalysisModel,defaults,selectDevice,observer,secondSurface} from "../docs/web_blueprint_studio/analysis-data.js";
import {gridCSV,measurements,profileCSV,supportCSV,traceFeatures} from "../docs/web_blueprint_studio/analysis-export.js";
import {gridTransform,fieldGrid} from "../docs/web_blueprint_studio/analysis-grid.js";
import {station as pointAt} from "../docs/web_blueprint_studio/analysis-section.js";
import {terrainPick} from "../docs/web_blueprint_studio/analysis-plot.js";

const get=n=>readFile(new URL("../docs/"+n,import.meta.url));
const load=async n=>(await WebAssembly.instantiate(await get(n+".wasm"),{}));
const {instance,module}=await load("web_map_studio/atlas_analysis");
const calc=analysisBridge(instance.exports);
const kernel=geometry((await load("web_blueprint_studio/atlas_plans")).instance.exports);
const wasm=(await load("web_map_studio/map_atlas_studio")).instance.exports;
const scene=new Drawing(kernel,station()),site=scene.doc.site;
const source=await readTiff(new Blob([await get("web_blueprint_studio/samples/cascade-ground.tif")]));
const grid=footprint(extents(scene)),spec={zero:2242,epoch:2010,assume:true};
const survey={wasm,kernel,site,grid,...spec};
Object.assign(grid,registeredRaster({...survey,source}),{sample:true,zero:2242,vertical:source.vertical});
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<=e,String(a)+" differs from "+b);
function mesh(w,h,cell,f,x=0,y=0){
  const g={x,y,w,h,cell,zero:100};
  g.heights=Float64Array.from({length:w*h},(_,i)=>f(...world(g,i)));
  g.valid=g.heights.filter(Number.isFinite).length;
  return g;
}

test("the standalone kernel integrates mixed triangles, large batches, zeros and finite inputs",()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  for(const row of [[-2,2,2],[2,2,-2],[2,-2,2]]){
    assert.deepEqual(calc.earthwork(Float64Array.of(12,...row)),
      {area:12,cutArea:3,fillArea:9,cut:2,fill:10,net:8});
  }
  const input=new Float64Array(4*80001).fill(1);
  assert.equal(calc.earthwork(input).net,80001);
  assert.equal(calc.earthwork(input,-1).net,0);
  assert.equal(calc.earthwork(input,-2).cut,80001);
  assert.throws(()=>calc.earthwork(Float64Array.of(2,NaN,1,1)));
  assert.throws(()=>calc.earthwork(Float64Array.of(1,2,3)));
  assert.throws(()=>calc.gradients(mesh(260,260,1,()=>0),0));
});

test("subcell positive and negative wedges, trimmed domains and concave rings",()=>{
  const g=mesh(3,3,1,(x,y)=>x-1);
  const square=integrate(calc,partition(g,rect(0,0,2,2)),g.heights,.5);
  near(square.cut,1);near(square.fill,1);near(square.range.cut[0],.25);near(square.range.fill[1],2.25);
  const partial=integrate(calc,partition(g,rect(-2,0,2,2)),g.heights);
  near(partial.covered,.5);near(partial.inside,4);
  const small=integrate(calc,partition(g,rect(.25,.1,1.25,.6)),g.heights);
  near(small.cut,.140625);near(small.fill,.015625);
  const bent=[[0,0],[2,0],[2,1],[1,1],[1,2],[0,2],[0,0]];
  for(const ring of [bent,bent.slice().reverse()]){
    assert.equal(withinRing(ring,[1.7,1.8]),false);
    assert.equal(withinRing(ring,[1,1.8]),true);
    const r=integrate(calc,partition(g,ring),g.heights);
    near(r.area,3);near(r.cut,1);near(r.fill,.5);near(r.net,-.5);
  }
  assert.throws(()=>partition(g,[[0,0],[2,2],[0,2],[2,0]]),/crossings/);
  assert.throws(()=>partition(g,[[0,0],[1,0],[2,0]]));
  assert.throws(()=>partition(g,[[0,0],[2,0],[1,0],[1,2],[0,1]]));
});

test("unions handle overlaps, oblique crossings, cutouts and polygons on large origins",()=>{
  const g=mesh(7,7,1,()=>5,1000000,-1700000);
  const run=rings=>integrate(calc,footprintArea(g,rings.map(r=>r.map(([x,y])=>[g.x+x,g.y+y]))),g.heights);
  const box=rect(2,2,4,4);
  near(run([box,box,box.slice().reverse()]).area,4);
  near(run([box,rect(3,1,5,3)]).area,7);
  const diamond=[[3,1.5],[4.5,3],[3,4.5],[1.5,3]];
  near(run([box,diamond]).area,5);
  near(run([rect(0,0,1,6),rect(5,0,6,6),rect(0,0,6,1),rect(0,5,6,6)]).area,20);
  near(run([rect(-1,0,2,5),rect(3,3,4,4)]).fill,55);
});

test("a missing corner removes its triangle, never its valid neighbour or the complete edge",()=>{
  const g=mesh(2,2,1,(x,y)=>x&&!y?NaN:1);
  const r=integrate(calc,partition(g,boundary(g)),g.heights);
  near(r.covered,.5);near(r.fill,.5);near(sampleMesh(g,[.5,.5]),1);
  assert.equal(sampleMesh(g,[.75,.25]),null);
  assert.equal(calc.sightline(g,[0,0,2],[1,0,5]),null);
  assert.equal(calc.sightline(g,[0,0,2],[1,1,5]).gap,1);
  assert.equal(heightAt(g.heights,1,1,2,2),1);
  assert.equal(heightAt(g.heights,1,1,2,2,true),null);
  assert.equal(heightAt(g.heights,.5,.5,2,2,true),1);
  const none=integrate(calc,partition(g,rect(3,3,4,4)),g.heights);
  assert.equal(none.mean,null);assert.equal(none.min,null);assert.equal(none.max,null);
});

test("Horn derivatives rotate with project north, react to pitch, preserve flat and unknown aspect",()=>{
  const g=mesh(6,5,.25,(x,y)=>4-x);
  for(const b of [0,90,279.125]){
    const {slope,aspect}=calc.gradients(g,b);
    near(slope[8],45);near(aspect[8],(90+b)%360);
    assert.ok(Number.isNaN(slope[0])&&Number.isNaN(aspect[5]));
  }
  g.heights.fill(4);
  const flat=calc.gradients(g,24);
  near(flat.slope[7],0);assert.ok(Number.isNaN(flat.aspect[7]));
  g.heights[14]=NaN;
  assert.ok(Number.isNaN(calc.gradients(g,0).slope[7]));
  assert.throws(()=>calc.gradients({...g,cell:-.1},0));
});

test("section and ray include diagonal crests, support minima, grid-aligned rays and missing interiors",()=>{
  const g=mesh(2,2,1,(x,y)=>x===y?9:1);
  const a=[0,1,4],b=[1,0,6],r=calc.sightline(g,a,b);
  near(r.t,.5);near(r.gap,-4);
  const rows=section(g,a,b);near(pointAt(rows,r.t).z,9);
  const line=mesh(6,5,1,(x,y)=>x===3?4:0);
  const start=[0,0,1];
  const v=calc.viewshed(line,start,1);
  for(let i=0;i<v.length;i++){
    const [x,y]=world(line,i);
    near(v[i],x>3?-3:1);
    const z=sampleMesh(line,[x,y]);
    near(calc.sightline(line,start,[x,y,z+1]).gap,v[i]);
  }
  line.heights[0]=NaN;
  assert.ok(calc.viewshed(line,start,1).every(Number.isNaN));
  const hole=mesh(2,2,1,(x,y)=>x&&y?NaN:0);
  assert.equal(calc.sightline(hole,[0,.5,2],[1,0,2]),null);
  assert.ok(section(hole,[0,.5],[1,0]).some(p=>p.z===null));
});


test("grid rotation, fractional origins and the same diagonal in the rendered model",()=>{
  const g=mesh(10,7,1.25,(x,y)=>2+.1*x-.03*y,13,-9);
  const p=[16.75,-6.71];const z=sampleMesh(g,p);
  near(z,2+p[0]*.1-p[1]*.03);
  for(const az of [0,.5,2.3,5]){
    const matrix=kernel.project3d(Float64Array.of(1,0,0,0,1,0,0,0,1),az,.72);
    const f={v:{world:(x,y)=>[x,y]},matrix};
    const screen=kernel.project3d(Float64Array.of(...p,z),az,.72);
    const q=terrainPick(g,f,screen[0],screen[1],true);
    near(q[0],p[0]);near(q[1],p[1]);
  }
});

test("uncovered profiles and georeferenced volumes stop at exact boundary intersections",()=>{
  const m=new AnalysisModel(grid,scene,calc);
  const s=defaults(grid,scene,"cut"),d=m.prepare(s);
  near(d.stats.covered,1);near(d.stats.requested,3398);
  assert.ok(!d.rows[0].inside&&!d.rows.at(-1).inside);
  const a=d.rows.find(p=>p.inside);near(a.xy[0],-6);
  const old=d.stats.net;
  s.z-=d.stats.mean;
  const balanced=m.prepare(s);
  near(balanced.stats.net,0);assert.ok(Math.abs(old)>100);
  near(balanced.stats.range.net[1],339.8);
  const pick=defaults(grid,scene,"clearance"),deck=m.prepare(pick);
  near(deck.stats.requested,1880);
  assert.equal(deck.devices.length,256);assert.ok(deck.devices.every(d=>d.gap!==null));
  const controls={s:pick,data:deck,g:grid,scene,model:m,name:"local.tif"};
  assert.equal(supportCSV(controls).trim().split("\n").length,257);
  const report=measurements(controls);near(report.scope.measured_m2,1880);
  assert.equal(report.results.measured_mounts,256);
  const geo=traceFeatures(controls),polys=geo.features.filter(f=>f.geometry.type==="Polygon");
  assert.equal(polys.length,9);
  for(const f of polys){
    const [ring]=f.geometry.coordinates;
    assert.deepEqual(ring[0],ring.at(-1));
    assert.ok(ring.every(p=>p.length===2&&Math.abs(p[0]+122.189)<.01&&Math.abs(p[1]-46.194)<.01));
  }
});

test("camera mask tests actual optical axis, vertical field of view, support and device identity",()=>{
  const m=new AnalysisModel(grid,scene,calc);
  const d=scene.parts[1].devices.find(d=>d.item.tag==="CAM-202");
  const s=defaults(grid,scene,"viewshed",d);
  const o=observer(grid,s);
  assert.notDeepEqual(o,d.anchor);assert.equal(s.cone,true);
  const first=m.prepare(s);
  const {visible,blocked,excluded,unknown}=first.stats;
  assert.ok(visible>0&&blocked>0&&excluded>0);
  assert.equal(unknown+visible+blocked+excluded,grid.w*grid.h);
  assert.ok(first.inFrame);
  s.b=[4,4];m.line(s,first);
  assert.equal(first.inFrame,false);
  s.cone=false;
  const all=m.prepare(s);
  assert.equal(all.stats.excluded,0);
  assert.ok(all.stats.visible>=visible);
  selectDevice(grid,s,null);
  assert.equal(s.device,null);assert.equal(s.cone,false);
  const meta=measurements({data:first,s:defaults(grid,scene,"viewshed",d),g:grid,scene,model:m});
  assert.equal(meta.inputs.camera_frame.hfov_deg,d.item.fov);
  assert.throws(()=>observer(grid,{a:[-900,0],eye:2}),/measured/);
});

test("minimum B height clears every ridge, excludes missing terrain and is independent of the trial target",()=>{
  const g=mesh(6,2,1,x=>x===1?3:x===4?6:0);
  const model=new AnalysisModel(g,scene,calc);
  const s={...defaults(g,scene,"viewshed"),a:[0,.3],b:[5,.3],eye:2,target:.15};
  const first=model.prepare(s);
  // The nearest ridge sets the target height even though the farther
  // ridge causes more obstruction on the original ray.
  near(first.ray.t,.8);near(first.minimumTarget,7);
  near(model.prepare({...s,target:7}).ray.gap,0);
  assert.ok(model.prepare({...s,target:6.99}).ray.gap<0);
  near(model.prepare({...s,target:21}).minimumTarget,7);
  g.heights[2]=NaN;
  assert.equal(model.prepare(s).minimumTarget,null);
  const campus=new AnalysisModel(grid,scene,calc),view=defaults(grid,scene,"viewshed");
  const current=campus.prepare(view),base=campus.prepare({...view,target:current.minimumTarget});
  assert.ok(current.ray.gap<0);
  near(base.ray.gap,0);
});

test("two registered surveys compare common elevation only, with explicit vertical references",async()=>{
  const load=async(src,extra={})=>{
    const file=new File([writeTiff(src)],"second.tif");
    return secondSurface(file,grid,{scene,wasm,epoch:2010,assume:true,...extra});
  };
  const second=await load({...source,values:source.values.map(v=>v+2)});
  const model=new AnalysisModel(grid,scene,calc);
  model.second=second;
  const state=defaults(grid,scene,"change");
  state.compare="file";
  const d=model.prepare(state);
  near(d.stats.mean,2,1e-6);near(d.stats.fill,40960,.002);near(d.stats.covered,1);
  const exported={s:state,data:d,g:grid,scene,model,name:"base.tif"};
  assert.equal(measurements(exported).inputs.file,"second.tif");
  assert.ok(!JSON.stringify(measurements(exported)).includes("heights"));
  assert.equal(profileCSV(exported).trim().split("\r\n").length,d.rows.length+1);
  assert.equal(gridCSV(exported).trim().split("\r\n").length,grid.heights.length+1);
  await assert.rejects(load({...source,vertical:null}),/height datum/);
  await assert.rejects(load(source,{assume:false}),/NAD83/);
  await assert.rejects(load(source,{epoch:null}),/epoch/);
  await assert.rejects(load({...source,transform:[0,1,0,0,0,-1]}),/overlap/);
  await assert.rejects(secondSurface(writeTiff(source),{...grid,vertical:5773},
    {scene,wasm,epoch:2010,assume:true,confirm:true}),/different height datums/);
  const cancel=new AbortController();cancel.abort();
  await assert.rejects(load(source,{signal:cancel.signal}),e=>e.name==="AbortError");
});

test("sensitivity is a controlled shift and zero coverage never reports measured zero",()=>{
  const m=new AnalysisModel(grid,scene,calc);
  m.regions.push({name:"Remote",rings:[rect(200,300,240,360)]});
  const s={...defaults(grid,scene,"cut"),region:m.regions.length-1};
  const data=m.prepare(s);
  const result=measurements({model:m,s,g:grid,data,scene});
  assert.equal(result.scope.coverage,0);assert.equal(result.results.cut_m3,null);
  assert.equal(result.results.net_fill_m3,null);
  const g=mesh(3,3,1,()=>0);
  const r=integrate(calc,partition(g,boundary(g)),g.heights,.25);
  near(r.net,0);near(r.range.net[0],-1);near(r.range.net[1],1);
  near(r.range.above,0);near(r.range.below,0);
});

test("node exports express grid rotation, missing rays and the actual WGS 84 positions",async()=>{
  const w=13,h=8,llh=new Float64Array(w*h*3);
  for(let i=0;i<w*h;i++){
    const x=i%w+.5,y=h-.5-Math.floor(i/w);
    llh.set([600000+1.2*x+.37*y,4800000+.37*x-1.2*y,0],i*3);
  }
  const map={projected:(x,y)=>[x,y]};
  const {transform,residual}=gridTransform({w,h},llh,map);
  const expected=[600000,1.2,.37,4800000,.37,-1.2];
  transform.forEach((n,i)=>near(n,expected[i]));
  assert.ok(residual<1e-8);
  llh[0]+=.12;
  assert.throws(()=>gridTransform({w,h},llh,map),/0.02 pixels/);
  assert.throws(()=>gridTransform({w,h},llh,{projected:()=>null}),/CSV/);
  const g=mesh(9,4,1,x=>x===4?NaN:0);
  const model=new AnalysisModel(g,scene,calc);
  const s=defaults(g,scene,"viewshed"),data=model.prepare(s);
  const lines=gridCSV({g,scene,data,s}).trim().split("\r\n");
  assert.match(lines[0],/longitude_deg,latitude_deg/);
  assert.equal(lines.filter(row=>row.endsWith(",unknown")).length,data.stats.unknown);
  assert.equal(data.stats.unknown,5*g.h);
  assert.equal(lines.filter(row=>row.endsWith(",visible")).length,4*g.h);
  const state=defaults(grid,scene,"slope");
  const field=fieldGrid({g:grid,scene,s:state,data:new AnalysisModel(grid,scene,calc).prepare(state)},wasm);
  await assert.rejects(readTiff(field),/analysis grid/);
  await assert.rejects(secondSurface(field,grid,{scene,wasm,epoch:2010,assume:true,confirm:true}),/analysis grid/);
});
