// node --test scripts/check_history_studio.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {sceneAddress,sentinel,powell,exampleWindow,attribution} from "../docs/web_history_studio/cogs.js";
import {RangeSource} from "../docs/web_map_studio/pmtiles.js";
import {bridge,chronological} from "../docs/web_history_studio/change.js";
import {decodeDome} from "../docs/web_history_studio/dome.js";
import {section} from "../docs/web_history_studio/data/section.js";
import {decodeSnow,qualityMask,snowAt,snowCounts} from "../docs/web_history_studio/satellite.js";
import {surfaceMesh} from "../docs/web_history_studio/mesh.js";
import {replay} from "../docs/web_history_studio/replay.js";
import {bounds,buildSeries,compatible,dateHint,gridLimit,indexSources,reference,register} from "../docs/web_history_studio/registration.js";
import {geotiff,difference,report,historyCSV,sectionCSV} from "../docs/web_history_studio/report.js";
import {comparePlans,demonstration,exampleProject,indexProjects,revisions,selected} from "../docs/web_history_studio/revisions.js";
import {place,selectLevel,stepSite} from "../docs/web_history_studio/site.js";
import {geometry,level,project} from "../docs/web_blueprint_studio/geometry.js";
import {pack} from "../docs/web_blueprint_studio/project.js";
import {fixture} from "../docs/web_blueprint_studio/fixtures.js";
import {writeTiff} from "../docs/web_map_studio/geotiff-export.js";
import {openTiff} from "../docs/web_map_studio/geotiff.js";
import {SurveySource} from "../docs/web_map_studio/survey-bytes.js";

const file=path=>readFileSync(new URL("../docs/"+path,import.meta.url));
const sample=name=>file("web_history_studio/data/"+name);
const decode=name=>[JSON.parse(sample(name+".json")),sample(name+".bin")];
const instance=path=>{
  const module=new WebAssembly.Module(file(path));
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  return new WebAssembly.Instance(module).exports;
};
const clock=bridge(instance("web_map_studio/atlas_time.wasm"));
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol, a+" != "+b);
const state=(data,a,b,result,x=0,y=0)=>({data,a,b,result,x,y,view:"change",threshold:result.threshold});

test("calendar precision, leap centuries, partial dates and overlap",()=>{
  const days=clock.period;
  assert.deepEqual(days("0001-01-01"),{first:1,last:1});
  assert.equal(days("9999-12-31").last,3652059);
  assert.equal(days("2000-02").last,days("2000-02-29").first);
  assert.equal(days("1900-02").last,days("1900-02-28").first);
  for(const date of ["2024-02-00","20240501","2023-02-29","2022-01-32","0000-01","1900-02-29","01-01","2024-13",null])
    assert.throws(()=>days(date));
  const ordered=chronological([{date:"2007-07-05"},{date:"2000-09"}],clock);
  const [a,b]=ordered;
  assert.equal(b.first-a.last,2469);
  assert.equal(b.last-a.first,2498);
  for(const second of ["2000-09","2000-09-01","2000-09-30"])
    assert.throws(()=>chronological([a,{date:second}],clock),/overlapping/);
  assert.equal(dateHint("flight_2024_02_29_UTM.tif"),"2024-02-29");
  assert.equal(dateHint("20240229.tif"),"2024-02-29");
  assert.equal(dateHint("old-2000-09.tif"),"2000-09");
  assert.equal(dateHint("2024-01_2024-02.tif"),"");
  assert.equal(dateHint("utm10.tif"),"");
});

// Independent reference. Clip each triangle as a polygon against a
// horizontal plane, then integrate a triangle fan. Equal-height faces
// contribute only if they are strictly beyond the threshold.
function above(heights,limit){
  const input=[[0,0,heights[0]],[1,0,heights[1]],[0,1,heights[2]]],out=[];
  for(let i=0;i<3;i++){
    const a=input[i],b=input[(i+1)%3];
    if(a[2]>limit)out.push(a);
    if((a[2]>limit)!==(b[2]>limit)){
      const t=(limit-a[2])/(b[2]-a[2]);
      out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),limit]);
    }
  }
  let area=0,volume=0;
  for(let i=2;i<out.length;i++){
    const [a,b,c]=[out[0],out[i-1],out[i]];
    const size=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))*.5;
    area+=size;volume+=size*(a[2]+b[2]+c[2])/3;
  }
  return {area,volume};
}

test("triangular volume and strict area agree with independent clipping, including ties and holes",()=>{
  const f=new Float32Array(4),z=new Float32Array(4);
  const grid={kind:"surface",n:2,step:1.5,frames:[{z:f},{z}]};
  let seed=814;
  const levels=[-3,-1,-.5,0,.5,1,3,NaN];
  for(let pass=0;pass<420;pass++){
    for(let i=0;i<4;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      z[i]=pass<levels.length?levels[pass]:levels[seed>>>29];
    }
    const band=[0,.5,1,2,3][pass%5],r=clock.compare(grid,0,1,band);
    const expected={measured:0,rise:0,fall:0,gain:0,loss:0};
    for(const t of [[z[0],z[1],z[2]],[z[3],z[1],z[2]]]){
      if(!t.every(Number.isFinite))continue;
      const reversed=t.map(v=>-v);
      expected.measured+=.5;
      expected.rise+=above(t,band).area;
      expected.fall+=above(reversed,band).area;
      expected.gain+=above(t,0).volume;
      expected.loss+=above(reversed,0).volume;
    }
    for(const [key,value] of Object.entries(expected))near(r[key],2.25*value);
    assert.deepEqual(r.diff,z);
    if(!expected.measured)assert.equal(r.net,null);
    else near(r.net,2.25*(expected.gain-expected.loss));
  }
  assert.throws(()=>clock.compare(grid,0,1,-.01));
  assert.throws(()=>clock.compare({...grid,step:0},0,1,0));
  assert.throws(()=>clock.compare({...grid,n:3},0,1,0));
});

test("display distance respects full opacity and does not alias the next field",()=>{
  const data={kind:"image",n:2,frames:[
    {rgba:Uint8Array.of(7,7,7,255, 0,0,0,255, 1,2,3,254, 0,0,0,255)},
    {rgba:Uint8Array.of(8,8,8,255, 3,4,0,255, 1,2,3,255, 1,1,1,0)}
  ]};
  const result=clock.compare(data,0,1,1);
  assert.equal(result.measured,2);assert.equal(result.changed,1);
  near(result.mean,(1+Math.sqrt(25/3))/2);
  assert.deepEqual(result.diff,Float32Array.of(1,Math.sqrt(25/3),NaN,NaN));
  assert.equal(clock.compare(data,0,0,0).changed,0);
  assert.equal(result.diff[0],1);
  assert.throws(()=>clock.compare(data,0,1,256));
  const empty={rgba:new Uint8Array(16)};
  const none=clock.compare({...data,frames:[empty,empty]},0,1,0);
  assert.equal(none.mean,null);assert.equal(none.coverage,0);
  clock.dispose();
});

test("the section, terrain, dates and coverage come from the same 27 USGS observations",async()=>{
  const [meta,packed]=decode("dome");
  const data=await decodeDome(meta,packed);
  data.frames=chronological(data.frames,clock);
  const {frames,n}=data;
  assert.equal(frames.length,27);
  assert.equal(frames[0].spacing,10);
  assert.equal(frames.at(-1).date,"2007-07-05");
  for(const [i,frame] of frames.entries()){
    assert.equal(frame.date,section[i].date);
    assert.equal(frame.z.length,481*481);
    assert.equal(frame.z.reduce((total,h)=>total+Number.isFinite(h),0),meta.frames[i].valid);
    for(const [j,height] of section[i].z.entries()){
      const z=frame.z[264*n+5*j];
      if(height==null)assert.ok(Number.isNaN(z));else near(height,z,.00013);
    }
  }
  const pair=clock.compare(data,0,26,5),single=clock.compare(data,0,26,600);
  assert.equal(pair.extent,960**2);
  assert.equal(pair.nodes,213413);
  assert.equal(pair.measured,849964);
  near(pair.net,73219992.666,.001);
  near(pair.diff[264*n+179],193.43,.0001);
  assert.equal(single.net,pair.net);assert.equal(single.rise,0);assert.equal(single.fall,0);
  const snap=state(data,0,26,pair,...data.mark),summary=report(snap);
  assert.equal(summary.probe.north_m,5116072);
  assert.equal(summary.acquisitions.length,27);
  assert.equal(summary.common_m2,pair.measured);
  assert.equal(historyCSV(snap).trim().split("\r\n").length,28);
  assert.equal(sectionCSV(snap).trim().split("\r\n").length,482);
  const copy=structuredClone(meta);
  copy.frames[0].valid--;
  await assert.rejects(()=>decodeDome(copy,packed),/coverage/);
});

test("all seven Sentinel dates, paired mask counts and classifications agree with the exported fields",async()=>{
  const [meta,packed]=decode("snow");
  assert.equal(gunzipSync(packed).length,7*4*768*768);
  const data=await decodeSnow(meta,packed);
  data.frames=chronological(data.frames,clock);
  assert.equal(data.frames.length,7);
  for(const f of data.frames){
    assert.equal(f.date,f.utc.slice(0,10));assert.ok(f.source.endsWith("/"+f.id));
    assert.deepEqual([...new Set(f.codes)].filter(n=>![0,2,4,5,6,7,11].includes(n)),[]);
    assert.equal(f.rgba.filter((v,i)=>i%4===3&&v===255).length,f.valid);
  }
  const strict=qualityMask(data,true),cache=replay(clock);
  assert.equal(qualityMask(strict,false),data);
  for(const [series,a,b,count,above,gain,loss,both] of [
    [data,0,5,578035,554915,0,543343,14252],
    [strict,0,5,507089,493336,0,489164,14252],
    [data,2,6,589804,451868,219360,31314,230984],
    [strict,2,6,499992,383682,214405,1075,230984]
  ]){
    const r=cache.compare(series,a,b,32);
    assert.equal(cache.compare(series,a,b,32),r);
    assert.equal(r.measured,count);assert.equal(r.changed,above);
    assert.deepEqual(r.snow,{common:count,gain,loss,stable:both});
    const s=state(series,a,b,r,...series.mark);
    s.classification=true;
    const result=report(s);
    assert.equal(result.snow.probe,a===0?"Lost":"Gained");
    assert.equal(result.snow.mask,series.strict?"strict":"standard");
    const {values,measurement}=difference(s);
    assert.deepEqual(measurement,{name:"snow_ice_class_change",unit:"1"});
    const totals=[0,0,0,0];
    for(const v of values)totals[Number.isFinite(v)?v+1:3]++;
    assert.deepEqual(totals,[loss,count-loss-gain,gain,768*768-count]);
    s.classification=false;
    assert.equal(difference(s).values,r.diff);
    const tiff=geotiff(s);
    await assert.rejects(()=>readHeader(tiff),/analysis/);
  }
  const gap=state(strict,2,6,cache.compare(strict,2,6,32),365,434);
  assert.equal(snowAt(gap),"No pair");
  assert.equal(snowAt({...gap,data}),"Lost");
  assert.throws(()=>snowCounts([11],[2,11]));
  cache.reset();cache.stop();
});

test("surface mesh splits on the measured diagonal and never fills holes or uses skirts for volume",()=>{
  const n=3,z=Float32Array.of(1,1,NaN, 1,1,1, 1,1,1),frame={z};
  const {indices,attrs,lines}=surfaceMesh({n,zero:0,step:1},frame,z);
  assert.equal(indices.length,18);
  assert.deepEqual([...indices.slice(0,6)],[0,3,1,1,3,4]);
  assert.ok(!indices.includes(2));
  assert.equal(attrs[2*6+5],0);
  assert.equal(lines.length%36,0);
  const r=clock.compare({kind:"surface",n,step:1,frames:[frame,frame]},0,1,0);
  assert.equal(r.measured,indices.length/6);
});

const origin=[500000,1,0,5100000,0,-1];
const ref={n:2,west:500000.5,north:5099999.5,step:1};
const tile={width:2,height:2,transform:origin,epsg:32610,values:Float32Array.of(1,2,3,4)};

test("registration handles skew, rotations, boundaries, feet and invalid neighbours",()=>{
  assert.deepEqual(bounds(tile,ref),[0,0,2,2]);
  assert.deepEqual(register(tile,ref,9001).z,tile.values);
  const rotated={...tile,transform:[500000,0,1,5100000,-1,0]};
  assert.deepEqual(register(rotated,ref,9001).z,Float32Array.of(1,3,2,4));
  const skew={...tile,transform:[500000,1,.25,5100000,0,-1]};
  const shifted=register(skew,ref,9001);
  assert.equal(shifted.valid,2);
  near(shifted.z[1],1.875);near(shifted.z[3],3.625);
  const mid={...ref,step:.5,west:500001,north:5099999};
  near(register(tile,mid,9002).z[0],2.5*.3048);
  near(register(tile,mid,9003).z[0],2.5*1200/3937);
  assert.throws(()=>register(tile,mid,0),/units/);
  const gap=register({...tile,values:Float32Array.of(NaN,2,3,4)},mid,9001);
  assert.ok(Number.isNaN(gap.z[0]));assert.equal(gap.valid,3);
  assert.equal(register(tile,{...ref,west:500000.49},9001).valid,2);
  assert.equal(register(tile,{...ref,west:500000.49999999},9001).valid,4);
  assert.throws(()=>bounds(tile,{...ref,west:400002}),/cover/);
  const rgba=Uint8Array.of(1,2,3,255, 4,5,6,255, 7,8,9,0, 10,11,12,254);
  const result=register({...tile,values:undefined,rgba},ref,0);
  assert.equal(result.valid,2);
  assert.deepEqual([...result.rgba],[1,2,3,255,4,5,6,255,0,0,0,0,0,0,0,0]);
});

const readHeader=async file=>openTiff(await new SurveySource(file).open(),{bandInfo:true});
const survey=(date,options={})=>new File([writeTiff({...tile,...options})],"private_"+date+".tif");
const opts={ref:0,x:0,y:0,n:2};

test("GeoTIFF round trip preserves the reference window, date order, datum and gap in a height field",async()=>{
  const sheets=await indexSources([survey("2025-03-01",{vertical:5703,values:Float32Array.of(NaN,4,5,6)}),
    survey("2024-11",{vertical:5703})]);
  const data=await buildSeries(sheets,{...opts,epoch:2010.5,credit:" =SUM(1+2)"},clock);
  assert.equal(data.vertical,5703);assert.equal(data.refDate,"2025-03-01");
  assert.equal(data.frames[0].date,"2024-11");
  const result=clock.compare(data,0,1,1);
  assert.equal(result.nodes,3);assert.equal(result.measured,.5);near(result.net,1);
  const s=state(data,0,1,result),r=report(s);
  assert.equal(r.probe_delta_m,null);
  assert.equal(r.grid.coordinate_epoch,2010.5);
  assert.deepEqual(r.grid.transform,origin);
  assert.doesNotMatch(JSON.stringify(r),/private_|\.tif/);
  assert.match(historyCSV(s),/"'=SUM\(1\+2\)"/);
  const out=await readHeader(geotiff(s,1));
  assert.equal(out.vertical,5703);
  assert.equal(out.verticalUnit,9001);
  assert.deepEqual(out.transform,origin);
  await assert.rejects(()=>readHeader(geotiff(s)),/analysis/);
  const files=[0,1].map(i=>new File([geotiff(s,i)],data.frames[i].date+".tif"));
  const round=await buildSeries(await indexSources(files),opts,clock);
  assert.deepEqual(round.frames[1].z,data.frames[1].z);
  assert.equal(round.epoch,null);
});

test("a window needs one north-up reference, one CRS and a documented common height system",async()=>{
  const sheets=await indexSources([survey("2025-01-01"),survey("2025-01-02")]);
  const meta=sheets[1].meta;
  const other=patch=>[sheets[0],{...sheets[1],meta:{...meta,...patch}}];
  assert.equal(compatible(sheets).missing,true);
  assert.throws(()=>compatible(other({epsg:32611})),/horizontal/);
  assert.throws(()=>compatible(other({epsg:4326})),/UTM/);
  assert.throws(()=>compatible(other({dem:false})),/colour/);
  assert.throws(()=>compatible(other({verticalUnit:9999})),/metres/);
  assert.throws(()=>compatible([{meta:{...meta,vertical:5703}},{meta:{...meta,vertical:3855}}]),/Vertical/);
  assert.throws(()=>reference(sheets,{...opts,x:1}),/square/);
  assert.equal(gridLimit({...meta,width:3000,height:3000},32),512);
  assert.equal(gridLimit({...meta,width:3000,height:3000},2),1025);
  assert.equal(gridLimit({...meta,transform:[500000,1,.01,5100000,0,-1]},2),0);
  await assert.rejects(()=>buildSeries(sheets,opts,clock),/datum/);
  await assert.rejects(()=>buildSeries(sheets,{...opts,confirm:true,epoch:Infinity},clock),/epoch/);
  await assert.rejects(()=>buildSeries(other({transform:[510000,1,0,5100000,0,-1]}),{...opts,confirm:true},clock),/cover/);
  await assert.rejects(()=>buildSeries([sheets[0],sheets[0]],{...opts,confirm:true},clock),/overlapping/);
  await assert.rejects(()=>indexSources([]),/between/);
  await assert.rejects(()=>indexSources([new File(["bad"],"bad.tif"),survey("2001-01")]));
  const aborted=AbortSignal.abort();
  await assert.rejects(()=>indexSources([survey("2000-01"),survey("2001-01")],aborted),{name:"AbortError"});
  await assert.rejects(()=>indexSources(["http://example.com/foo.tif","http://example.com/bar.tif"]),/HTTPS/);
});

// Alternate GDAL metadata from GIS writers, retaining a valid TIFF and
// the pixel contents. All offsets below are from our little-endian encoder.
async function withMetadata(xml,date="2024-02-11",vertical){
  const src=new Uint8Array(await survey(date,{vertical}).arrayBuffer());
  const view=new DataView(src.buffer),start=view.getUint32(4,true);
  for(let i=0;i<view.getUint16(start,true);i++){
    const tag=start+2+i*12;
    if(view.getUint16(tag,true)!==42112)continue;
    const text=new TextEncoder().encode(xml+"\0");
    view.setUint32(tag+4,text.length,true);
    view.setUint32(tag+8,src.length,true);
    return new File([src,text],date+".tif");
  }
  assert.fail("Missing GDAL metadata");
}

test("GDAL scale and offset apply before height units and only on opted-in elevation reads",async()=>{
  const xml='<GDALMetadata><Item sample="0" name="SCALE" role="scale">2.5</Item>'+
    '<Item name="OFFSET" sample="0">-1</Item><Item name="UNITTYPE" sample="0">ft</Item></GDALMetadata>';
  const scaled=await withMetadata(xml);
  const sheets=await indexSources([scaled,survey("2024-02-12")]);
  const data=await buildSeries(sheets,{...opts,confirm:true},clock);
  assert.equal(data.frames[0].sourceUnit,9002);
  near(data.frames[0].z[0],1.5*.3048);near(data.frames[0].z[3],9*.3048);
  await assert.rejects(async()=>readHeader(await withMetadata(xml,"2024-02-11",5703)),/Conflicting/);
  for(const invalid of [xml.replace("2.5","0"),xml.replace("-1","inf"),xml.replace("ft","yard"),
    xml.replace("OFFSET","SCALE"),"<!DOCTYPE test>",xml+" ".repeat(65536)])
    await assert.rejects(async()=>readHeader(await withMetadata(invalid)));
  const base=await openTiff(await new SurveySource(scaled).open());
  assert.equal(base.band,undefined);
});

test("opaque RGB pairs are sampled against a stable reference even if two later scenes never overlap",async()=>{
  const picture=(date,mask)=>survey(date,{values:undefined,rgba:Uint8Array.from(mask.flatMap(a=>[9,12,20,a]))});
  const files=[picture("2024-04-01",[255,255,0,0]),picture("2024-05-02",[255,255,255,255]),
    picture("2024-06-13",[0,0,255,255])];
  const sheets=await indexSources(files);
  const series=await buildSeries(sheets,{...opts,ref:1},clock);
  assert.deepEqual(series.start,[0,1]);
  assert.equal(series.kind,"image");
  const r=clock.compare(series,0,2,0);
  assert.equal(r.measured,0);assert.equal(r.mean,null);
  const s=state(series,0,2,r);
  assert.ok(report(s).acquisitions[2].probe.rgb===null);
  const output=await readHeader(geotiff(s,2));
  assert.equal(output.dem,false);
  await assert.rejects(()=>buildSeries(sheets,opts,clock),/shared/);
});

const plans=()=>geometry(instance("web_blueprint_studio/atlas_plans.wasm"));
const projectFile=(doc,date)=>new File([pack(doc)],"private_"+date+".blueprint.json");
const buildPlans=(files,confirm=true)=>revisions(indexProjects(files),{title:"",credit:"",confirm},clock,
  new AbortController().signal,undefined,plans());

function floorPlan(){
  const doc=project();
  const f=doc.levels[0];
  f.layers=[{name:"Frame",role:"frame",visible:false}];
  f.strokes=[{role:"frame",layer:"Frame",points:[[0,0],[6,0]]}];
  f.fixtures=[fixture("camera","CAM-1",[1,2]),fixture("door","D-1",[4,0])];
  doc.levels.push(level("Deck",4));
  doc.levels[1].fixtures=[];
  return doc;
}

test("saved Blueprint revisions track the same tag on two levels, a renamed door and changed metadata",async()=>{
  const before=floorPlan(),after=structuredClone(before);
  const camera=after.levels[0].fixtures.shift();
  camera.tag="cam-1";
  camera.zone="=test";
  after.levels[1].fixtures.push(camera);
  after.levels[0].fixtures[0].tag="D-2";
  const later=structuredClone(after);
  later.levels[1].fixtures[0].mount+=.4;
  const files=[projectFile(later,"2026-04"),projectFile(before,"2026-02"),projectFile(after,"2026-03")];
  const series=await buildPlans(files);
  assert.equal(series.frames.length,3);
  assert.equal(series.frames[1].date,"2026-03");
  const changes=comparePlans(series,0,1);
  assert.equal(changes.added,1);assert.equal(changes.removed,1);
  assert.equal(changes.revised,1);assert.equal(changes.same,0);
  assert.equal(comparePlans(series,1,2).revised,1);
  const s=state(series,0,1,changes);
  place(s,"CAM-1");
  assert.equal(s.y,1);assert.equal(selected(s).device.tag,"cam-1");
  selectLevel(s,0);
  place(s,"CAM-1",true);
  assert.equal(s.y,0);assert.equal(selected(s).device.tag,"CAM-1");
  assert.equal(selected(s).status,"Revised");
  stepSite(s,1,0);
  assert.equal(s.y,0);
  const summary=report(s),cameraRow=summary.placements.find(p=>p.status==="Revised");
  assert.equal(cameraRow.earlier.level,"Ground");assert.equal(cameraRow.later.level,"Deck");
  near(cameraRow.later.xyz_m[2]-cameraRow.earlier.xyz_m[2],4);
  assert.match(sectionCSV(s),/"'=test"/);
  assert.doesNotMatch(JSON.stringify(summary),/private_|blueprint\.json/);
  assert.throws(()=>geotiff(s),/local/);
});

test("all 32 membership bits survive line reversal and editor visibility changes",async()=>{
  const files=Array.from({length:32},(_,i)=>{
    const doc=floorPlan();
    doc.levels[0].fixtures=[];
    doc.levels[0].layers[0].visible=i%3===1;
    if(i%2)doc.levels[0].strokes[0].points.reverse();
    if(i===31)doc.levels[0].strokes.push({role:"frame",points:[[0,1],[6,1]]});
    return projectFile(doc,(2000+i)+"-05");
  });
  const series=await buildPlans(files);
  const first=series.frames[0].edges;
  assert.ok(first>0);
  assert.equal(series.frames[31].edges,first*2);
  const masks=new Uint32Array(series.vertices.buffer);
  const membership=new Set();
  for(let i=8;i<masks.length;i+=9)membership.add(masks[i]);
  assert.deepEqual(membership,new Set([0xffffffff,0x80000000]));
  const s=state(series,0,31,comparePlans(series,0,31));
  assert.equal(selected(s).device,null);
  assert.equal(series.track(series.frames[31]),2*first);
  assert.equal(sectionCSV(s).trim().split("\r\n").length,1);
  assert.throws(()=>indexProjects([...files,files[0]]),/2–32/);
});

test("invalid projects, duplicate tags, missing calibration and ambiguous dates fail before display",async()=>{
  const doc=floorPlan(),first=projectFile(doc,"2024-02");
  const other=d=>projectFile(d,"2025-01");
  await assert.rejects(()=>buildPlans([first,other(doc)],false),/Verify/);
  await assert.rejects(()=>buildPlans([first,first]),/overlapping/);
  await assert.rejects(()=>buildPlans([first,new File(["invalid"],"2025-02.json")]),/parse/);
  doc.levels[1].calibrated=false;
  await assert.rejects(()=>buildPlans([first,other(doc)]),/Calibrate/);
  doc.levels[1].calibrated=true;
  doc.levels[1].name="GROUND";
  await assert.rejects(()=>buildPlans([first,other(doc)]),/distinct/);
  doc.levels[1].name="Deck";
  doc.levels[1].fixtures.push(fixture("door","cam-1",[1,3]));
  await assert.rejects(()=>buildPlans([first,other(doc)]),/already in use/);
});

test("the example and the exported station projects give the same equipment and edges",async()=>{
  const series=demonstration(plans());
  assert.equal(series.levels.length,6);
  assert.equal(series.items.length,256);
  assert.equal(series.frames.length,10);
  assert.equal(series.frames.at(-1).edges,51248);
  const saved=await buildPlans([6,9].map(i=>projectFile(exampleProject(i),series.frames[i].date)));
  for(const [i,j] of [[6,0],[9,1]]){
    assert.equal(series.frames[i].edges,saved.frames[j].edges);
    assert.deepEqual([...series.frames[i].items.keys()],[...saved.frames[j].items.keys()]);
  }
  const before=comparePlans(series,6,9),after=comparePlans(saved,0,1);
  assert.equal(before.added,202);
  for(const field of ["added","removed","revised","same"])assert.equal(before[field],after[field]);
  assert.equal(report(state(series,6,9,before)).simulated,true);
  assert.equal(report(state(saved,0,1,after)).simulated,false);
});

test("only explicit Sentinel TCI object paths get scene dates and per-year attribution",()=>{
  const scenes=powell.map(id=>sentinel(sceneAddress(id)));
  assert.deepEqual(scenes.map(s=>s.date),["2023-04-17","2023-06-28","2023-08-05"]);
  assert.equal(sentinel("https://example.com/TCI.tif"),null);
  assert.equal(sentinel(new File(["x"],"TCI.tif")),null);
  assert.throws(()=>sentinel(sceneAddress(powell[0]).replace("TCI","B04")),/true-colour/);
  assert.throws(()=>sentinel(sceneAddress(powell[0])+"?query"),/true-colour/);
  assert.throws(()=>sceneAddress("../other"));
  const sheets=scenes.map(scene=>({scene,meta:{width:10980,height:10980,epsg:32612}}));
  assert.equal(attribution(sheets),"Contains modified Copernicus Sentinel data 2023");
  assert.equal(attribution(sheets,attribution(sheets)),attribution(sheets));
  assert.equal(exampleWindow(sheets).n,1024);
  assert.equal(exampleWindow(sheets.slice(1)),undefined);
});

test("immutable CORS ranges verify HEAD, lengths and version, leaving generic reads strict",async t=>{
  const url=sceneAddress(powell[0]);
  const date="Wed, 13 Dec 2023 07:01:00 GMT";
  let version=date,headLength=32,bodyLength=8,redirected=false,immutable=true,contentRange=null;
  const requests=[];
  t.mock.method(globalThis,"fetch",async(target,options)=>{
    assert.equal(target,url);assert.equal(options.credentials,"omit");
    assert.equal(options.referrerPolicy,"no-referrer");
    const head=options.method==="HEAD";
    requests.push(head?"HEAD":options.headers.Range);
    const headers={"Content-Length":String(head?headLength:bodyLength),
      "Cache-Control":immutable?"public, max-age=31536000, immutable":"public",
      "Last-Modified":head?date:version};
    if(contentRange)headers["Content-Range"]=contentRange;
    const r=new Response(head?null:new Uint8Array(bodyLength),{status:head?200:206,headers});
    Object.defineProperties(r,{url:{value:url},redirected:{value:redirected},type:{value:"cors"}});
    return r;
  });
  const open=()=>new RangeSource(url,null,0,"default",{immutable:true});
  await assert.rejects(()=>new RangeSource(url).read(0,8,true),/Content-Range/);
  assert.deepEqual(requests,["bytes=0-7"]);
  const reader=open();
  assert.equal((await reader.read(0,8,true)).length,8);
  assert.equal(reader.size,32);
  assert.equal((await reader.read(16,8)).length,8);
  assert.deepEqual(requests.slice(1),["bytes=0-7","HEAD","bytes=16-23"]);
  version="Thu, 14 Dec 2023 07:01:00 GMT";
  await assert.rejects(()=>reader.read(8,8),/changed/);
  await assert.rejects(()=>open().read(0,8,true),/verify/);
  version=date;
  headLength=0;await assert.rejects(()=>open().read(0,8,true),/verify/);
  headLength=32;bodyLength=7;await assert.rejects(()=>open().read(0,8,true),/byte count/);
  bodyLength=8;immutable=false;await assert.rejects(()=>open().read(0,8,true),/version/);
  immutable=true;redirected=true;await assert.rejects(()=>open().read(0,8,true),/version/);
  redirected=false;contentRange="bogus";
  await assert.rejects(()=>open().read(0,8,true),/Content-Range/);
});
