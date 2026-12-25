// node --test scripts/check_blueprint.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {geometry,local,sheet,rect,level,project,area,limit,closest} from "../docs/web_blueprint_studio/geometry.js";
import {Drawing} from "../docs/web_blueprint_studio/drawing.js";
import {mapPath,siteFeature,siteWire} from "../docs/web_blueprint_studio/site-data.js";
import {importPlan} from "../docs/web_map_studio/planning.js";
import {fitSite,mapBasis,orbitFrame,pickStructure,siteModel} from "../docs/web_blueprint_studio/site-orbit.js";
import {Camera,world} from "../docs/web_map_studio/tile-source.js";
import {annex} from "../docs/web_blueprint_studio/annex.js";
import {registerSheet,sheetPatches} from "../docs/web_blueprint_studio/site-sheet.js";
import {siteControl} from "../docs/web_blueprint_studio/geometry.js";
import {example} from "../docs/web_blueprint_studio/example.js";
import {pack,unpack} from "../docs/web_blueprint_studio/project.js";
import {dxfModel,objModel,visible,planSVG,wireSVG} from "../docs/web_blueprint_studio/linework.js";
import {readDXF} from "../docs/web_blueprint_studio/dxf.js";
import {svgPath,transformList} from "../docs/web_blueprint_studio/svg-path.js";
import {transform} from "../docs/web_blueprint_studio/vector.js";
import {imageSize} from "../docs/web_blueprint_studio/raster.js";
import {viewport} from "../docs/web_blueprint_studio/render.js";

const file=name=>readFileSync(new URL("../docs/web_blueprint_studio/"+name,import.meta.url));
const mod=new WebAssembly.Module(file("atlas_plans.wasm"));
const wasm=new WebAssembly.Instance(mod).exports;
const kernel=geometry(wasm);
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} differs from ${b}`);
const frame=points=>({points,role:"frame"});
const drawing=()=>new Drawing(kernel,example());

test("The standalone kernel rejects oversized reads and invalid registrations",()=>{
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  assert.equal(wasm.plans_lift(4097,0,0,1,0,1,0,4),0);
  assert.equal(wasm.plans_lift(1,0,0,3,4,1,0,4),0);
  assert.equal(wasm.plans_lift(1,0,0,1,0,1,0,-1),0);
  assert.equal(wasm.plans_project(32769,0,0),0);
  assert.equal(wasm.plans_site(32769,0,0,0,0,0,0),0);
  assert.equal(wasm.plans_site(1,0,0,0,0,0,361),0);
  assert.equal(wasm.plans_project(1,Infinity,0),0);
  assert.throws(()=>kernel.align([1,1],[1,1]));
  for(const m of [0,-1,NaN,Infinity])assert.throws(()=>kernel.scale([0,0],[3,4],m));
});

test("Oblique, scaled sheets share local coordinates even at a large offset",()=>{
  for(let i=0;i<100;i++){
    const w=i*.173,r=[441112,-500043],q=[r[0]+300*Math.cos(w),r[1]+300*Math.sin(w)];
    const reg={origin:r,axis:kernel.align(r,q),scale:kernel.scale(r,q,5)};
    const [x,y]=local(reg,q);
    near(x,5);near(y,0);
    const p=[34.523,-13.426];
    const src=sheet(reg,p);
    const f={...level("U",2,8),reg,strokes:[frame([r,src])]};
    const {xyz}=kernel.lift(f);
    near(xyz[3],p[0]);near(xyz[4],p[1]);near(xyz[5],2);near(xyz[11],10);
    const v=kernel.project3d(xyz,0,Math.PI/2);
    near(v[3],p[0]);near(v[4],-p[1]);near(v[5],2);
  }
});

test("All profiles emit physical heights and a loop has one post per corner",()=>{
  const p=[[2,3],[6,9]],f=level("Lower",-2,8);
  f.strokes=[frame(rect(0,0,6,5)),{role:"guide",points:p},{role:"beam",points:p},
    {role:"deck",points:p},{role:"post",points:p},{role:"brace",points:p,start:.25,end:.875}];
  const g=kernel.lift(f);
  assert.equal(g.edges,17);
  assert.equal(g.paths.length,6);
  assert.equal(g.owners.includes(1),false);
  assert.deepEqual([...g.xyz.slice(-6)],[2,3,0,6,9,5]);
  assert.deepEqual([...g.xyz.slice(-30,-18)],[2,3,6,6,9,6,2,3,-2,6,9,-2]);
  assert.equal(area(f.strokes[0].points),30);
  assert.deepEqual(closest([3,7],[0,6],[5,6]),[3,6]);
});

test("A high-detail drawing crosses both WASM batch boundaries without retaining scratch data",()=>{
  const f=level();
  f.strokes=[frame(Array.from({length:17000},(_,i)=>[i,2*i]))];
  const {xyz,edges}=kernel.lift(f);
  assert.equal(edges,16999*2+17000);
  const out=kernel.project3d(xyz,0,0);
  kernel.lift(example().levels[1]);
  for(const i of [0,1,32767,32768,65536,edges*2-1]){
    near(out[3*i],xyz[3*i]);near(out[3*i+1],-xyz[3*i+2]);near(out[3*i+2],-xyz[3*i+1]);
  }
  assert.deepEqual([...xyz.slice(-3)],[16999,33998,4]);
});

test("Undo, redo and copying preserve independent paths, source coordinates and layer overrides",()=>{
  const s=drawing(),n=s.current.edges;
  s.insert(null,"duplicate");
  assert.equal(s.floor.z,17.6);assert.equal(s.current.edges,n);
  s.update({layers:s.floor.layers.map(l=>({...l,role:"guide"}))});
  assert.equal(s.current.edges,0);assert.equal(s.parts[1].edges,n);
  assert.ok(s.travel());assert.equal(s.current.edges,n);
  assert.ok(s.travel(true));assert.equal(s.current.edges,0);
  s.remove();assert.equal(s.doc.levels.length,4);
  assert.ok(s.travel());assert.equal(s.doc.levels.length,5);
  s.update({name:"Roof 2"});assert.equal(s.travel(true),false);
  assert.equal(s.doc.levels[1].name,"Transfer deck");
});

test("Project JSON retains geometry and shares a copied underlay once",()=>{
  const s=drawing();
  s.update({reference:{data:"data:image/png;base64,AQID",width:1,height:1}});
  s.insert(null,"duplicate");
  const text=pack(s.doc),doc=unpack(text);
  assert.equal(JSON.parse(text).references.length,1);
  assert.equal(doc.levels[1].reference,doc.levels.at(-1).reference);
  assert.deepEqual(doc.levels[1].strokes,s.floor.strokes);
  doc.levels[1].reference.width=1;doc.levels[1].reference.height=1;
  const other=new Drawing(kernel,doc);
  assert.deepEqual(other.current.xyz,s.current.xyz);
});

test("Reject broken projects and keep the previous document after a failed operation",()=>{
  const s=drawing(),doc=s.doc;
  assert.throws(()=>unpack("[]"));assert.throws(()=>unpack("{"));
  for(const patch of [
    d=>d.levels[0].strokes[0].points[0]=[null,1],
    d=>d.levels[0].strokes[0].role="unknown",d=>d.levels[0].height=-1,
    d=>d.levels[0].reg.axis=[3,4],d=>d.references=["https://example.invalid/scan.png"],
    d=>d.active=9,d=>d.units="toString",d=>d.version=2
  ]){
    const data=JSON.parse(pack(doc));patch(data);assert.throws(()=>unpack(JSON.stringify(data)));
  }
  assert.throws(()=>s.commit({...doc,levels:Array(limit.levels+1).fill(level())}));
  assert.throws(()=>s.update({strokes:[frame([[Infinity,2],[1,6]])]}));
  assert.equal(s.doc,doc);assert.equal(s.past.length,0);
});

test("The independent millimetre DXF example expands 14 block inserts and mixed curve types",()=>{
  const {floor,skipped,note}=readDXF(file("samples/pump-annex.dxf").toString());
  assert.equal(floor.reg.scale,.001);
  assert.equal(floor.strokes.filter(s=>s.layer==="Columns").length,14);
  assert.equal(floor.strokes.length,32);
  assert.match(note,/fit-point/);assert.equal(skipped,"1 TEXT");
  const g=kernel.lift(floor);
  assert.deepEqual(g.bounds,[-3,-.25,25,30.25]);
  assert.ok(g.edges>1300);
});

const dxf=pairList=>[0,"SECTION",2,"ENTITIES",...pairList,0,"ENDSEC",0,"EOF"].join("\n");
test("DXF bulge preserves the end points and the sign of a semicircle",()=>{
  for(const f of [-1,1]){
    const {floor}=readDXF(dxf([0,"LWPOLYLINE",90,2,10,1,20,3,42,f,10,11,20,3]));
    const p=floor.strokes[0].points;
    assert.equal(floor.calibrated,false);
    assert.deepEqual(p[0],[1,3]);assert.deepEqual(p.at(-1),[11,3]);
    near(p[24][0],6);near(p[24][1],3-5*f);
  }
});

test("Rational DXF spline weights give the expected circular quadrant",()=>{
  const rec=[0,"SPLINE",71,2,72,6,73,3,...[0,0,0,1,1,1].flatMap(v=>[40,v]),41,1,41,Math.SQRT1_2,41,1,
    10,1,20,0,10,1,20,1,10,0,20,1];
  const pts=readDXF(dxf(rec)).floor.strokes[0].points;
  assert.equal(pts.length,25);
  for(const p of pts)near(Math.hypot(...p),1);
});

test("Malformed DXF, binary data and an oversized insert array fail cleanly",()=>{
  assert.throws(()=>readDXF("AutoCAD Binary DXF\0"),/ASCII/);
  assert.throws(()=>readDXF(dxf([0,"LINE",10,2,20,4,11,"x",21,7])));
  assert.throws(()=>readDXF(dxf([0,"LWPOLYLINE",90,2,10,1,20,3])));
  const blocks=[0,"SECTION",2,"BLOCKS",0,"BLOCK",2,"A",0,"ENDBLK",0,"ENDSEC"].join("\n");
  assert.throws(()=>readDXF(blocks+"\n"+dxf([0,"INSERT",2,"A",10,0,20,0,70,500,71,500])),/array/);
});

test("SVG paths retain subpaths, smooth control reflections, arc flags and transforms",()=>{
  const lines=[];
  svgPath("m 1,1 3 0 h2 v3 L3 5z M0 0Q2 2 4 0 T8 0 C10 1 12 1 14 0s2 -1 4 0 A 3 3 0 0124 0",p=>lines.push(p));
  assert.deepEqual(lines[0],[[1,1],[4,1],[6,1],[6,4],[3,5],[1,1]]);
  assert.deepEqual(lines[1].at(-1),[24,0]);assert.ok(lines[1].some(([x,y])=>x>4&&x<8&&y<0));
  const m=transformList("translate(8 3) rotate(90, 1, 1) scale(2)");
  const [x,y]=transform(m,[3,0]);near(x,10);near(y,9);
  for(const bad of ["H1", "M0 1L", "M0 0 A5 6 0 0 2 0 0","M0 0 Z 1 2","M0.5+5P2 2"])
    assert.throws(()=>svgPath(bad,()=>{}));
  assert.throws(()=>transformList("matrix(1 2)"));
});

test("Display separation and projection never enter 3D CAD exports",()=>{
  const s=drawing(),rows=visible(s),obj=objModel(rows),dxf=dxfModel(rows);
  assert.equal(obj.match(/^l /gm).length,1009);assert.equal(dxf.match(/^LINE$/gm).length,1009);
  const z=obj.split("\n").filter(line=>line.startsWith("v ")).map(line=>+line.split(" ")[3]);
  assert.equal(Math.min(...z),0);assert.equal(Math.max(...z),17.6);
  const top=wireSVG(s,{az:0,el:Math.PI/2,gap:0},rows);
  const exploded=wireSVG(s,{az:1.1,el:.65,gap:100},rows);
  assert.notEqual(top,exploded);
  assert.equal(objModel(rows),obj);assert.equal(dxfModel(rows),dxf);
  assert.equal(visible(s,true).length,1);
  s.update({visible:false});assert.equal(visible(s).length,3);
  assert.equal(visible(s,true).length,0);
});

test("Printed SVG encodes metres in drawing space and escapes project text",()=>{
  const s=new Drawing(kernel,project("<Title & Example>"));
  s.update({strokes:[frame(rect(0,0,10,15))]});
  const svg=planSVG(s,100);
  assert.match(svg,/width="112mm"/);assert.match(svg,/height="162mm"/);
  assert.match(svg,/&lt;Title &amp; Example&gt;/);
  assert.match(svg,/data-bm-scale="0.001"/);
});

test("Cursor-centred zoom and panning round trip screen coordinates",()=>{
  const v=viewport(),b=[-10,-5,50,30],frame=()=>v.frame(590,700,b,30,50,true);
  frame();
  const pt=v.world(145,300);
  v.magnify(2,145,300);frame();
  near(v.screen(pt)[0],145);near(v.screen(pt)[1],300);
  v.pan(5,-7);frame();
  near(v.screen(pt)[0],150);near(v.screen(pt)[1],293);
  v.fit();frame();assert.equal(v.zoom,1);
});

test("Image header checks distinguish PNG, JPEG and WebP from unrelated content",()=>{
  const png=Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,16,0,0,0,20,0);
  assert.deepEqual(imageSize(png),["png",4096,5120]);
  const jpg=new Uint8Array(32);
  jpg.set([255,216,255,224,0,4,0,0,255,192,0,16,8,4,0,8,0]);
  assert.deepEqual(imageSize(jpg),["jpeg",2048,1024]);
  const webp=new Uint8Array(40);
  webp.set(new TextEncoder().encode("RIFF    WEBPVP8X"));webp[25]=4;webp[27]=99;
  assert.deepEqual(imageSize(webp),["webp",1025,100]);
  webp[20]=2;assert.throws(()=>imageSize(webp),/still/);
  assert.throws(()=>imageSize(file("samples/pump-annex.pdf")));
});

const tie={x:12,y:20,lon:-122.3377,lat:47.6086,bearing:35,height:27.5,sample:false};

test("Site batches and an oblique grid agree with a PROJ topocentric reference",()=>{
  const points=new Float64Array(32770*3);
  for(let i=0;i<points.length;i+=3)points.set([24,54,6.2],i);
  const result=kernel.locate(points,tie);
  for(const i of [0,32767*3,32768*3,32769*3]){
    near(result[i],-122.33730989319707,1e-10);
    near(result[i+1],47.60878859108888,1e-10);
    near(result[i+2],33.70010182727128,1e-6);
  }
  assert.throws(()=>kernel.locate(points.subarray(0,4),tie));
  assert.throws(()=>kernel.locate(new Float64Array([NaN,1,1]),tie));
  assert.equal(siteControl({...tie,bearing:360}).bearing,0);
});

test("Site controls survive project restore and undo without modifying sheet registration",()=>{
  const s=drawing(),old=s.doc,parts=s.parts.slice();
  assert.equal(unpack(pack(old)).site,undefined);
  s.commit({...s.doc,site:tie});
  assert.deepEqual(unpack(pack(s.doc)).site,tie);
  assert.equal(s.parts[1],parts[1]);
  s.travel();assert.equal(s.doc,old);
  s.travel(true);assert.deepEqual(s.doc.site,tie);
  for(const patch of [{lon:181},{lat:86},{x:"45"},{height:"0"},{bearing:-1},{height:120000}])
    assert.throws(()=>unpack(pack({...old,site:{...tie,...patch}})));
});

test("Map Atlas accepts the active boundary, individual post and selected open span",()=>{
  const s=drawing();s.focus(0);
  const p=mapPath(s,-1);
  const file=siteFeature(s,{...tie,height:null},p);
  assert.equal(file.properties.plan_area_m2,960);
  assert.equal(file.geometry.type,"Polygon");
  const ring=file.geometry.coordinates[0];
  assert.deepEqual(ring[0],ring.at(-1));
  assert.equal(ring[0].length,2);
  const [shape]=importPlan(file);
  assert.equal(shape.kind,"area");assert.equal(shape.points.length,4);
  const reverse=siteFeature(s,{...tie,height:null},{...p,points:p.points.slice().reverse()});
  assert.ok(reverse.geometry.coordinates[0].every((a,i)=>ring.some(b=>b[0]===a[0]&&b[1]===a[1])));
  const pick=points=>siteFeature(s,tie,{role:"frame",points});
  assert.equal(importPlan(pick([[12,20]]))[0].kind,"pin");
  assert.equal(importPlan(pick([[12,20],[12,23]]))[0].kind,"line");
  assert.throws(()=>pick([[0,0],[10,5],[0,5],[10,0],[0,0]]),/cross/);
  s.update({calibrated:false});
  assert.throws(()=>siteFeature(s,tie,p),/Calibrate/);
});

test("3D GeoJSON uses the supplied ellipsoid datum and actual level heights",()=>{
  const s=drawing(),rows=visible(s);
  assert.throws(()=>siteWire(kernel,{...tie,height:null},rows),/ellipsoid/);
  const wire=siteWire(kernel,tie,rows);
  assert.equal(wire.features.length,4);
  const lines=wire.features.flatMap(f=>f.geometry.coordinates);
  assert.equal(lines.length,1009);
  let n=0;
  for(const {g} of rows)for(let i=0;i<g.xyz.length;i+=6){
    const [a,b]=lines[n++];
    near(a[2]-tie.height,g.xyz[i+2],.00025);
    near(b[2]-tie.height,g.xyz[i+5],.00025);
  }
  const single=siteWire(kernel,{...tie,height:0},visible(s,true));
  assert.equal(single.features.length,1);
  assert.equal(single.features[0].properties.elevation_m,5.6);
});

test("A 3D span crossing the date line is split into short segments with a shared height",()=>{
  const s=drawing(),row=visible(s)[0];
  row.g={xyz:new Float64Array([-4,0,0,4,0,8])};
  const mark={...tie,x:0,y:0,lon:180,lat:0,bearing:0,height:0};
  const lines=siteWire(kernel,mark,[row]).features[0].geometry.coordinates;
  assert.equal(lines.length,2);assert.equal(lines[0][1][0],180);assert.equal(lines[1][0][0],-180);
  near(lines[0][1][2],4,.00001);near(lines[0][1][2],lines[1][0][2]);
});

function mappedModel(control=tie){
  const model=siteModel(kernel,visible(drawing()),control);
  const cam=new Camera({bounds:[-180,-85.05112878,180,85.05112878],
    center:[control.lon,control.lat,18],minZoom:3,maxZoom:21});
  cam.resize(970,612);
  fitSite(model,cam);
  return {model,cam};
}

test("Map pixels and the projected bases of 3D members stay aligned at any bearing",()=>{
  for(const mark of [tie,{...tie,lon:143.2,lat:-46.7,bearing:275,height:null},
    {...tie,lon:23.1,lat:82.7,height:925,bearing:123},{...tie,lon:180,lat:0,bearing:0}]){
    const {model,cam}=mappedModel(mark);
    cam.pan(36,-25);
    for(const [az,el] of [[.76,.54],[3,1.39],[-2.6,.42]]){
      const f=orbitFrame(model,cam,az,el);
      for(const row of model.layers){
        const projected=kernel.project3d(row.xyz,az,el);
        // Sample points in CAD space, then convert directly through the
        // WGS 84 path and through the orbit camera independently.
        for(let j=0;j<row.xyz.length;j+=57){
          const p=kernel.locate(Float64Array.of(row.g.xyz[j],row.g.xyz[j+1],0),mark);
          const [x,y]=world(p);
          const dx=(x-f.origin[0]-Math.round(x-f.origin[0]))*cam.scale;
          const dy=(y-f.origin[1])*cam.scale;
          const u=f.a*dx+f.c*dy,v=f.b*dx+f.d*dy;
          near(cam.w/2+u,f.x+f.k*projected[j],1e-5);
          near(cam.h/2+v,f.y+f.k*(projected[j+1]-row.xyz[j+2]*f.m[7]),1e-5);
          const [i,k]=f.inverse(u,v);
          near(i,dx);near(k,dy);
        }
      }
      for(const x of [-cam.w/2,cam.w/2])for(const y of [-cam.h/2,cam.h/2]){
        const [u,v]=f.inverse(x,y);
        assert.ok(Math.abs(u)<f.width/2&&Math.abs(v)<f.height/2);
      }
    }
  }
});

test("The orbit fit includes every level, preserves verticals and picks projected edges",()=>{
  const {model,cam}=mappedModel();
  assert.equal(model.layers.length,4);
  const f=orbitFrame(model,cam,.57,.65);
  let verticals=0;
  for(const row of model.layers){
    const p=row.projected=kernel.project3d(row.xyz,f.az,f.el);
    for(let i=0;i<p.length;i+=3){
      const x=f.x+f.k*p[i],y=f.y+f.k*p[i+1];
      assert.ok(x>0&&x<cam.w&&y>0&&y<cam.h);
      if(i%6!==0||row.g.xyz[i]!==row.g.xyz[i+3]||row.g.xyz[i+1]!==row.g.xyz[i+4])continue;
      near(p[i],p[i+3]);near((p[i+4]-p[i+1]),f.m[7]*(row.g.xyz[i+5]-row.g.xyz[i+2]));
      verticals++;
    }
  }
  assert.ok(verticals>0);
  const top=model.layers.at(-1),p=top.projected;
  assert.equal(pickStructure(model,f,f.x+f.k*(p[0]+p[3])/2,f.y+f.k*(p[1]+p[4])/2,4),top.i);
  assert.equal(pickStructure(model,f,0,0,4),-1);
  const edge=depth=>Float64Array.of(-1,0,depth,1,0,depth);
  const layers=[{i:4,projected:edge(1)},{i:2,projected:edge(-2)}];
  assert.equal(pickStructure({layers},f,f.x,f.y,2),4);
});

test("The site viewer rejects unscaled levels and clipped polar geometry",()=>{
  const rows=visible(drawing());
  assert.throws(()=>siteModel(kernel,[],tie),/calibrated/);
  const cap=85.0511287798066;
  for(const sign of [1,-1]){
    const edge={...tie,lat:sign*cap};
    const basis=mapBasis(kernel,edge);
    near(basis.east/basis.north,1,.001);
    assert.throws(()=>siteModel(kernel,rows,edge),/latitude limit/);
  }
  rows[1].l.calibrated=false;
  assert.throws(()=>siteModel(kernel,rows,tie),/calibrated/);
});

test("Matched marks recover the +Y bearing and signed difference without rescaling",()=>{
  const a={x:405104.375,y:5028931.25};
  const b={x:a.x+12,y:a.y+34};
  for(const shift of [tie,{...tie,bearing:285,lon:179.99999,lat:-68,height:1635.2},
      {...tie,lon:30,lat:80,bearing:0,height:null},{...tie,bearing:90,height:0}]){
    const control={...shift,...a};
    const [lon,lat]=kernel.locate(Float64Array.of(b.x,b.y,0),control);
    const target={...b,lon,lat};
    const result=kernel.baseline(control,target,control.height);
    near(result.map,Math.hypot(12,34),1e-6);
    near(result.plan,result.map,1e-6);
    near((result.site.bearing-shift.bearing+540)%360,180,1e-6);
    const long=kernel.baseline(control,{...target,x:a.x+24,y:a.y+68},control.height);
    near(long.difference,-Math.hypot(12,34),1e-6);
    near(long.site.bearing,result.site.bearing,1e-7);
    const s=drawing(),reg=s.floor.reg;
    s.commit({...s.doc,site:result.site});
    assert.deepEqual(unpack(pack(s.doc)).site,result.site);
    assert.equal(s.floor.reg,reg);
  }
});

test("Paired control refuses invalid or coincident marks and keeps example provenance",()=>{
  const b={x:tie.x,y:tie.y+40,lon:tie.lon,lat:tie.lat+.00036};
  const draft=kernel.baseline(tie,b,null,true);
  assert.ok(draft.site.sample);assert.equal(draft.site.height,null);
  near(draft.plan,40);
  for(const bad of [{...b,x:NaN},{...b,lon:181},{...b,lat:86},{...b,y:tie.y},{...b,lat:tie.lat}]){
    assert.throws(()=>kernel.baseline(tie,bad));
    assert.throws(()=>unpack(pack({...example(),site:{...tie,second:bad}})));
  }
  assert.equal(wasm.plans_baseline(0,0,0,1,180,0,0,-180,0),0);
  assert.equal(wasm.plans_baseline(0,0,0,1,0,0,0,180,0),0);
  assert.equal(wasm.plans_baseline(0,0,0,0,0,0,0,2,3),0);
  assert.equal(wasm.plans_baseline(0,0,0,2,0,0,NaN,2,3),0);
});

test("A scan's top row, rotated axes and traces agree on the map and in 3D",()=>{
  const floor=level("Page");
  floor.reference={width:3200,height:4000};
  floor.reg={axis:[.8,.6],origin:[1600,2000],scale:.0125};
  for(const mark of [tie,{...tie,lat:-74,lon:179.99999,bearing:211.5}]){
    const raster=registerSheet(kernel,floor,mark,{});
    const {cam,model}=mappedModel(mark);
    cam.pan(13,7);
    for(const pose of [null,orbitFrame(model,cam,.68,.45)]){
      let n=0;
      sheetPatches(raster,cam,pose,4,(patch,a,b,c,d,x,y)=>{
        n++;
        for(const [u,v] of [[0,0],[.5,.5],[1,0],[0,1],[1,1],[.7,.3]]){
          const sx=patch.x+u*patch.w,sy=patch.y+v*patch.h;
          const xy=local(floor.reg,[sx,raster.height-sy]);
          const ll=kernel.locate(Float64Array.of(...xy,0),mark);
          const [lon,lat]=world(ll),[ox,oy]=pose?.origin??[cam.x,cam.y];
          const mx=(lon-ox-Math.round(lon-ox))*cam.scale,my=(lat-oy)*cam.scale;
          const px=cam.w/2+(pose?pose.a*mx+pose.c*my:mx);
          const py=cam.h/2+(pose?pose.b*mx+pose.d*my:my);
          const dx=patch.w*(u-.5),dy=patch.h*(v-.5);
          assert.ok(4*Math.hypot(x+a*dx+c*dy-px,y+b*dx+d*dy-py)<.26);
        }
      });
      assert.ok(n>0);
    }
  }
});

test("High latitude sheets subdivide at print zoom and skip off-screen work",()=>{
  const mark={...tie,lat:80};
  const floor=level("Raster");
  floor.reference={width:4096,height:4096};
  floor.reg={axis:[1,0],origin:[2048,2048],scale:1};
  const raster=registerSheet(kernel,floor,mark,{});
  const {cam}=mappedModel(mark);
  cam.set([mark.lon,mark.lat],13);
  let patches=0;
  sheetPatches(raster,cam,null,4,p=>{
    patches++;
    assert.ok(p.error*cam.scale*4<=.25);
  });
  assert.ok(patches>1);
  cam.set([0,0],15);
  sheetPatches(raster,cam,null,4,()=>assert.fail("off screen"));
  assert.equal(registerSheet(kernel,floor,mark,null),null);
  assert.equal(registerSheet(kernel,{...floor,calibrated:false},mark,{}),null);
  assert.throws(()=>registerSheet(kernel,floor,{...mark,lat:85.05},{}),/latitude limit/);
});

test("The three-sheet practice model aligns A1 and E7 and leaves the central void open",()=>{
  const pages=[1,2,3].map(()=>({...level(),reference:{width:2400,height:3000,data:""}}));
  const doc=annex(kernel,pages);
  assert.ok(doc.site.sample&&doc.site.height===null);
  near(doc.site.bearing,270,1e-7);
  for(const l of doc.levels){
    assert.deepEqual(local(l.reg,[500,640]),[0,0]);
    assert.deepEqual(local(l.reg,[1700,2440]),[20,30]);
  }
  const model=siteModel(kernel,visible(new Drawing(kernel,doc)),doc.site);
  const decks=model.layers[1].g.paths.filter(p=>p.role==="deck"&&!p.detail);
  assert.ok(decks.some(p=>area(p.points)===120));
  assert.ok(decks.every(p=>area(p.points)<125));
  assert.equal(model.layers[2].decks.length,0);
  near(model.high,13.2);
});
