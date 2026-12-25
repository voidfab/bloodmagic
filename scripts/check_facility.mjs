// Run with node --test scripts/check_facility.mjs after building atlas_plans.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {geometry,project,sheet,level} from "../docs/web_blueprint_studio/geometry.js";
import {station,campusTie} from "../docs/web_blueprint_studio/station.js";
import {Drawing} from "../docs/web_blueprint_studio/drawing.js";
import {pack,unpack} from "../docs/web_blueprint_studio/project.js";
import {catalogue,lensFrame,fixture,checkFixture,tags} from "../docs/web_blueprint_studio/fixtures.js";
import {symbol} from "../docs/web_blueprint_studio/symbols.js";
import {envelope,surroundings} from "../docs/web_blueprint_studio/hardware.js";
import {readRoutes,routeFeatures,validateRoutes} from "../docs/web_blueprint_studio/routes.js";
import {viewpoint,remember,atDevice} from "../docs/web_blueprint_studio/eye-view.js";
import {registeredRaster,registeredCloud,footprint,heightOn,rasterPixel,sourceFrame} from "../docs/web_blueprint_studio/facility-field.js";
import {moves,interpolate} from "../docs/web_blueprint_studio/walk.js";
import {mountedEye,aim} from "../docs/web_blueprint_studio/lens.js";
import {depthBuffer} from "../docs/web_blueprint_studio/occlusion.js";
import {aerialGrid} from "../docs/web_blueprint_studio/facility-survey.js";
import {readTiff} from "../docs/web_map_studio/geotiff.js";
import {contours} from "../docs/web_blueprint_studio/site-plot.js";
import {sheets} from "../docs/web_blueprint_studio/sheets.js";
import {directory,scheduleCSV,deviceFeatures} from "../docs/web_blueprint_studio/schedule.js";
import {objModel,dxfModel,planSVG,visible} from "../docs/web_blueprint_studio/linework.js";

const url=name=>new URL("../docs/web_blueprint_studio/"+name,import.meta.url);
const {module,instance}=await WebAssembly.instantiate(await readFile(url("atlas_plans.wasm")),{});
const kernel=geometry(instance.exports);
const build=()=>new Drawing(kernel,station());
const approx=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,`${a} differs from ${b} by over ${tol}`);
const near=(a,b,tol)=>{assert.equal(a.length,b.length);a.forEach((v,i)=>approx(v,b[i],tol));};

test("the station fits the standard project limits and uses every fixture type",()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  const s=build(),all=directory(s);
  assert.equal(s.doc.levels.length,6);
  assert.ok(s.parts.reduce((n,g)=>n+g.edges,0)>35000);
  assert(all.length>240);
  assert.equal(tags(s.doc).size,all.length);
  assert.deepEqual(new Set(all.map(r=>r.d.item.kind)),new Set(catalogue.keys()));
  for(const {d,i,level:l} of all){
    const g=s.parts[i],{item}=d;
    checkFixture(item);
    near(d.anchor,[...item.point,l.z+item.mount]);
    assert(d.xyz.length>0&&d.xyz.every(Number.isFinite)&&d.plan.length>0);
    assert.deepEqual(g.xyz.subarray(6*d.first,6*(d.first+d.count)),d.xyz);
    assert(g.owners.subarray(d.first,d.first+d.count).every(id=>id===l.strokes.length+l.fixtures.indexOf(item)));
  }
  for(const l of s.doc.levels){
    for(const p of l.strokes)for(const k of ["start","end"])if(p[k]!=null)
      assert(p[k]>=0&&p[k]<=1,`${l.name} ${p.layer} ${k} ${p[k]}`);
  }
  const copy=unpack(pack(s.doc));
  assert.deepEqual(copy.context,s.doc.context);
  assert.deepEqual(copy.site,s.doc.site);
  assert.deepEqual(copy.levels.map(l=>l.fixtures),s.doc.levels.map(l=>l.fixtures));
  const restored=new Drawing(kernel,copy);
  for(const [i,p] of s.parts.entries())near(restored.parts[i].xyz,p.xyz);
});

test("station door openings clear fixed steel, partitions and glazing",()=>{
  const s=build();
  const rigid=new Set(["Columns","Partitions","Glazing","Mullions","Bracing"]);
  for(const {d,i,level:l} of directory(s)){
    if(d.type.group!=="opening")continue;
    const [x,y,z]=d.anchor,dx=Math.cos(d.heading),dy=Math.sin(d.heading);
    const u=x*dx+y*dy,v=y*dx-x*dy,r=d.item.width/2-.09;
    const {mask}=kernel.clip(s.parts[i].xyz,[
      [dx,dy,0,u+r],[-dx,-dy,0,-u+r],[-dy,dx,0,v+.19],[dy,-dx,0,-v+.19],
      [0,0,1,z+d.item.rise-.05],[0,0,-1,-z-.05]]);
    for(let j=0;j<s.parts[i].structure;j++)if(mask[j]){
      const path=l.strokes[s.parts[i].owners[j]];
      assert(!rigid.has(path.layer),`${d.item.tag} / ${d.item.zone} crosses ${path.layer} ${path.points}`);
    }
  }
});

test("detailed models have finite wire and plan geometry throughout door travel",()=>{
  const s=build();
  for(const type of catalogue.values()){
    const item=fixture(type.kind,"TEST",[0,0]);
    for(const opening of type.width?[0,25,50,75,100]:[null]){
      if(type.width)item.opening=opening;
      const {edges,plan}=symbol(item);
      assert.equal(edges.length%6,0);
      assert(edges.every(Number.isFinite)&&plan.flat(2).every(Number.isFinite));
      assert(envelope(edges).size>0);
      const mounted=kernel.mount(s.floor,item);
      assert.equal(mounted.xyz.length,edges.length);
    }
  }
  const d=s.current.devices.find(d=>d.item.tag==="DD-201");
  const box=envelope(d.xyz);
  const p=surroundings(s,d,box.mid,3);
  assert(p.length>0);
  p.forEach((x,i)=>assert(Math.abs(x-box.mid[i%3])<=3.00001));
});

test("fixture mounts respect calibration, origin, heading and independent metre heights",()=>{
  const floor=level("Test",11.5,4);
  floor.reg={origin:[.3,100],axis:[0,1],scale:.01};
  const camera=fixture("camera","CAM-01",sheet(floor.reg,[12.3,0]),90,"North");
  const d=kernel.mount(floor,camera);
  approx(d.heading,0);near(d.anchor,[12.3,0,11.5+camera.mount]);
  const {edges}=symbol(camera);
  near(d.xyz,edges.map((x,i)=>d.anchor[i%3]+x));
  const newMount=kernel.mount({...floor,reg:{...floor.reg,scale:1}},camera);
  near(envelope(newMount.xyz).span,envelope(d.xyz).span);
});

test("editing, copying, undo and recovery retain unique device tags",()=>{
  const s=build(),original=s.floor.fixtures[0];
  assert.throws(()=>s.changeFixture(1,{...original,tag:original.tag.toLowerCase()}),/in use/);
  assert.equal(s.past.length,0);
  s.changeFixture(0,{...original,opening:19.7});
  assert.equal(s.current.devices[0].item.opening,19.7);
  assert(s.travel());assert.deepEqual(s.current.devices[0].item,original);
  assert(s.travel(true));
  const n=directory(s).length,a=s.floor.fixtures.length;
  s.insert(null,"duplicate");
  assert.equal(tags(s.doc).size,n+a);
  assert.equal(s.floor.fixtures[0].opening,19.7);
  s.changeFixture(0,null);assert.equal(tags(s.doc).size,n+a-1);
  assert(s.travel());assert.equal(tags(s.doc).size,n+a);
  assert.equal(directory(new Drawing(kernel,unpack(pack(s.doc)))).length,n+a);
});

test("WGS 84 device and service exports round-trip without inventing heights",()=>{
  const s=build();
  const features=deviceFeatures(s).features,rows=directory(s);
  assert.equal(features.length,rows.length);
  const points=Float64Array.from(features.flatMap(f=>f.geometry.coordinates));
  const localPoints=s.kernel.locate(points,s.doc.site,true);
  near(localPoints,rows.flatMap(row=>row.d.anchor),2e-6);
  assert(features.every(f=>f.properties.example_placement));
  const routes=routeFeatures(s);
  assert.equal(routes.features.length,5);
  assert.equal(routes.features[0].geometry.type,"Polygon");
  const round=readRoutes(JSON.stringify(routes),s);
  for(const [i,r] of round.entries()){
    const source=s.doc.context[i];
    assert.equal(r.kind,source.kind);assert.equal(r.depth,source.depth);
    near(r.points.flat(),source.points.flat(),.0001);
  }
  s.commit({...s.doc,site:{...campusTie,height:null}});
  assert(deviceFeatures(s).features.every(f=>f.geometry.coordinates.length===2));
  s.update({calibrated:false});
  assert.throws(()=>deviceFeatures(s),/calibrate/);
});

test("GeoJSON rejects oversized, distant, unknown and malformed routes",()=>{
  const s=build();
  for(const x of [null,{type:"Point"},{type:"Polygon",coordinates:[[[0,1],[0,0],[1,0]]]},
    {type:"LineString",coordinates:[[180,0],[180,90]]},
    {type:"LineString",coordinates:[[0,0],[1,0]]},
    {type:"LineString",coordinates:Array(16001).fill([1,2])}
  ])assert.throws(()=>readRoutes(JSON.stringify(x),s));
  const route=s.doc.context[0];
  for(const r of [{...route,kind:"constructor"},{...route,depth:-1},{...route,points:[[1,1],[0,1]]},
    {...route,points:[...route.points,[2,0]]}])assert.throws(()=>validateRoutes([r]));
  assert.throws(()=>validateRoutes(Array(129).fill(route)));
});

test("clip retains segment identity through a six-plane window across scratch-buffer boundaries",()=>{
  const count=32770,input=new Float64Array(count*6);
  const planes=[];
  for(const v of [[1,0,0],[0,1,0],[0,0,1]]){
    planes.push([...v,1],[...v.map(a=>-a),1]);
  }
  for(let i=0;i<count;i++){
    const y=i%2?1.001:0;
    input.set([-3,y,-2,3,y,2],i*6);
  }
  const {xyz,mask}=kernel.clip(input,planes);
  for(let i=0;i<count;i++){
    assert.equal(mask[i],1-i%2);
    if(!(i%2))near(xyz.subarray(6*i,6*i+6),[-1,0,-2/3,1,0,2/3]);
  }
  near(input.subarray(0,6),[-3,0,-2,3,0,2]);
  assert.throws(()=>kernel.clip(Float64Array.of(4),planes));
});

test("validation prevents duplicate tags and corrupt mounts from replacing a project",()=>{
  const s=build(),a=s.floor.fixtures[0];
  for(const change of [{tag:""},{tag:"=cmd"},{zone:"a\nb"},{width:Infinity},{width:.34},{mount:-1},{kind:"constructor"},{point:[NaN,1]},{opening:101}]){
    assert.throws(()=>checkFixture({...a,...change}));
  }
  const p=project("Small");
  p.levels[0].fixtures=[a,{...a,tag:a.tag.toLowerCase()}];
  assert.throws(()=>unpack(pack(p)),/in use/);
  p.levels[0].fixtures=[{...a,tag:"TAG",zone:' =2,"q"'}];
  const csv=scheduleCSV(new Drawing(kernel,p));
  assert(csv.includes("' =2,"+ '""q""'));
});

test("A1 plans carry dimensions, correct identifiers, all tags and a true-size scale bar",()=>{
  const s=build(),pages=sheets(s,{axis:"x",station:12.4,width:7});
  assert.equal(new Set(pages.map(p=>p.id)).size,pages.length);
  const plan=pages.find(p=>p.id==="A-101");
  assert.equal(plan.index,s.doc.active);
  const svg=plan.svg(true);
  assert.match(svg,/width="841mm" height="594mm"/);
  assert.match(svg,/1 : 100/);
  assert.match(svg,/60,000/);
  assert.match(svg,/109 of 109 tags shown/);
  assert.match(svg,/100 mm at full size/);
  assert.match(pages.find(p=>p.kind==="section").svg(),/X = 12.4 m/);
  const tags=pages.filter(p=>p.kind==="schedule").flatMap(p=>p.rows.map(row=>row.d.item.tag)).sort();
  assert.deepEqual(tags,directory(s).map(row=>row.d.item.tag).sort());
  assert.equal(pages.filter(p=>p.kind==="details").flatMap(p=>p.rows).length,catalogue.size);
  assert(pages.every(p=>!p.svg().includes("NaN")));
});

test("plot labels cannot inject tags, scripts or external resources",()=>{
  const d=project("</title><script>console.log(1)</script>");
  d.levels[0].name="</text><image href='example'/>";
  d.levels[0].fixtures=[fixture("contact","TEST",[1,2],0,"<img src=x>")];
  for(const p of sheets(new Drawing(kernel,d))){
    const svg=p.svg();
    assert.doesNotMatch(svg,/<(?:image|img|script)\b/i);
    assert.match(svg,/&lt;/);
  }
});

test("perspective keeps correct near-plane intersections, depth and saved camera orientation",()=>{
  const s=build(),eye=viewpoint(s,1);
  const next=remember(eye,s.floor,"Test");
  near(next.point,s.floor.views[1].point);approx(next.turn,s.floor.views[1].turn);
  for(const {d} of directory(s).filter(r=>r.i===s.doc.active)){
    const cam=atDevice(s,d),p=[d.anchor[0],d.anchor[1],d.anchor[2]+(d.item.rise??0)*.5];
    const {mask,xyz}=kernel.perspective(Float64Array.from([...p,...p]),[cam.x,cam.y,cam.height+s.floor.z],cam.yaw,cam.pitch,1,.75);
    assert.equal(mask[0],1);near(xyz.slice(0,2),[0,0]);assert(xyz[2]>0);
  }
  const edge=Float64Array.of(0,-2,0,0,2,0,-4,1,0,4,1,0,0,-1,-1,1,-1,1);
  const {mask,xyz}=kernel.perspective(edge,[0,0,0],0,0,1,1,.1,50);
  near(mask,[1,1,0]);near(xyz.slice(0,12),[0,0,.1,0,0,2,-1,0,1,1,0,1]);
  assert.throws(()=>kernel.perspective(edge,[0,0,0],0,0,1,1,0,50));
  assert.equal(instance.exports.plans_perspective(16385,0,0,0,0,0,1,1,.01,100),0);
  const doc=unpack(pack(s.doc));assert.deepEqual(doc.levels[1].views,s.floor.views);
});

test("matching rings hide the far side in perspective while open linework remains transparent",()=>{
  const doc=project(),floor=doc.levels[0];
  const points=[[-2,1],[2,1],[2,2],[-2,2],[-2,1]];
  floor.strokes=[
    {role:"brace",points,start:0,end:0},
    {role:"brace",points,start:1,end:1,overhead:true}
  ];
  const s=new Drawing(kernel,doc);
  const depth=()=>depthBuffer(s,[0],[0,0,1.5],{yaw:0,pitch:0},1,1,200,200);
  let d=depth();
  assert(d.visible(100,100,1/.5));assert(!d.visible(100,100,1/3));
  s.changeStroke(1,null);d=depth();
  assert(d.visible(100,100,1/3));
});

test("the surveyed control is on the correct DEM pixel and the independent NAIP grid",async()=>{
  const bytes=await readFile(url("../web_map_studio/map_atlas_studio.wasm"));
  const wasm=(await WebAssembly.instantiate(bytes,{})).instance.exports;
  const source=await readTiff(new Blob([await readFile(url("samples/cascade-ground.tif"))]));
  const site=campusTie,ll=[site.lon,site.lat],epoch=2010,assume=true,zero=2242;
  assert.equal(source.epsg,26910);
  assert.deepEqual([source.width,source.height],[181,153]);
  assert.throws(()=>sourceFrame(wasm,26910,epoch,false));
  assert.throws(()=>sourceFrame(wasm,6339,undefined,false));
  const control=sourceFrame(wasm,source.epsg,epoch,assume).projected(...ll);
  near(control,[562568.5,5115931.5],.002);
  near(rasterPixel(source)(...control),[90.5,76.5],.002);
  const grid={x:30,y:16,w:3,h:3,cell:1};
  const opts={wasm,site,kernel,source,zero,epoch,assume,grid};
  const result=registeredRaster(opts);
  assert.equal(result.valid,9);
  approx(heightOn({...grid,...result},30,16),2239.162841796875-zero,.003);
  assert.equal(heightOn({...grid,...result},29.5,16),null);
  // PROJ EPSG 4326 -> 32610. The two project grids differ by over a metre.
  const aerial=sourceFrame(wasm,aerialGrid,epoch,assume).projected(...ll);
  near(aerial,[562567.1720824293,5115931.933851589],.002);
  assert(Math.hypot(...control.map((x,i)=>x-aerial[i]))>1);
  const cloud={epsg:6339,points:Float64Array.of(control[0]+1,control[1]+1,2242.32,0),count:1};
  const returns=await registeredCloud({...opts,cloud});
  near(returns.xyz,[31,17,.32],.003);
  await assert.rejects(registeredCloud({...opts,cloud,signal:AbortSignal.abort()}));
  assert.throws(()=>registeredRaster({...opts,source:{...source,verticalUnit:123}}),/metre/);
  assert.throws(()=>rasterPixel({transform:[0,0,0,0,0,0]}));
  assert.throws(()=>footprint({b:[0,0,4000,1]}));
});

test("3D CAD exports separate hardware by level and tag without losing model-space lines",()=>{
  const s=build(),rows=visible(s),obj=objModel(rows),dxf=dxfModel(rows);
  const count=rows.reduce((n,{g})=>n+g.edges,0);
  assert.match(dxf,/\$INSUNITS\n70\n6\n/);
  assert.equal(dxf.match(/^LINE$/gm).length,count);
  assert.equal(obj.match(/^l /gm).length,count);
  const names=[...obj.matchAll(/^g (.+)$/gm)].map(m=>m[1]);
  const layers=[...dxf.matchAll(/AcDbLayerTableRecord\n2\n(.+)\n/g)].map(m=>m[1]);
  assert.deepEqual(layers,["0",...names]);
  assert.equal(names.length,rows.length+directory(s).length);
  const cam=directory(s).find(({d})=>d.item.tag==="CAM-201").d;
  assert.equal(dxf.match(/^L02_FIX_CAM-201$/gm).length,cam.count+1);
  assert.match(planSVG(s),/data-tag="CAM-201"/);
  assert.ok(!objModel(visible(s,true)).includes("g L01_"));
  const rename=(tag,i)=>s.changeFixture(i,{...s.floor.fixtures[i],tag});
  rename("Slot 1",0);rename("Slot/1",1);rename("SLOT_1",2);
  const isolated=objModel(visible(s,true));
  for(const tag of ["Slot_1","Slot_1_2","SLOT_1_3"])assert.ok(isolated.includes("g L02_FIX_"+tag+"\n"));
});

test("the lens follows the pivot of the model, including on a rotated sheet",()=>{
  const f=level("Imaging",8.5,5);
  f.reg={origin:[18,2],axis:[Math.SQRT1_2,Math.SQRT1_2],scale:.05};
  for(const kind of ["camera","dome"]){
    const item=fixture(kind,"TEMP",[13,23],72);
    const initial=kernel.mount(f,item);
    const aimed=aim(initial,302,-38,49);
    const d=kernel.mount(f,checkFixture(aimed));
    near(d.anchor,initial.anchor);
    near(d.xyz.slice(0,6),initial.xyz.slice(0,6));
    approx(d.heading,initial.heading);
    const eye=mountedEye(d);
    approx(eye.fov,49);approx(eye.pitch,-38*Math.PI/180);
    approx(Math.cos(eye.yaw),Math.sin(302*Math.PI/180));
    const xyz=[eye.x,eye.y,f.z+eye.height];
    const a=[Math.cos(eye.pitch)*Math.sin(eye.yaw),Math.cos(eye.pitch)*Math.cos(eye.yaw),Math.sin(eye.pitch)];
    // Dome shell wires may be closer than the front element. Select the
    // sixteen vertices in the optical plane, then check the circle centre.
    const rim=new Map(),radius=kind==="camera"?.014:.032;
    for(let j=0;j<d.xyz.length;j+=3){
      const p=xyz.map((v,i)=>d.xyz[j+i]-v);
      if(Math.abs(Math.hypot(...p)-radius)<1e-7)rim.set(p.map(v=>v.toFixed(8)).join("/"),p);
    }
    assert.equal(rim.size,16);
    const mean=[0,0,0];
    for(const p of rim.values()){
      approx(p.reduce((s,v,i)=>s+v*a[i],0),0,1e-7);
      p.forEach((v,i)=>mean[i]+=v/16);
    }
    near(mean,[0,0,0]);
    const centre=xyz.map((v,i)=>v+6*a[i]),hx=Math.tan(eye.fov*Math.PI/360);
    const p=kernel.perspective(Float64Array.from([...xyz,...centre]),xyz,eye.yaw,eye.pitch,hx,hx*9/16,.06,140);
    near(p.xyz.slice(3),[0,0,6],.0001);
    // Each of the four frame edges must land on the exact 16:9 image border.
    // Overscan prevents floating-point round-off from clipping a boundary.
    const ox=hx*1.05;
    const frame=kernel.perspective(lensFrame(d),xyz,eye.yaw,eye.pitch,ox,ox*9/16,.06,140);
    assert(frame.mask.every(Boolean));
    for(let i=0;i<4;i++){
      const j=i*12+6;
      near([Math.abs(frame.xyz[j]),Math.abs(frame.xyz[j+1]),frame.xyz[j+2]],[1/1.05,1/1.05,4],.00001);
    }
    const legacy=checkFixture({...item,tilt:undefined,fov:undefined,pan:undefined});
    assert.deepEqual(legacy,item);
    for(const bad of [{tilt:-95},{fov:0},{pan:NaN},{tilt:null},{fov:180}])assert.throws(()=>checkFixture({...item,...bad}));
  }
});

test("walkthroughs stay registered, use the short rotation and skip hidden levels",()=>{
  const s=build(),shots=moves(s);
  assert.equal(shots.length,8);
  assert.equal(shots[0].name,"Entrance");
  for(const {a,b,length} of shots){
    assert.equal(a.level,b.level);assert(length>3000);
    for(const n of [0,.5,1]){
      const p=interpolate(a,b,n);
      near([p.x,p.y,p.height,p.pitch],[a.x*(1-n)+b.x*n,a.y*(1-n)+b.y*n,
        a.height*(1-n)+b.height*n,a.pitch*(1-n)+b.pitch*n]);
    }
  }
  const {a,b}=shots[0];
  approx(Math.cos(interpolate({...a,yaw:-.14},{...b,yaw:2*Math.PI+.14},.5).yaw),1);
  const saved=unpack(pack(s.doc));
  assert.deepEqual(moves(new Drawing(kernel,saved)),shots);
  assert.equal(moves(s,true).length,4);
  s.update({reg:{axis:[0,1],origin:[0,0],scale:2}});
  const shift=moves(s)[0];
  for(const key of ["a","b"]){
    const from=shots[0][key],to=shift[key];
    near([to.x,to.y,to.height],[2*from.y,-2*from.x,from.height]);
  }
  s.update({visible:false});assert.equal(moves(s,true).length,0);
  assert.equal(moves(s).length,4);
  const invalid=JSON.parse(pack(saved));
  const pose=invalid.levels[1].views.find(v=>v.end).end;
  pose.height=-10;
  assert.throws(()=>unpack(JSON.stringify(invalid)));
});

test("civil plan uses the same two terrain triangles as the survey mesh and respects gaps",()=>{
  const grid={zero:120,w:2,h:2,x:1,y:1,cell:1,heights:Float32Array.of(0,2,0,2)};
  const at121=contours(grid).lines.filter(l=>l.height===121);
  assert.equal(at121.length,2);
  for(const {u,v} of at121)near([u[0],v[0]],[1.5,1.5]);
  const ge=structuredClone(grid);
  ge.heights[1]=NaN;
  assert.equal(contours(ge).lines.filter(l=>l.height===121).length,1);
  ge.heights[0]=NaN;assert.equal(contours(ge).lines.length,0);
  const s=build(),state={ground:{grid},terrain:true};
  const civil=arg=>sheets(s,arg).find(page=>page.id==="C-101");
  assert.equal(civil(state).index,1);
  const svg=civil(state).svg();
  assert.match(svg,/1 : 200/);assert.match(svg,/Project zero   120 m/);
  assert.match(svg,/Parcel 17/);assert.match(svg,/Duct bank/);
  assert.doesNotMatch(svg,/USGS|NAVD88|NaN|Infinity/);
  assert.doesNotMatch(civil({...state,services:false}).svg(),/Duct bank/);
  assert.doesNotMatch(civil({...state,parcel:false}).svg(),/Parcel 17/);
  assert.equal(civil({services:false,parcel:false,terrain:false}),undefined);
  assert.match(civil({terrain:false}).svg(),/NO SURFACE SHOWN/);
  s.doc.context[0].name="<script>hostile</script>";
  assert.doesNotMatch(civil(state).svg(),/<script/i);
});
