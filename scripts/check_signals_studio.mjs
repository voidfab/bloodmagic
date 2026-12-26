// Run with node --test scripts/check_signals_studio.mjs. All inputs are local.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync,gzipSync} from "node:zlib";
import {bridge} from "../docs/web_signals_studio/bridge.js";
import {timestamp,fromCSV,fromUSGS,fromSensorLog,nearestRecord,sample,toCSV,archiveID,MAX_FILE}
  from "../docs/web_signals_studio/observations.js";
import {requestURL,local} from "../docs/web_signals_studio/sources.js";
import {firstUTC,stepMs,flow} from "../docs/web_signals_studio/data/discharge.js";
import {openTerrain} from "../docs/web_signals_studio/terrain.js";
import {projection} from "../docs/web_map_studio/survey.js";
import {writeTiff} from "../docs/web_map_studio/geotiff-export.js";
import {readHeights,towerSite,siteGrid} from "../docs/web_signals_studio/locator.js";
import {timeRange} from "../docs/web_signals_studio/dashboard.js";
import {clockRange,comparison,exactReading,parseTimeLimit,rayToPeak} from "../docs/web_signals_studio/interval.js";
import {timeTicks} from "../docs/web_signals_studio/trace.js";
import {readRadar,bounded,unpack,nearest,probe} from "../docs/web_signals_studio/volume.js";
import {returnsByLevel} from "../docs/web_signals_studio/echoes.js";
import {sectionCSV} from "../docs/web_signals_studio/export.js";

const bytes=path=>readFile(new URL("../docs/"+path,import.meta.url));
const data=path=>bytes("web_signals_studio/data/"+path);
const stream=b=>new Blob([b]).stream();
const {module,instance}=await WebAssembly.instantiate(await bytes("web_map_studio/atlas_signals.wasm"));
const kernel=bridge(instance.exports);
const radar=await readRadar(stream(await data("krtx.bin")));
const site=fromCSV((await data("toutle.csv")).toString()).stations[0];
const none=0xffffffff;
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+" differs from "+b);

test("typed endpoints keep the current UTC date or use a supplied offset",()=>{
  const t=Date.UTC(2023,11,5,22,15);
  assert.equal(parseTimeLimit("22:15",t),t);
  assert.equal(parseTimeLimit("22:15:00.001",t),t+1);
  assert.equal(parseTimeLimit("2023-12-05 22:15:00.345",t),t+345);
  assert.equal(parseTimeLimit("2023-12-06T00:15:00+02:00",t),t);
  assert.equal(parseTimeLimit(" 2024-02-29T14:00Z ",t),Date.UTC(2024,1,29,14));
  for(const invalid of ["","2023-02-29 00:00","24:00","13:60","00:00:00.0001","1:0","NaN"]){
    assert.throws(()=>parseTimeLimit(invalid,t));
  }
});

test("exact endpoint comparison keeps units, missing values and original sample times",()=>{
  const a=Date.UTC(2023,11,5,22,15),b=Date.UTC(2023,11,6,15);
  const [flow,height,turbidity]=site.channels;
  const r=comparison(kernel,flow,a,b);
  assert.deepEqual([r.a.value,r.b.value,r.change,r.low.value,r.high.value,r.count,r.missing,r.gaps],
    [13700,20500,6800,13500,20500,68,0,0]);
  assert.equal(r.high.t,b);
  assert.equal(r.a.quality,"Approved");
  assert.equal(exactReading(flow,a+1),null);
  close(comparison(kernel,height,a,b).change,3.91);
  close(comparison(kernel,turbidity,a,b).change,350);
  assert.deepEqual(rayToPeak(flow,Date.UTC(2023,11,5,22,12,58,377),r.high),[a,b]);
  assert.equal(rayToPeak(flow,site.start-86400000,r.high),null);
  assert.equal(rayToPeak(flow,b,r.high),null);
  const sub=fromCSV(toCSV(site,a,b));
  assert.equal(sub.count,204);
  assert.equal(sub.stations[0].start,a);
  assert.equal(sub.stations[0].end,b);
  assert.equal(sub.stations[0].channels[1].unit,"ft");
});

test("station clock preserves gaps and distinguishes absence from a missing row or a zero",()=>{
  const source=fromCSV("time,station,channel,value,quality,seq\n"+
    "2024-05-28T12:00:00.000Z,S,Current,0,Good,0\n"+
    "2024-05-28T12:00:00.010Z,S,Current,,Bad,1\n"+
    "2024-05-28T12:00:00.320Z,S,Other,3.9,Good,3\n"+
    "2024-05-28T12:00:00.900Z,S,Current,3.9,Good,18446744073709551615\n"+
    "2024-05-28T12:00:01.000Z,S,Current,3.9,Good,4\n").stations[0];
  const {clock,channels}=source,t=clock[0];
  assert.deepEqual(clockRange(clock,t+165,t+950),[t+10,t+900]);
  assert.deepEqual(clockRange(clock,t,t),[t,t+10]);
  assert.deepEqual(clockRange(clock,t+999,t+1100),[t+900,t+1000]);
  assert.equal(clockRange([t],t,t),null);
  const r=comparison(kernel,channels[0],t,t+1000);
  assert.equal(r.a.seq,"0");
  assert.equal(r.change,3.9);
  assert.equal(r.high.seq,"18446744073709551615");
  assert.equal(r.high.t,t+900);
  assert.deepEqual([r.count,r.missing,r.gaps],[3,1,1]);
  assert.equal(comparison(kernel,channels[0],t+10,t+900).change,null);
  assert.equal(comparison(kernel,channels[0],t+320,t+900).a,null);
  assert.equal(comparison(kernel,channels[0],t+10,t+900).a.quality,"Bad");
  const none=comparison(kernel,channels[1],t,t+10);
  assert.deepEqual([none.a,none.b,none.change,none.count,none.low,none.high],[null,null,null,0,null,null]);
});

test("portable Blood module separates freshness, future readings, missing and recordings",()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  assert.equal(kernel.state(false,0,600,600),"Current");
  assert.equal(kernel.state(false,0,601,600),"Stale");
  assert.equal(kernel.state(false,602,601,600),"Future");
  assert.equal(kernel.state(true,602,601,600),"Recorded");
  assert.equal(kernel.state(true,0,601,600),"Recorded");
  assert.equal(kernel.state(false,null,601,600),"Missing");
  assert.throws(()=>kernel.state(false,-1,0,100));
});

// A deliberately simple independent grouping. Store all indices before
// finding extrema and breaks. Production keeps only five words per column.
function reference(ch,start,end,width){
  const groups=Array.from({length:width},()=>[]);
  let count=0,missing=0,gaps=0,low=none,high=none,prev=-1;
  const {times,values:v,gap}=ch;
  for(const [i,t] of times.entries()){
    if(t<start||t>end)continue;
    if(Number.isNaN(v[i])){missing++;continue}
    const bin=end===start?0:Math.min(width-1,Number((t-BigInt(start))*BigInt(width)/BigInt(end-start)));
    const broken=prev!==-1&&(i!==prev+1||t-times[prev]>gap);
    if(broken)gaps++;
    groups[bin].push({i,broken});
    if(!count||v[i]<v[low])low=i;
    if(!count||v[i]>v[high])high=i;
    count++;prev=i;
  }
  const columns=Uint32Array.from(groups.flatMap(group=>{
    if(!group.length)return [none,none,none,none,0];
    const ids=group.map(p=>p.i);
    const lo=ids.reduce((a,b)=>v[a]<=v[b]?a:b),hi=ids.reduce((a,b)=>v[a]>=v[b]?a:b);
    return [ids[0],lo,hi,ids.at(-1),(group[0].broken?1:0)+(group.slice(1).some(p=>p.broken)?2:0)];
  }));
  return {count,missing,gaps,low,high,columns};
}
const series=(t,v,gap=3)=>({times:BigUint64Array.from(t,BigInt),values:Float64Array.from(v),gap});
test("peak envelopes preserve time order, ties and gaps inside and between bins",()=>{
  let state=713;
  const random=max=>(state=(Math.imul(1664525,state)+1013904223)>>>0)%max;
  for(let trial=0;trial<120;trial++){
    let now=1700000000000;
    const t=Array.from({length:random(251)},()=>now+=random(12)+1);
    const v=t.map(()=>random(6)?random(30)-15:NaN);
    const ch=series(t,v,9);
    const start=1700000000000+random(400);
    const end=trial%7?Math.max(start,now-random(50)):start;
    const width=1+random(45);
    assert.deepEqual(kernel.envelope(ch,start,end,width),reference(ch,start,end,width));
  }
  const ch=series([0,1,2,8,9,10],[1,NaN,3,4,NaN,2]);
  const result=kernel.envelope(ch,0,10,2);
  assert.deepEqual([...result.columns],[0,0,2,2,2,3,5,3,5,3]);
  kernel.envelope(site.channels[0],site.start,site.end,16384);
  kernel.release();
  assert.deepEqual(result,reference(ch,0,10,2));
  assert.deepEqual(kernel.envelope(ch,1,1,1),reference(ch,1,1,1));
});

test("interactive interval indices match full scans on dense, irregular and empty records",()=>{
  let seed=419;
  const random=m=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%m;
  for(const n of [0,1,2,127,128,129,255,256,257,673,1024,4123,16386]){
    let tick=1700000000000;
    const t=Array.from({length:n},()=>tick+=1+random(10));
    const v=t.map((_,i)=>i>=256&&i<640||i%233===0?NaN:random(23)-11);
    const ch=series(t,v,n===257?2**32+5:9);
    const idx=kernel.index(ch);
    const check=(a,b)=>{
      const {count,missing,gaps,low,high}=kernel.envelope(ch,a,b,1);
      assert.deepEqual(idx.stats(a,b),{count,missing,gaps,low,high},"n="+n+" ["+a+","+b+"]");
    };
    check(0,tick+100);
    if(n)check(t[0],t[n-1]);
    for(let i=0;i<96;i++){
      const a=1700000000000+random(tick-1700000000000+150);
      const b=1700000000000+random(tick-1700000000000+150);
      check(Math.min(a,b),Math.max(a,b));
    }
    assert.throws(()=>idx.stats(10,0));
    idx.release();idx.release();
    assert.throws(()=>idx.stats(0,10),/closed/);
  }
});

test("the measurement copy survives input edits, other channels and memory growth",()=>{
  const ch=series([0,1,4,7],[5,NaN,7,3]);
  const main=kernel.index(ch);
  const expected={count:3,missing:1,gaps:1,low:3,high:2};
  ch.times.fill(100n);ch.values.fill(0);
  const secondary=kernel.index(site.channels[1]);
  instance.exports.memory.grow(1);
  assert.deepEqual(main.stats(0,7),expected);
  assert.equal(secondary.stats(site.start,site.end).count,673);
  kernel.release();
  assert.deepEqual(main.stats(0,7),expected);
  secondary.release();main.release();
  const size=instance.exports.memory.buffer.byteLength;
  for(let i=0;i<20;i++){
    const idx=kernel.index(site.channels[0]);
    assert.equal(idx.stats(site.start,site.end).count,673);
    idx.release();
  }
  assert.equal(instance.exports.memory.buffer.byteLength,size);
  for(const invalid of [ch,series([1,0],[1,2]),series([0],[Infinity]),series([0,1],[0])]){
    assert.throws(()=>kernel.index(invalid));
  }
});

test("invalid series and reversed or unbounded viewports are rejected",()=>{
  const good=series([0,1],[1,2]);
  for(const ch of [series([1,1],[1,2]),series([1,0],[1,2]),series([0,1],[1,Infinity]),series([0],[1,2])])
    assert.throws(()=>kernel.envelope(ch,0,1,2));
  for(const args of [[1,0,1],[1,2,0],[1,2,16385],[1.5,2,1],[-1,2,1],[1,2,1,-1]])
    assert.throws(()=>kernel.envelope(good,...args));
});

test("Toutle River CSV, mini preview, time cursor and native peak agree on all 673 samples",()=>{
  assert.ok(towerSite(site));
  assert.equal(site.id,archiveID);
  assert.equal(site.clock.length,673);
  assert.equal(site.start,Date.UTC(2023,11,3));
  assert.equal(site.end,Date.UTC(2023,11,10));
  const [ch]=site.channels;
  assert.deepEqual(Array.from(ch.values),flow);
  assert.deepEqual(Array.from(ch.times,Number),flow.map((_,i)=>firstUTC+i*stepMs));
  assert.equal(kernel.envelope(ch,site.start,site.end,1).high,348);
  assert.equal(ch.values[348],20500);
  assert.equal(nearestRecord(ch,site.start-1),0);
  assert.equal(nearestRecord(ch,site.end+1),672);
  assert.equal(nearestRecord(ch,site.start+stepMs*.5),0);
  assert.equal(nearestRecord(ch,site.start+stepMs*.5+1),1);
  assert.deepEqual(site.channels.map(c=>[c.label,c.unit,c.values[281],c.interval,c.latest.quality]),
    [["Discharge","ft³/s",13700,900000,"Approved"],["Gauge height","ft",127.32,900000,"Approved"],
     ["Turbidity","FNU",2290,900000,"Approved"]]);
  assert.deepEqual(fromCSV(toCSV(site)).stations[0],site);
  assert.equal(fromCSV(toCSV(site,site.start,site.start+stepMs)).count,6);
});

test("time windows use elapsed milliseconds across local offsets, leap days and narrow ranges",()=>{
  assert.equal(timestamp("2024-02-29T23:30:00.105-07:00"),Date.UTC(2024,2,1,6,30,0,105));
  assert.equal(timestamp("2024-02-29T23:30Z"),Date.UTC(2024,1,29,23,30));
  for(const s of ["2023-02-29T12:00Z","2020-11-31T12:00Z","2021-07-21T12:00","2021-07-21T12:00:00.2345Z",
    "2020-01-01T24:00Z","2021-07-21T12:00+24:00","1969-12-31T23:00Z",1.1,-1,253402300800000])
    assert.throws(()=>timestamp(s));
  for(const width of [0,1,10,955,60000,3_600_000,28*86400000,8*365*86400000]){
    const start=site.start+7,end=start+width,ticks=timeTicks(start,end,5);
    assert.ok(ticks.length>=1&&ticks.length<=6);
    assert.ok(ticks.every((t,i)=>t>=start&&t<=end&&(!i||t>ticks[i-1])));
  }
  const hour=3600000;
  assert.deepEqual(timeRange(site,site.start,hour),[site.start,site.start+hour]);
  assert.deepEqual(timeRange(site,site.end,hour),[site.end-hour,site.end]);
  assert.deepEqual(timeRange(site,site.start,0),[site.start,site.end]);
});

test("quoted labels, missing values and unsigned sequence numbers survive CSV transfer",()=>{
  const header="time,station,channel,unit,value,quality,latitude,longitude,qualifier,seq";
  const rows=['2023-12-06T01:10Z,"Pier, 1","Door ""B""",m,12.5,Checked,-20,18,,18446744073709551615',
    '2023-12-06T01:09Z,"Pier, 1","Door ""B""",m,,Flagged,-20,18,Offline,0'];
  const s=fromCSV("\ufeff"+[header,...rows].join("\r\n")).stations[0];
  assert.deepEqual(fromCSV(toCSV(s)).stations[0],s);
  assert.equal(s.channels[0].label,'Door "B"');
  const c=s.channels[0];
  assert.equal(sample(c,0).seq,"0");
  assert.equal(sample(c,0).qualifier,"Offline");
  assert.ok(Number.isNaN(c.values[0]));
  assert.equal(sample(c,1).seq,"18446744073709551615");
  const base="time,station,channel,unit,value,latitude,longitude\n2023-12-06T01:10Z,S,C,m,1,1,2\n";
  for(const rest of ["S,C,m,1,1,2","S,C,ft,1,1,2","S,C,m,1,2,2","S,C,m,1,1,","S,C,m,1,91,2",
    "S,C,m,1e500,1,2","S,C,m,NaN,1,2","=2+1,C,m,1,1,2",'S,"open,m,1,1,2']){
    const t=rest==="S,C,m,1,1,2"?"10":"11";
    assert.throws(()=>fromCSV(base+"2023-12-06T01:"+t+"Z,"+rest));
  }
  assert.throws(()=>fromCSV("time,channel,value,value\n0,C,1,2"));
  assert.throws(()=>fromCSV("time,station,channel,value\n"+"x".repeat(65537)));
});

test("sensor bus recordings retain topic, sequence, quality and the original UTC millisecond",async()=>{
  const message={ts_ms:1700000000000,topic:"north/level",value:1.25,quality:.83,seq:"18446744073709551615",unit:"m"};
  const payload=JSON.stringify(message);
  const rows=fromSensorLog(payload.replace('"18446744073709551615"',"18446744073709551615")+"\n"+
    JSON.stringify({...message,ts_ms:message.ts_ms+1,seq:0,quality:undefined}));
  const s=rows.stations[0],ch=s.channels[0];
  assert.equal(s.pos,null);
  assert.deepEqual(sample(ch,0),{t:message.ts_ms,value:1.25,quality:"0.83",qualifier:"",seq:message.seq});
  assert.equal(sample(ch,1).quality,"");
  assert.equal(ch.label,message.topic);
  assert.deepEqual(fromCSV(toCSV(s)).stations[0],s);
  assert.equal((await local(new File([payload],"sensor.ndjson"))).count,1);
  for(const change of [{seq:"18446744073709551616"},{seq:-1},{quality:-1},{quality:1.1},{value:[5]},{value:null},
    {topic:"+"},{topic:"a b"},{topic:"a/".repeat(17)},{topic:"é".repeat(65)},{ts_ms:"1700000000000"}])
    assert.throws(()=>fromSensorLog(JSON.stringify({...message,...change})));
  await assert.rejects(local({size:MAX_FILE+1,name:"test.csv"}),/32 MiB/);
  await assert.rejects(local(new File([Uint8Array.of(255)],"input.csv")));
  await assert.rejects(local(new File(["unreadable"],"input.dat")));
});

function usgsFeature(){
  return {type:"FeatureCollection",numberReturned:1,features:[{type:"Feature",
    geometry:{type:"Point",coordinates:[-122.840833333333,46.335]},
    properties:{monitoring_location_id:archiveID,parameter_code:"00060",unit_of_measure:"ft^3/s",
      statistic_id:"00011",time_series_id:"example",approval_status:"Provisional",qualifier:["A","B"],
      time:"2023-12-05T22:15:00Z",value:"13700"}}]};
}
test("USGS uses bounded read windows and rejects mismatched or incomplete responses",async()=>{
  const u=requestURL("14242580",Date.UTC(2023,11,10,0,0,47),168);
  assert.equal(u.origin,"https://api.waterdata.usgs.gov");
  assert.equal(u.searchParams.get("datetime"),"2023-12-03T00:00:00Z/2023-12-10T00:00:00Z");
  assert.equal(u.searchParams.get("monitoring_location_id"),archiveID);
  assert.equal(u.searchParams.get("limit"),"5000");
  assert.equal(u.searchParams.get("parameter_code"),"00060,00065,63680");
  assert.throws(()=>requestURL("14242580&f=csv"));
  assert.throws(()=>requestURL(archiveID,Date.now(),48));
  const packet=usgsFeature();
  const home=fromUSGS(packet,archiveID).stations[0];
  assert.ok(towerSite(home));
  const obs=sample(home.channels[0],0);
  assert.equal(obs.quality,"Provisional");
  assert.equal(obs.qualifier,"A, B");
  assert.equal(obs.value,13700);
  assert.equal((await local(new File([JSON.stringify(packet)],"recent.geojson"))).connected,undefined);
  assert.throws(()=>fromUSGS(packet,"USGS-99999999"));
  assert.throws(()=>fromUSGS({...packet,numberReturned:2}));
  assert.throws(()=>fromUSGS({...packet,links:[{rel:"next"}]}));
  for(const change of [{statistic_id:"00001"},{parameter_code:"00010"},{unit_of_measure:"m"},{time_series_id:null}]){
    const a=usgsFeature();Object.assign(a.features[0].properties,change);
    assert.throws(()=>fromUSGS(a));
  }
  const partial=usgsFeature();
  partial.features[0].geometry.coordinates=[null,null];
  assert.throws(()=>fromUSGS(partial));
  const another=usgsFeature().features[0];
  Object.assign(another.properties,{time_series_id:"second",time:"2023-12-05T22:30:00Z"});
  assert.throws(()=>fromUSGS({...packet,numberReturned:2,features:[...packet.features,another]}),/one USGS series/);
});

test("3DEP locator only attaches to the reference site with matching coordinates",async()=>{
  const z=await readHeights(stream(await data("tower.bin")));
  assert.equal(z.length,512*512);
  assert.equal(z.reduce((a,b)=>Math.max(a,b)),197);
  close(z[256*512+256],46.3,1e-5);
  assert.ok(!towerSite({...site,pos:null}));
  assert.ok(!towerSite({...site,id:"Elsewhere"}));
  assert.ok(!towerSite({...site,pos:{lat:46.335,lon:-122.84}}));
  await assert.rejects(readHeights(stream(gzipSync("missing"))),/Truncated/);
  await assert.rejects(readHeights(stream(gzipSync(Buffer.alloc(512*512*2+1)))),/limit/);
});

test("KRTX preserves complete gates and packs every finite return once in descending order",()=>{
  assert.equal(radar.station,"KRTX");
  assert.equal(radar.start,Date.parse("2023-12-05T22:12:49.181Z"));
  assert.equal(radar.end,Date.parse("2023-12-05T22:19:47.556Z"));
  assert.equal(radar.slices.length,15);
  let gates=0,valid=0,strong=0;
  for(const s of radar.slices){
    const {offsets,vertices}=returnsByLevel(s);
    gates+=s.codes.length;valid+=vertices.length;strong+=offsets[116];
    const seen=new Uint8Array(s.codes.length);
    let previous=256;
    for(const word of vertices){
      const code=word&255,i=word>>>8;
      if(code>previous||!code||s.codes[i]!==code||seen[i])assert.fail("Invalid packed return "+i);
      previous=code;seen[i]=1;
    }
    let hits=0;
    for(const code of s.codes)if(code)hits++;
    assert.equal(vertices.length,hits);
    for(let i=1;i<=255;i++){
      assert.ok(offsets[i]>=offsets[i+1]);
      if(offsets[i]>offsets[i+1])assert.equal(vertices[offsets[i]-1]&255,i);
    }
  }
  assert.deepEqual([gates,valid,strong],[3353760,2378927,708354]);
});

test("nearest ray wraps north and the Tower Road probe has its own acquisition time",()=>{
  const s=radar.slices[0],tower=radar.points[0];
  for(const deg of [-721.5,-360,-.01,0,90,180,270,359.99,719.9]){
    const arc=a=>Math.abs((((a-deg)%360+540)%360)-180);
    close(arc(s.az[nearest(s,deg)]),Math.min(...s.az.map(arc)));
  }
  const point=probe(kernel,s,tower.b,tower.d);
  assert.equal(point.time,Date.parse("2023-12-05T22:12:58.377Z"));
  assert.equal(point.dbz,24.5);
  close(point.ground,69.61615,1e-5);
  close(point.height,.872701,1e-6);
  assert.equal(nearestRecord(site.channels[0],point.time),281);
  assert.equal(probe(kernel,s,0,0).gate,null);
  assert.equal(probe(kernel,s,0,1000).dbz,null);
  assert.equal(kernel.range(86,0),-1);
  assert.throws(()=>kernel.beam(87,0,.25,5));
  assert.throws(()=>kernel.beam(0,0,.25,4097));
});

test("section export preserves both sides, blanks, gate centres, actual angles and clocks",()=>{
  const b=radar.points[0].b;
  const lines=sectionCSV(kernel,radar,b).trimEnd().split(/\r?\n/);
  assert.match(lines.shift(),/signed_ground_km,above_antenna_km,reflectivity_dBZ/);
  assert.equal(lines.length,15080);
  let row=0,finite=0;
  const radius=6371*4/3;
  for(const sweep of radar.slices){
    for(const side of [-1,1]){
      const i=nearest(sweep,b+(side<0?180:0));
      const tilt=sweep.el[i]*Math.PI/180;
      for(let n=0;n<sweep.cols;n++){
        const [station,id,utc,az,el,gate,km,x,z,dbz]=lines[row++].split(",");
        const j=side<0?sweep.cols-n-1:n, distance=sweep.offset+sweep.step*j;
        const h=Math.sqrt(radius**2+distance**2+2*radius*distance*Math.sin(tilt))-radius;
        const ground=radius*Math.asin(distance*Math.cos(tilt)/(radius+h));
        assert.equal(station,"KRTX");
        assert.equal(+id,sweep.id);
        assert.equal(+gate,j);
        assert.equal(+km,distance);
        assert.equal(+az,sweep.az[i]);
        assert.equal(+el,sweep.el[i]);
        assert.equal(Date.parse(utc),sweep.ms[i]);
        close(+x,side*ground);close(+z,h);
        close(kernel.range(+el,ground),distance);
        const c=sweep.codes[i*sweep.cols+j];
        if(c){assert.equal(dbz,String(c*.5-33));finite++}
        else assert.equal(dbz,"");
      }
    }
  }
  assert.equal(finite,9820);
});

test("radar and streamed sources reject corrupt, inconsistent and over-budget data",async()=>{
  const raw=gunzipSync(await data("krtx.bin"));
  const end=raw.indexOf(10),body=raw.subarray(end+1);
  for(const alter of [
    v=>v.version=2,v=>v.station="broken",v=>v.slices[0].cols=0,v=>v.slices[0].ms[10]=v.end+1,
    v=>v.slices[0].el[0]=99,v=>v.slices[0].az[1]=v.slices[0].az[0],v=>v.slices[0].step=-.25,
    v=>v.slices[0].az.pop(),v=>v.slices[0].id=-1,v=>v.points[0].d=151
  ]){
    const v=JSON.parse(raw.subarray(0,end));
    alter(v);
    assert.throws(()=>unpack(Buffer.concat([Buffer.from(JSON.stringify(v)+"\n"),body])),/Invalid radar/);
  }
  assert.throws(()=>unpack(raw.subarray(0,-1)));
  assert.throws(()=>unpack(Buffer.concat([raw,Buffer.alloc(1)])));
  await assert.rejects(readRadar(stream(raw)));
  await assert.rejects(bounded(stream(raw),32),/limit/);
  const v=await local(new File([await data("krtx.bin")],"test.radar.gz"));
  assert.equal(v.volume.station,"KRTX");
});

test("Boulder Creek registration lines up a second radar and station with no saved landmark",async()=>{
  const kftg=await readRadar(stream(await data("kftg.bin")));
  assert.equal(kftg.station,"KFTG");
  assert.equal(kftg.points.length,0);
  assert.equal(kftg.slices.length,14);
  assert.equal(kftg.slices.reduce((n,s)=>n+s.codes.length,0),3202560);
  const creek=fromCSV((await data("boulder.csv")).toString()).stations[0];
  assert.equal(creek.channels[0].times.length,577);
  assert.equal(creek.channels[0].values[324],8400);
  assert.equal(Number(creek.channels[0].times[324]),Date.UTC(2013,8,13,9));
  const aim=kernel.stationOffset(kftg,creek.pos);
  close(aim.b,298.7558973845473);
  close(aim.d,61.56524967108824);
  const f=probe(kernel,kftg.slices[0],aim.b,aim.d);
  assert.equal(f.dbz,36.5);
  assert.equal(f.time,Date.parse("2013-09-12T04:25:25.166Z"));
  assert.equal(creek.channels[0].values[nearestRecord(creek.channels[0],f.time)],1010);
  const map=siteGrid(creek);
  assert.equal(map.epsg,26913);
  assert.equal(map.step,2);
  const heights=await readHeights(stream(await data(map.file)));
  close(heights[256*512+256],1557.3,.001);
  assert.equal(kernel.stationOffset(kftg,site.pos),null);
  assert.equal(kernel.stationOffset(radar,null),null);
  for(const [x,y,u,v,b,d] of [
    [179.9,65,-179.9,65,89.9093692048402,9.435102277307381],
    [10,89.95,-130,89.42,322.97545550644645,69.15384564328852],
    [-95,40,-95,39,180,111.02504554650874],[-105,40,-105,40.005,0,.5551734031025829],
    [-150,20,-151,19.3,233.709454125543,130.39762958742224]
  ]){
    const s=kernel.stationOffset({lon:x,lat:y},{lon:u,lat:v});
    close(s.b,b);close(s.d,d);
  }
});

test("station terrain uses the raster projection, ignores no-data blocks and keeps edge stations in view",async()=>{
  const proj=projection((await WebAssembly.instantiate(await bytes("web_map_studio/map_atlas_studio.wasm"))).instance.exports);
  const size=1024,values=Float32Array.from({length:size*size},(_,i)=>i%size);
  values[0]=NaN;
  for(const [lon,lat,epsg] of [[-105,40,32613],[151,-34,32756],[-123,47,6339],[-105,40,26913]]){
    const pos={lat,lon},[e,n]=proj.utm(lon,lat,epsg===26913?6342:epsg);
    const file=writeTiff({width:size,height:size,epsg,transform:[e-2,1,0,n+1021,0,-1],values,vertical:5703});
    const grid=await openTerrain(file,pos,proj);
    assert.equal(grid.epsg,epsg);assert.equal(grid.vertical,5703);
    assert.equal(grid.step,2);assert.equal(grid.size,512);
    close(grid.cx,1);close(grid.cy,510.5);
    assert.ok(Number.isNaN(grid.z[0]));
    close(grid.z[1],2.5);close(grid.z.at(-1),1022.5);
    await assert.rejects(openTerrain(file,{lat:lat+.5,lon},proj),/cover|UTM/);
  }
  const tiny={width:32,height:32,epsg:32613,transform:[499984,1,0,4427773,0,-1],vertical:5703};
  const pos={lon:-105,lat:40};
  const holes=writeTiff({...tiny,values:new Float32Array(1024).fill(NaN)});
  await assert.rejects(openTerrain(holes,null,proj),/coordinates/);
  await assert.rejects(openTerrain(holes,pos,proj),/No complete/);
  const image=writeTiff({...tiny,rgba:new Uint8ClampedArray(4096)});
  await assert.rejects(openTerrain(image,pos,proj),/single-band/);
});
