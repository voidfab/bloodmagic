// Run with node --test scripts/check_schematic_studio.mjs
import test, {after} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {bridge} from "../docs/web_schematic_studio/kernel.js";
import {createMesh,decodeModel,pose} from "../docs/web_schematic_studio/mesh.js";
import {iris,irisDiameter} from "../docs/web_schematic_studio/iris.js";
import {trajectory,saturnAxes,calendarAt,dateAt,RINGS} from "../docs/web_schematic_studio/flight.js";
import {defaultState,SUBJECTS} from "../docs/web_schematic_studio/sheet.js";
import {filmFrame} from "../docs/web_schematic_studio/film.js";
import {movieHeader} from "../docs/web_schematic_studio/mp4.js";
import {zoom} from "../docs/web_schematic_studio/input.js";
import {frame,rect,sectionPlane} from "../docs/web_schematic_studio/camera.js";
import {applyLink,viewLink,seek,valueAt,motions} from "../docs/web_schematic_studio/session.js";
import {parseModel,readModel,MAX_BYTES} from "../docs/web_schematic_studio/import.js";
import {measurement} from "../docs/web_schematic_studio/ruler.js";
import {crossingsCSV,sectionSVG} from "../docs/web_schematic_studio/vector.js";

const path = name => new URL("../docs/web_schematic_studio/"+name,import.meta.url);
const wasm = new WebAssembly.Module(readFileSync(path("schematic.wasm")));
const kernel = bridge(new WebAssembly.Instance(wasm).exports);
const bytes = file => Uint8Array.from(gunzipSync(readFileSync(path("data/"+file)))).buffer;
const rover = decodeModel(bytes("perseverance.bms"));
const cassini = decodeModel(bytes("cassini.bms"));
const lens = iris();
const journey = trajectory(bytes("finale.bin"),kernel);

function close(a,b,tolerance=1e-5) {
  assert(Number.isFinite(a) && Math.abs(a-b)<tolerance, a+" differs from "+b);
}
const obj = (text,up="y") => createMesh(parseModel("example.obj",new TextEncoder().encode(text).buffer,up));
const wedge = `o Wedge
v 0 0 0
v 60 0 0
v 0 40 0
v 0 0 30
f 1 3 2
f 1 2 4
f 1 4 3
f 2 3 4`;
const stacked = `o Bottom
v 0 0 -2
v 3 0 -2
v 0 3 -2
f 1 2 3
o Top
v 0 0 2
v 3 0 2
v 0 3 2
f -3 -2 -1`;
after(() => kernel.dispose());

test("geometry module is standalone and validates buffers before calling Blood", () => {
  assert.deepEqual(WebAssembly.Module.imports(wasm),[]);
  const names = WebAssembly.Module.exports(wasm).map(x => x.name);
  for (const name of ["section","pick","locate","raster","leaders","scatter","place","state"]) {
    assert.ok(names.includes(name));
  }
  assert.throws(() => kernel.points(lens,-1));
  assert.throws(() => kernel.section(lens,3,.5));
  assert.throws(() => kernel.section(cassini,1,NaN));
  assert.throws(() => kernel.locate(rover,{face:1.5,u:.3,v:.2}));
  assert.throws(() => kernel.locate(rover,{face:1,u:1,v:.2}));
  assert.throws(() => kernel.pick(lens,[1,2,3]));
  assert.throws(() => kernel.raster(lens,100001,30000,-1,-1,false,() => {}));
  assert.throws(() => kernel.state(new Float64Array(12),0,0));
  assert.throws(() => kernel.state(new Float64Array(12),2,3));
  assert.deepEqual([...kernel.leaders([4,8,8,12],0,16,4)],[2,6,10,14]);
});

test("bundle topology, deployment tracks and pose bounds survive revisiting a frame", () => {
  for (const [m,v,f,k] of [[rover,138783,199521,24],[cassini,26623,25724,9],[lens,42612,83392,13]]) {
    assert.equal(m.vertices.length,v*4);
    assert.equal(m.indices.length,f*3);
    assert.equal(m.parts.length,k);
    assert.ok(m.parts.every(p => p.faces && p.chunks.length && p.box.every(Number.isFinite)));
  }
  assert.equal(rover.motion.fps,24);
  assert.equal(rover.motion.frames,581);
  assert.equal(cassini.motion,null);
  assert.ok(rover.chunks.some(c => c.patch !== undefined));
  const arm = rover.parts.findIndex(p => p.title==="Robotic arm");
  // The arm assembly also contains stationary mounting hardware.
  const link = rover.parts[arm].chunks.findLast(c => c.track !== undefined);
  const anchor = {face:link.first/3,u:.3,v:.3};
  pose(rover,2,0);
  const original = kernel.locate(rover,anchor);
  const rev = rover.revision;
  pose(rover,2,0); assert.equal(rover.revision,rev);
  let moved = false;
  for (const t of [4.23,9,14,21.04,rover.duration]) {
    pose(rover,t,0);
    const pt = kernel.locate(rover,anchor);
    if (Math.hypot(...pt.map((v,i) => v-original[i]))>.001) moved = true;
    for (let i=0; i<rover.vertices.length; i+=124) {
      const p = rover.parts[rover.vertices[i+3]-1].box;
      for (let j=0; j<3; j++) {
        const x = rover.vertices[i+j];
        assert(x>=p[j]-1e-5 && x<=p[j+3]+1e-5);
      }
    }
  }
  assert(moved);
  pose(rover,2,.5);
  const apart = kernel.locate(rover,anchor);
  apart.forEach((v,i) => close(v,original[i]+rover.parts[arm].shift[i]/2));
  pose(rover,2,0);
  assert.deepEqual(kernel.locate(rover,anchor),original);
  assert.throws(() => decodeModel(new ArrayBuffer(8)),/header/);
  assert.throws(() => decodeModel(bytes("cassini.bms").slice(0,-10)));
});

test("twelve iris blades pivot about fixed pins and follow the aperture readout", () => {
  const blades = lens.parts[2].chunks;
  assert.equal(blades.length,12);
  for (const t of [0,2.5,5.333,8]) {
    pose(lens,t,0);
    for (let index=0; index<12; index++) {
      const k = blades[index].start*4;
      const v = lens.vertices;
      const dx = v[k+4]-v[k], dy = v[k+5]-v[k+1];
      const r = Math.abs(v[k]*dy-v[k+1]*dx)/Math.hypot(dx,dy);
      close(2*r,irisDiameter(t),.001);
      const a = index*Math.PI/6;
      close((32*Math.cos(a)-v[k])*dy-(32*Math.sin(a)-v[k+1])*dx,0,.0005);
    }
    assert.equal(kernel.pick(lens,[0,0,100,0,0,-1],2),null);
  }
});

test("area marks keep barycentric addresses as a part moves and after switching meshes", () => {
  const m = obj(stacked);
  const points = kernel.points(m,20000,57).slice();
  const top = points.filter((v,i) => i%4===3 && v===2);
  assert(top.length>9600 && top.length<10400);
  pose(m,0,.4);
  const after = kernel.points(m,20000,57).slice();
  for (let k=0; k<points.length; k+=4) {
    const group = points[k+3]-1;
    for (let i=0; i<3; i++) close(after[k+i]-points[k+i],m.parts[group].shift[i]*.4);
  }
  kernel.points(cassini,20);
  pose(m,0,0);
  assert.deepEqual(kernel.points(m,20000,57),points);
});

test("camera, ruler and cut use the same visible surface", () => {
  const m = obj(stacked), port = rect(20,40,620,450);
  const state = defaultState(SUBJECTS.iris,m);
  const cam = frame(m,port,port,{az:0,el:0,zoom:1.5,dx:-.03,dy:.06});
  const [x,y] = cam.project([-.75,-.75,2]);
  const ray = cam.ray(x,y);
  const a = kernel.pick(m,ray);
  assert.equal(a.part,1);
  const cut = sectionPlane(m,-1,2,.5,cam);
  assert.deepEqual(cut.plane,[0,0,1,-0]);
  const b = kernel.pick(m,ray,-1,cut.plane);
  assert.equal(b.part,0);
  assert.deepEqual(kernel.pick(m,ray,0),b);
  assert.equal(kernel.pick(m,ray,1,cut.plane),null);
  state.pins = [a,b];
  close(measurement(state,kernel).distance,4);
  pose(m,0,.8);
  assert(measurement(state,kernel).distance>4);
  const back = frame(m,port,port,{az:180,el:0});
  assert.equal(sectionPlane(m,-1,2,.5,back).plane[2],-1);
});

test("software surface picks the same triangle and clips at the same plane", () => {
  const m = obj(stacked);
  function draw(part,cut) {
    return kernel.raster(m,3,3,part,0,cut,(p,clip) => {
      p.set(m.vertices);
      for (let i=0; i<p.length; i+=4) {
        p[i] += 1.5; p[i+1] += 1.5;
        if (cut) clip[i/4] = p[i+2];
      }
    });
  }
  const view = draw(-1,false);
  assert.equal(view[1],2); close(view[0],2);
  close(view[4],.036); close(view[5],.018);
  assert.equal(view[49],0);
  assert.equal(draw(-1,true)[1],1);
  assert.equal(draw(1,true)[1],0);
  assert.equal(draw(0,false)[1],1);
});

test("the wedge in the guide produces a triangular section, with no empty cuts exported", () => {
  const model = obj(wedge);
  assert.deepEqual(model.box,[-30,-20,-15,30,20,15]);
  const lines = kernel.section(model,0,0);
  assert.equal(lines.length,24);
  const endpoints = new Set();
  for (let i=0; i<lines.length; i+=4) {
    assert.equal(lines[i],0);
    endpoints.add(lines[i+1]+","+lines[i+2]);
  }
  assert.deepEqual(endpoints,new Set(["-20,-15","0,-15","-20,0"]));
  const s = defaultState({...SUBJECTS.iris,name:"Wedge"},model);
  assert.throws(() => sectionSVG(s,kernel,null),/Section/);
  assert.throws(() => sectionSVG(s,kernel,{index:0,cut:50}),/intersections/);
  const svg = sectionSVG(s,kernel,{index:0,cut:0});
  assert.match(svg,/id="contours" data-unit="mm"/);
  assert.match(svg,/3 SEGMENTS/);
  assert.match(svg,/20.00 mm/);
  assert.match(svg,/15.00 mm/);
  assert.doesNotMatch(svg,/NaN|Infinity/);
});

test("vector export separates parts, respects isolation and escapes imported labels", () => {
  const model = obj(stacked.replace("Top",'A&B <script>"bad"</script>'));
  const s = defaultState({...SUBJECTS.iris,name:'</title><image href="file"/>'},model);
  const cut = {index:0,cut:0};
  let svg = sectionSVG(s,kernel,cut);
  assert.equal(svg.match(/<g id="part-/g).length,2);
  assert.match(svg,/&amp;B &lt;script&gt;/);
  assert.doesNotMatch(svg,/<script|<image|<foreignObject/i);
  s.selected = 0;
  s.isolated = true;
  svg = sectionSVG(s,kernel,cut);
  assert.match(svg,/id="part-01"/);
  assert.doesNotMatch(svg,/id="part-02"/);
});

test("concave OBJ, relative face indices and shared vertices keep independent parts", () => {
  const m = obj(`mtllib ignored.mtl
o First
v 0 0 0
v 3 0 0
v 3 3 0
v 2 1 0
v 0 3 0
f -5//1 -4/2/3 -3 -2 -1
g Second
v 0 3 2
f 5 4 6`,"z");
  assert.deepEqual(m.parts.map(p => [p.title,p.faces]),[["First",3],["Second",1]]);
  assert.deepEqual(m.box,[-1.5,-1,-1.5,1.5,1,1.5]);
  assert.equal(m.vertices.length,8*4);
  let area = 0;
  for (let i=0; i<9; i+=3) {
    const [a,b,c] = m.indices.slice(i,i+3).map(n => n*4);
    const p = m.vertices;
    area += Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]))/2;
  }
  close(area,6);
  const huge = obj("v 2000000 8800000 0\nv 2000000.01 8800000 0\nv 2000000 8800000.01 0\nf 1 2 3");
  close(huge.box[3]-huge.box[0],.01,1e-7);
  close(huge.box[4]-huge.box[1],.01,1e-7);
});

test("both STL encodings work, including a binary header starting with solid", () => {
  const solid = name => `solid ${name}
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 1 0
endloop
endfacet
endsolid ${name}
`;
  const stl = text => createMesh(parseModel("T.STL",new TextEncoder().encode(text).buffer,"y"));
  const ascii = stl(solid("Alpha")+solid("Beta"));
  assert.deepEqual(ascii.parts.map(p => p.title),["Alpha","Beta"]);
  const binary = new ArrayBuffer(134), data = new DataView(binary);
  new Uint8Array(binary).set(new TextEncoder().encode("solid ambiguous header"));
  data.setUint32(80,1,true);
  data.setFloat32(108,1,true);
  data.setFloat32(124,1,true);
  const binaryMesh = createMesh(parseModel("sample.stl",binary,"y"));
  assert.deepEqual(ascii.box,binaryMesh.box);
  assert.equal(binaryMesh.parts.length,1);
  data.setFloat32(108,Infinity,true);
  assert.throws(() => parseModel("sample.stl",binary,"y"),/finite/);
  assert.throws(() => parseModel("sample.stl",binary.slice(0,129),"y"));
  assert.throws(() => stl(solid("broken").split("endloop")[0]));
  assert.throws(() => stl("solid\nvertex 0 0 0\nendsolid"));
});

test("local reader rejects malformed faces, impossible ranges and unsupported models", async () => {
  assert.throws(() => obj(wedge,"x"));
  assert.throws(() => obj(wedge.replace("f 1 3 2","f 1 3 0")));
  assert.throws(() => obj(wedge.replace("f 1 3 2","f 1 3 2;")));
  assert.throws(() => obj(wedge.replace("f 1 3 2","f 1 2")));
  assert.throws(() => obj("v NaN 0 0"));
  assert.throws(() => obj("v 1e99 0 0"));
  assert.throws(() => obj("v 0 0 0\nf 1 1 1"));
  assert.throws(() => obj("g "+"a".repeat(131072)));
  assert.throws(() => obj(wedge+"\nf "+"1 ".repeat(513)));
  assert.throws(() => obj(wedge+Array.from({length:96},(_,i) => "\ng "+i+"\nf 1 3 2").join("")),/96/);
  await assert.rejects(readModel({name:"clip.glb",size:50},"mm","y"));
  await assert.rejects(readModel({name:"model.obj",size:MAX_BYTES+1},"mm","y"),/24/);
  await assert.rejects(readModel({name:"model.obj",size:128},"unknown","y"),/units/);
});

test("Saturn axes are orthonormal and preserve a right-handed frame", () => {
  const [x,y,z] = saturnAxes();
  for (const a of [x,y,z]) close(Math.hypot(...a),1,1e-12);
  assert(y[2]>.99 && y[1]>0);
  for (let i=0; i<3; i++) {
    const a = (i+1)%3, b = (i+2)%3;
    close(x[a]*y[b]-x[b]*y[a],z[i],1e-12);
  }
});

test("Horizons samples agree with playback and exported ring-plane crossings", () => {
  assert.equal(journey.n,21088);
  assert.equal(journey.duration,(journey.n-1)*600);
  assert.equal(journey.crossings.length,22);
  assert.equal(dateAt(0,true),"22 APR 00:00");
  assert.equal(dateAt(journey.duration,true),"15 SEP 10:30");
  for (let i=0; i<journey.n; i+=37) {
    const s = journey.at(i*600);
    close(s.radius,journey.range[i]);
    close(s.speed,journey.speed[i]);
  }
  close(journey.at(journey.duration).radius,journey.range.at(-1));
  const rows = crossingsCSV(journey).trim().split("\r\n");
  assert.equal(rows.length,23);
  assert.match(rows[0],/estimated_tdb,radius_km,speed_km_s/);
  for (const [i,s] of journey.crossings.entries()) {
    close(s.y,0,.0002);
    assert(s.vy<0 && s.radius>60000 && s.radius<RINGS[0][0]);
    assert(journey.at(s.time-1).y>0 && journey.at(s.time+1).y<0);
    assert.equal(journey.nearest(s.time),i);
    if (i) assert(journey.crossings[i-1].time<s.time);
    const fields = rows[i+1].split(",");
    assert.equal(fields.length,10);
    assert.equal(+fields[0],i+1);
    assert.equal(fields[1],calendarAt(s.time).toISOString().slice(0,19));
    close(+fields[2],s.radius,.051);
    close(+fields[3],s.speed,.000051);
    close(Math.hypot(...fields.slice(4,7)),s.radius,.1);
    close(Math.hypot(...fields.slice(7)),s.speed,.0001);
  }
  assert.equal(rows[1].split(",")[1],"2017-04-26T09:01:29");
  assert.equal(rows[12].split(",")[1],"2017-07-06T09:32:39");
  assert.equal(rows[22].split(",")[1],"2017-09-09T00:06:35");
  close(journey.crossings[11].radius,64161.944,.01);
  assert.throws(() => trajectory(new ArrayBuffer(48),kernel),/Incomplete/);
  assert.throws(() => trajectory(new ArrayBuffer(21088*24),kernel),/Unexpected/);
});

test("motion controls use the correct time window and never move the model for turntable", () => {
  const state = {mesh:null,mission:journey,pass:11};
  for (const motion of ["flight","approach"]) for (const t of [0,.2,.5,1]) {
    seek(state,motion,t);
    close(valueAt(state,motion),t);
    if (motion==="approach") close(state.time-journey.crossings[11].time,(t-.5)*7200);
  }
  const iris = defaultState(SUBJECTS.iris,lens);
  for (const [motion] of motions(iris)) {
    const before = iris.time;
    seek(iris,motion,.625);
    close(valueAt(iris,motion),.625);
    if (motion==="turn") assert.equal(iris.time,before);
    if (motion==="slice") assert.equal(iris.axis,0);
  }
  const s = defaultState(SUBJECTS.cassini,cassini);
  assert.equal(motions(s)[0][0],"turn");
});

test("shared measurements restore the correct parts and never serialize a local file", () => {
  const make = () => defaultState(SUBJECTS.perseverance,rover);
  const s = make();
  const origin = "https://example.org/?reduced=1&unrelated=skip#path";
  applyLink(s,new URLSearchParams("mode=0&part=13&pin=189287,0.04160122,0.62047461&pin=130411,0.24735525,0.30296949&time=6.25&axis=2&cut=.72&palette=ivory&style=xray&spread=.15"));
  assert.deepEqual(s.pins.map(p => p.part),[0,12]);
  assert.equal(s.selected,12);
  pose(rover,s.time,s.separate);
  const link = new URL(viewLink(origin,s,"deploy"));
  assert.equal(link.searchParams.get("reduced"),"1");
  assert.equal(link.searchParams.has("unrelated"),false);
  assert.equal(link.hash,"");
  const restored = make();
  applyLink(restored,link.searchParams);
  assert.deepEqual(restored.pins,s.pins);
  assert(restored.measuring);
  close(measurement(restored,kernel).distance,measurement(s,kernel).distance);
  assert.equal(restored.axis,2);
  close(restored.position,.72);
  assert.equal(restored.palette,"ivory");
  assert.equal(restored.style,"xray");
  assert.equal(viewLink(origin,{subject:{id:"local"}},"turn"),null);
  for (const pin of ["1.5,0,0","1,.8,.5","-1,0,0","1,NaN,0","1,0,","199521,0,0"]) {
    const bad = make();
    applyLink(bad,new URLSearchParams("pin=1,0,0&pin="+pin+"&palette=toString&zoom=99999"));
    assert.deepEqual(bad.pins,[]);
    assert.equal(bad.measuring,false);
    assert.equal(bad.palette,"carbon");
    assert.equal(bad.view.zoom,15);
  }
});

test("wheel zoom preserves the surface under the pointer with unequal margins", () => {
  const view = {az:36,el:14,dx:.07,dy:-.16,zoom:1};
  const port = rect(18,18,678,469);
  const target = rect(74,99,566,330);
  const before = frame(cassini,port,target,view);
  const point = [1.5,.25,-1];
  const [x,y] = before.project(point);
  zoom(view,port,1.7,x,y,before.center);
  const [a,b] = frame(cassini,port,target,view).project(point);
  close(a,x); close(b,y);
});

test("the optional movie module writes AVC metadata and the exact sample offset", () => {
  const film = new WebAssembly.Module(readFileSync(path("film.wasm")));
  assert.deepEqual(WebAssembly.Module.imports(film),[]);
  const instance = new WebAssembly.Instance(film).exports;
  const record = new Uint8Array([1,66,0,40,255,225,0,1,103,1,0,1,104]);
  const sizes = [2057,765,987,1234,506], keys = [1,4];
  const b = Buffer.from(movieHeader(instance,1920,1080,30,record,sizes,keys));
  assert.equal(b.toString("ascii",4,8),"ftyp");
  assert.equal(b.toString("ascii",b.length-4),"mdat");
  assert.equal(b.readUInt32BE(b.length-8),sizes.reduce((a,n) => a+n,8));
  assert.equal(b.readUInt32BE(b.indexOf("stco")+12),b.length);
  const sync = b.indexOf("stss"), config = b.indexOf("avcC");
  assert(sync>0 && config>0);
  assert.equal(b.readUInt32BE(sync+8),2);
  assert.equal(b.readUInt32BE(sync+16),4);
  assert.deepEqual(b.subarray(config+4,config+4+record.length),Buffer.from(record));
  assert.throws(() => movieHeader(instance,1920,1080,30,record,sizes,[2]));
});

test("movie sampling is deterministic and keeps the editor pose intact", () => {
  const s = defaultState(SUBJECTS.iris,lens);
  s.view.az = -35;
  s.separate = .2;
  const camera = {...s.view};
  const first = filmFrame(s,"study",0,240), middle = filmFrame(s,"study",120,240);
  close(first.separate,s.separate); close(first.view.az,s.view.az);
  close(middle.separate,.76); close(middle.time,8);
  close(middle.view.az,145);
  assert.equal(filmFrame(s,"aperture",120,240).time,8);
  assert.equal(filmFrame(s,"turn",239,240).view.az,-36.5);
  const planet = {...s,mesh:null,mission:journey,time:journey.crossings[12].time,
    view:{...s.view,focus:"planet"}};
  close(filmFrame(planet,"study",0,120).time,planet.time-2100);
  close(filmFrame(planet,"study",119,120).time,planet.time+2100);
  assert.deepEqual(s.view,camera);
  assert.equal(s.separate,.2);
});
