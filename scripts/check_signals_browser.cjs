// node scripts/check_signals_browser.cjs http://127.0.0.1:8080/
// By default USGS is intercepted. SIGNALS_USGS=1 adds a single anonymous read.
// SIGNALS_STRESS=1 adds a 249,999-row import. ATLAS_WEBKIT=1 selects WebKit.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit}=require("playwright-core");
const useWebKit=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const studio=new URL("web_signals_studio/",base);
const read=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const usgs="https://api.waterdata.usgs.gov/**";
const stamp=Date.UTC(2023,11,5,22,15);
const csv="time,station,channel,value,unit,quality,seq\n"+
  "2023-12-05T22:10Z,Pier,Range,0,m,Test,0\n"+
  "2023-12-05T22:15Z,Pier,Range,,m,Test,1\n"+
  "2023-12-05T22:20Z,Pier,Range,3,m,Test,18446744073709551615\n";

async function load(p,params=""){
  await p.goto(studio.href+"?"+params);
  await p.waitForSelector("body[data-ready]");
  await frame(p);
}
async function save(p,type){
  await p.click("#export");
  const [download]=await Promise.all([p.waitForEvent("download"),p.click('[data-type="'+type+'"]')]);
  const result=readFileSync(await download.path());
  assert.ok(result.length>0);
  if(type==="png"){
    assert.equal(result.subarray(1,4).toString(),"PNG");
    assert.equal(result.readUInt32BE(16),3840);
    assert.equal(result.readUInt32BE(20),2160);
    assert.ok(result.length>30000);
  }
  await p.waitForSelector("#files",{state:"hidden"});
  return type==="json"?JSON.parse(result):result.toString("utf8");
}
async function open(p,name,bytes,invalid=false){
  await p.click("#connect");
  await p.setInputFiles("#local",{name,mimeType:"application/octet-stream",buffer:Buffer.from(bytes)});
  await p.waitForFunction(()=>!document.querySelector("#add").open||document.querySelector("#note.error"));
  if(invalid){
    assert.ok(await p.isVisible("#add"));
    assert.ok(await p.innerText("#note"));
    await p.click("#add .close");
  }else assert.equal(await p.isVisible("#add"),false,await p.innerText("#note"));
  await frame(p);
}
async function layouts(p){
  for(const [width,height] of [[320,660],[390,844],[667,375],[940,700],[1024,680],[1280,720],[1600,1000]]){
    await p.setViewportSize({width,height});await frame(p);
    const result=await p.evaluate(()=>{
      const root=document.documentElement;
      const visible=e=>e.clientWidth>0&&e.clientHeight>0;
      const outside=e=>{
        const b=e.getBoundingClientRect();
        return b.width>0&&b.height>0&&(b.left<-.51||b.right>root.clientWidth+.51);
      };
      const canvases=[...document.querySelectorAll("main canvas")].filter(visible);
      return {
        scroll:root.scrollWidth-root.clientWidth,
        outside:[...document.querySelectorAll("button,select,.chart")].filter(outside).map(e=>e.id||e.className),
        charts:canvases.map(e=>[e.id,e.clientWidth,e.clientHeight,e.width,e.height])
      };
    });
    const why=JSON.stringify({width,height,result});
    assert.equal(result.scroll,0,why);assert.deepEqual(result.outside,[],why);
    assert.ok(result.charts.length>0&&result.charts.every(([,w,h,cols,rows])=>w>=120&&h>=35&&cols&&rows),why);
  }
}
async function radar(p){
  await load(p);
  const initial=await read(p);
  assert.equal(initial.radar,"KRTX");
  assert.equal(initial.view,"radar");
  assert.equal(initial.field.dbz,24.5);
  assert.equal(initial.field.time,Date.parse("2023-12-05T22:12:58.377Z"));
  assert.equal(initial.recorded,true);
  assert.equal(initial.t,stamp);
  assert.deepEqual(initial.channels.map(c=>c.value),[13700,127.32,2290]);
  await layouts(p);
  await p.press("#plan","ArrowRight");
  assert.ok(Math.abs((await read(p)).field.theta-initial.field.theta-1)<1e-8);
  await p.press("#slice","ArrowUp");assert.equal((await read(p)).field.k,1);
  await p.click("#landmarks button:first-child");assert.equal((await read(p)).field.k,0);
  await p.selectOption("#channel","2");
  await p.press("#plot","ArrowLeft");assert.equal((await read(p)).t,stamp-900000);
  await p.click("#match");assert.equal((await read(p)).t,stamp);
  assert.equal(await p.innerText("#value"),"2,290");
  await p.selectOption("#channel","0");
  const section=await save(p,"section");
  assert.equal(section.trimEnd().split("\n").length,15081);
  assert.match(section,/2023-12-05T22:12:58\.377Z/);
  assert.equal((await save(p,"json")).field.dbz,24.5);
  assert.equal((await save(p,"csv")).trimEnd().split("\n").length,2020);
  await save(p,"png");
}

async function volume(p){
  await p.click("#volumeView");
  await p.waitForFunction(()=>!document.querySelector("#axes").hidden||document.querySelector("#volumeView").disabled);
  if(await p.isDisabled("#volumeView")){
    assert.ok(await p.isVisible("#plan"));
    assert.ok(useWebKit||process.env.SIGNALS_CANVAS==="1","Chrome test needs WebGL 2 or SIGNALS_CANVAS=1");
    console.log("WebGL 2 unavailable, verified plan fallback");
    return;
  }
  const initial=await read(p);
  await layouts(p);
  await p.press("#axes","ArrowLeft");
  await p.press("#axes","+");
  await p.selectOption("#vertical","4");await p.click("#clipped");
  await p.fill("#floor","31");await frame(p);
  const state=await read(p);
  assert.equal(state.camera.vertical,4);
  assert.equal(state.camera.min,31);
  assert.equal(state.camera.cut,true);
  assert.ok(state.camera.zoom>initial.camera.zoom);
  assert.notEqual(state.camera.yaw,initial.camera.yaw);
  assert.deepEqual(state.field,initial.field);
  assert.deepEqual((await save(p,"json")).camera,state.camera);
  await save(p,"png");
  await p.click("#home");assert.deepEqual((await read(p)).camera,initial.camera);
  const lost=await p.evaluate(()=>{
    const gl=document.querySelector("#cloud").getContext("webgl2");
    const ext=gl.getExtension("WEBGL_lose_context");
    if(!ext)return false;
    window.restore=()=>ext.restoreContext();
    ext.loseContext();return true;
  });
  if(lost){
    await p.waitForFunction(()=>document.querySelector("#volumeView").disabled);
    assert.ok(await p.isVisible("#plan"));
    await frame(p);
    await p.evaluate(()=>window.restore());
    await p.waitForFunction(()=>!document.querySelector("#volumeView").disabled);
    await p.click("#volumeView");await p.waitForSelector("#axes");
    assert.equal((await read(p)).field.dbz,24.5);
  }
  await p.click("#flatView");assert.equal((await read(p)).camera,null);
}
async function comparisons(p){
  await p.setViewportSize({width:1460,height:924});
  await load(p,"view=interval&range=ray-peak");
  const t=Date.UTC(2023,11,6,15);
  const span=()=>p.locator("#intervalRange").evaluate(el=>[el.start,el.end]);
  const cells=i=>p.locator("#compareRows tr").nth(i).locator("td").allTextContents();
  const change=()=>p.locator("#difference").textContent();
  const download=async()=>{
    const [file]=await Promise.all([p.waitForEvent("download"),p.click("#intervalSave")]);
    const raw=readFileSync(await file.path(),"utf8");
    await file.delete();
    return raw;
  };
  assert(await p.isVisible("#interval"));
  assert.deepEqual(await span(),[stamp,t]);
  assert.equal(await change(),"+6,800");
  assert.deepEqual((await cells(0)).slice(1),["13,700","20,500","+6,800","13,500","20,500","68","0","0"]);
  assert.deepEqual((await cells(1)).slice(1,4),["127.32","131.23","+3.91"]);
  assert.match(await p.innerText("#compareTip"),/22:12:58.377/);
  assert.match(await p.innerText("#compareStation"),/TOWER ROAD/);
  await p.click("#startStamp");
  for (const invalid of ["25:63","2024-02-30 10:20","2010-01-01 12:00","2023-12-06 15:00"]) {
    await p.fill("#limitTime",invalid);
    assert(await p.isDisabled("#setLimit"));
    assert(await p.isDisabled("#intervalUse") && await p.isDisabled("#intervalSave"));
    assert.deepEqual(await span(),[stamp,t]);
  }
  await p.keyboard.press("Escape");
  assert(await p.isHidden("#limitEditor") && await p.isVisible("#interval"));
  await p.click("#endStamp");
  await p.fill("#limitTime","14:00");
  assert.match(await p.innerText("#limitHint"),/Exact.*2023-12-06 14:00/);
  await p.locator("#limitTime").press("Enter");await frame(p);
  assert.deepEqual(await span(),[stamp,t-3600000]);
  await p.click("#startStamp");
  await p.fill("#limitTime","2023-12-05T14:22:30.001-08:00");
  assert.equal(await p.innerText("#setLimit"),"Use nearest");
  assert.match(await p.innerText("#limitHint"),/Nearest.*22:30:00/);
  assert.deepEqual(await span(),[stamp,t-3600000]);
  await p.click("#setLimit");await frame(p);
  assert.deepEqual(await span(),[stamp+900000,t-3600000]);
  await p.click("#intervalPeak");await frame(p);
  assert.deepEqual(await span(),[stamp,t]);
  const selected=await download();
  const rows=selected.trim().split(/\r?\n/).slice(1);
  assert.equal(rows.length,204);
  for (const row of rows) {
    const when=Date.parse(row.split(",")[0]);
    assert(when>=stamp && when<=t);
  }
  await p.locator("#compareRows button").nth(1).click();
  await p.locator("#endDial").press("ArrowLeft");await frame(p);
  assert.deepEqual(await span(),[stamp,t-900000]);
  assert.equal(await change(),"+3.67");
  await p.click("#dimDials");await frame(p);
  assert.equal(await p.locator("#startDial").getAttribute("data-render"),"vector");
  await p.locator("#startDial").press("End");await frame(p);
  assert.deepEqual(await span(),[t-1800000,t-900000]);
  await p.click("#intervalReset");await frame(p);
  const r=await p.locator("#intervalRange").boundingBox();
  await p.keyboard.down("Shift");
  await p.mouse.move(r.x+.8*r.width,r.y+.5*r.height);await p.mouse.down();
  await p.mouse.move(r.x+.3*r.width,r.y+.5*r.height,{steps:11});
  await p.mouse.up();await p.keyboard.up("Shift");await frame(p);
  const [a,b]=await span();
  assert(a<b && a%900000===0 && b%900000===0 && a> Date.UTC(2023,11,3));
  for(const [width,height] of [[320,600],[390,844],[860,700],[1024,680],[1440,880]]) {
    await p.setViewportSize({width,height});await frame(p);
    const layout=await p.locator("#interval").evaluate(d=>[d.scrollWidth-d.clientWidth,
      d.getBoundingClientRect().width<=innerWidth+1,d.getBoundingClientRect().height<=innerHeight+1]);
    assert.deepEqual(layout,[0,true,true],"layout "+width+" "+layout);
    if (width<=390) {
      await p.click("#endStamp");
      await p.fill("#limitTime","invalid");
      const fits=await p.locator("#limitEditor").evaluate(form=>{
        const fields=Array.from(form.children);
        const rects=fields.map(n=>n.getBoundingClientRect());
        return fields.every(n=>n.scrollWidth<=n.clientWidth+1) && rects.every((a,i)=>
          rects.slice(i+1).every(b=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top));
      });
      assert(fits,"editor layout at "+width);
      await p.click("#cancelLimit");
      for (const [view,names] of [
        ["range",["Channel","Low","High","Readings"]],
        ["coverage",["Channel","Readings","Missing","Breaks"]],
        ["change",["Channel","Start","End","Change"]]
      ]) {
        await p.click('[data-columns="'+view+'"]');await frame(p);
        assert.deepEqual(await p.locator("#intervalTable th:visible").allTextContents(),names);
        assert(await p.locator("#intervalTable").evaluate(table=>table.scrollWidth<=table.clientWidth));
      }
    }
  }
  await p.click("#intervalUse");
  const s=await read(p);
  assert.equal(s.window.first,a);assert.equal(s.window.last,b);assert.equal(s.t,b);
  await p.click("#measure");await p.waitForSelector("#interval[open]");await frame(p);
  assert.deepEqual(await span(),[a,b]);
  await p.click("#intervalReset");await p.click("#intervalUse");
  assert.equal(await p.getByRole("button",{name:"All",exact:true}).getAttribute("aria-pressed"),"true");
  await open(p,"Interval.csv",selected);
  assert.equal((await read(p)).window.first,stamp);
  assert.equal((await read(p)).window.last,t);
  await p.click("#measure");await p.waitForSelector("#interval[open]");await frame(p);
  assert(await p.isHidden("#intervalPeak"),"An overlapping local clock should not carry an unpaired archive marker.");
  await p.keyboard.press("Escape");

  await open(p,"Gaps.csv",csv+"2023-12-05T22:16Z,Pier,Other,8,V,Test,2\n");
  await p.click("#measure");await p.waitForSelector("#interval[open]");await frame(p);
  assert.deepEqual((await cells(0)).slice(1),["0","3","+3","0","3","2","1","1"]);
  assert.deepEqual((await cells(1)).slice(1,4),["—","—","—"]);
  const saved=await download();
  assert.match(saved,/18446744073709551615/);
  assert.match(saved,/Range,m,,Test/);
  await p.locator("#startDial").press("ArrowRight");await frame(p);
  assert.equal(await change(),"—");
  assert.equal(await p.locator(".endpoint.start .reading-state").textContent(),"Missing");
  await p.locator("#startDial").press("ArrowRight");await frame(p);
  assert.equal(await p.locator(".endpoint.start .reading-state").textContent(),"No record");
  await p.keyboard.press("Escape");
  await open(p,"Subsecond.csv",csv.split("\n")[0]+"\n"+
    [0,1,94,750].map((dt,i)=>[new Date(stamp+dt).toISOString(),"Lab","Lumen",i*2,"lx","Test",i].join(",")).join("\n"));
  await p.click("#measure");await p.waitForSelector("#interval[open]");await frame(p);
  await p.locator("#startDial").press("ArrowRight");await frame(p);
  assert.deepEqual(await span(),[stamp+1,stamp+750]);
  assert.equal(await p.locator("#startDial").getAttribute("aria-valuenow"),String(stamp+1));
  assert.equal(await p.innerText("#elapsed"),"749 ms");
  await p.click("#intervalUse");
  assert.match(await p.innerText("#period"),/22:15:00\.001.*22:15:00\.750/);
  await open(p,"Single.csv",csv.split("\n").slice(0,2).join("\n"));
  assert(await p.isDisabled("#measure"));
  console.log("interval readings, common clock, missing values, two handles, mobile, CSV round trip");
}

async function channels(p){
  await p.click("#full");await p.waitForSelector("#relief");
  const initial=await read(p);
  assert.equal(initial.view,"channels");assert.equal(initial.t,stamp);
  assert.equal(initial.site,"USGS-14242580");
  await layouts(p);
  await p.click('[data-span="3600000"]');
  const w=(await read(p)).window;
  assert.equal(w.last-w.first,3600000);
  await p.click("#prev");assert.equal((await read(p)).t,stamp-900000);
  await p.press("#strips canvas:first-of-type >> nth=0","ArrowRight");
  assert.equal((await read(p)).t,stamp);
  await p.click("#latest");
  assert.equal((await read(p)).t,Date.UTC(2023,11,10));
  await p.evaluate(()=>document.activeElement.blur());
  await p.keyboard.press("Space");
  await p.waitForFunction(()=>document.querySelector("#play").getAttribute("aria-label")==="Pause");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().t>Date.UTC(2023,11,3));
  await p.keyboard.press("Space");
  assert.equal(await p.getAttribute("#play","aria-label"),"Play");
  await p.click('[data-span="0"]');
  await p.fill("#position","348");assert.equal((await read(p)).channels[0].value,20500);
  await p.press("#profile","ArrowLeft");
  await save(p,"png");
  assert.match((await save(p,"json")).sources.terrain,/3DEP/);
}

async function local(p){
  await open(p,"station.csv",csv);
  const s=await read(p);
  assert.equal(s.recorded,true);assert.equal(s.site,"Pier");
  assert.equal(s.channels[0].seq,"18446744073709551615");
  assert.equal(await p.textContent("#breaks"),"1");
  assert.equal(await p.isVisible("#matrix"),true);
  assert.equal(await p.isVisible("#relief"),false);
  await p.click("#prev");assert.equal((await read(p)).channels[0].value,null);
  await save(p,"png");
  const rows=await save(p,"csv");
  assert.match(rows,/\.000Z,Pier,Range,m,,Test/);
  await open(p,"copy.csv",rows);
  assert.deepEqual(await read(p),s);
  await open(p,"broken.csv","time,station,channel,value\nnonsense,S,A,1",true);
  await open(p,"broken.radar.gz","truncated",true);
  assert.deepEqual(await read(p),s);
  await p.click("#radar");
  assert.equal((await read(p)).site,"Pier");
  await p.click("#match");
  assert.equal((await read(p)).t,stamp);
  assert.equal(await p.innerText("#value"),"—");
  const long="Label".repeat(18);
  const wire=[
    {topic:"section/temperature",ts_ms:0,value:11,unit:"°C",seq:"18446744073709551614",quality:1},
    {topic:"section/temperature",ts_ms:1,value:12,unit:"°C",seq:"18446744073709551615",quality:.7},
    {topic:"section/pressure",ts_ms:1,value:1009,unit:"hPa"},
    {topic:"section/humidity",ts_ms:1,value:80,unit:"%"},
    {topic:"section/flow",ts_ms:1,value:0},
    {topic:"section/"+long,station:long,ts_ms:1,value:1e20,unit:long},
  ].map(s=>JSON.stringify(s)).join("\n");
  await open(p,"observations.ndjson",wire);
  assert.equal((await read(p)).channels[0].value,12);
  await p.press("#matrix","ArrowDown");
  assert.match(await p.getAttribute("#matrix","aria-label"),/pressure/);
  await p.click("#pageRight");assert.equal((await read(p)).window.page,2);
  await p.selectOption("#stations","1");assert.equal((await read(p)).site,long);
  await layouts(p);
  await p.selectOption("#stations","0");
  await p.click("#radar");
  assert.equal(await p.isVisible("#unlinked"),true);
  assert.equal((await read(p)).site,null);
  await p.click("#export");assert.equal(await p.isVisible("#csvFile"),false);
  await p.click("#files .close");
  await save(p,"png");
  const binary=readFileSync(join(__dirname,"../docs/web_signals_studio/data/krtx.bin"));
  await open(p,"KRTX.radar.gz",binary);
  const v=await read(p);
  assert.equal(v.sources.radar,"Local Level II");
  assert.equal(v.field.dbz,24.5);assert.equal(v.site,null);
  await p.click("#traces");assert.equal((await read(p)).site,"Sensor bus");
  await p.click("#connect");await p.click("#restore");
  await p.waitForSelector("#add",{state:"hidden"});
  assert.equal((await read(p)).site,"USGS-14242580");
  assert.equal((await read(p)).t,stamp);
}

async function manualRead(p){
  const urls=[];
  let scenario="ok",release,ready;
  const now=Date.now();
  const data=()=>({type:"FeatureCollection",features:[
    ["00060","ft^3/s",3,10],["00065","ft",4,90],["63680","_FNU",null,10]
  ].map(([code,unit,value,minutes])=>({type:"Feature",geometry:{type:"Point",coordinates:[-122,46]},
    properties:{parameter_code:code,statistic_id:"00011",monitoring_location_id:"USGS-14242580",
      unit_of_measure:unit,time:new Date(now-minutes*60000).toISOString(),approval_status:"Provisional",
      time_series_id:code,value}}))});
  await p.route(usgs,async route=>{
    const req=route.request(),url=new URL(req.url());
    urls.push(url);
    assert.equal(req.method(),"GET");
    assert.equal(req.headers().cookie,undefined);
    assert.equal(req.headers().referer,undefined);
    const headers={"access-control-allow-origin":"*"};
    if(scenario==="held"){
      ready();
      await new Promise(r=>release=r);
      return route.fulfill({status:200,headers,json:data()}).catch(()=>{});
    }
    if(scenario==="limited")return route.fulfill({status:429,headers,body:""});
    if(scenario==="offline")return route.abort();
    return route.fulfill({status:200,headers,json:data()});
  });
  await p.click("#connect");
  await p.fill("#siteID","abc");
  await p.click("#read");
  await p.waitForSelector("#note.error");
  assert.equal(urls.length,0);
  await p.click("#tower");await p.selectOption("#hours","6");
  await p.click("#read");await p.waitForSelector("#add",{state:"hidden"});
  const active=await read(p);
  assert.equal(active.recorded,false);
  assert.equal(urls.length,1);
  assert.equal(urls[0].searchParams.get("monitoring_location_id"),"USGS-14242580");
  assert.equal(urls[0].searchParams.get("limit"),"5000");
  const [a,b]=urls[0].searchParams.get("datetime").split("/").map(Date.parse);
  assert.equal(b-a,21600000);
  assert.deepEqual(active.channels.map(ch=>ch.freshness),["Current","Stale","Missing"]);
  assert.equal(active.channels[0].quality,"Provisional");
  assert.ok(await p.isVisible("#refresh"));
  for(const mode of ["limited","offline"]){
    scenario=mode;
    await p.click("#refresh");await p.waitForSelector("#note.error");
    assert.match(await p.textContent("#note"),mode==="limited"?/limit/:/reach|unavailable|failed/i);
    await p.click("#add .close");
    assert.deepEqual(await read(p),active);
  }
  scenario="held";
  const pending=new Promise(r=>ready=r);
  await p.click("#refresh");await pending;
  await p.click("#add .close");
  await open(p,"selected.csv",csv);release();await frame(p);
  assert.equal((await read(p)).site,"Pier");
  assert.equal(urls.length,4);
  await p.unroute(usgs);
}

async function recovery(browser,errors){
  const p=await browser.newPage();
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){
      return args[0]==="webgl2"?null:original.apply(this,args);
    };
  });
  const gauges="**/data/toutle.csv",volume="**/data/krtx.bin";
  await p.route(gauges,r=>r.abort());await load(p,"view=volume");
  assert.ok(await p.isVisible("#plan"));
  assert.ok(await p.isDisabled("#volumeView"));
  assert.ok(await p.isDisabled("#traces"));
  assert.equal((await read(p)).site,null);
  await p.route(volume,r=>r.abort());await load(p);
  assert.equal((await read(p)).view,"empty");
  assert.ok(await p.isDisabled("#export"));
  await open(p,"log.csv",csv);assert.equal((await read(p)).site,"Pier");
  await p.unroute(gauges);await load(p);
  assert.ok(await p.isDisabled("#radar"));
  assert.equal((await read(p)).view,"channels");
  await p.close();
}

async function catalog(p){
  await p.goto(new URL("storybook/?story=bm_map_signals",base).href);
  await p.waitForFunction(()=>document.querySelector("#mini-stage .meter")?.textContent.includes("ft³/s"));
  assert.equal(await p.textContent("#tab-preview"),"Design preview");
  await p.click("[data-high]");
  assert.equal(await p.textContent("#mini-stage .meter"),"20,500 ft³/s");
  const href=await p.locator("#mini-stage [data-live]").getAttribute("href");
  await p.goto(new URL(href,p.url()).href);await p.waitForSelector("body[data-ready]");
  const peak=await read(p);
  assert.equal(peak.view,"channels");assert.equal(peak.t,Date.UTC(2023,11,6,15));
  assert.equal(peak.channels[0].value,20500);
  await p.goto(new URL("guides/?read=signals",base).href);
  await p.waitForSelector(".guide-content h1");
  assert.equal(await p.textContent(".guide-content h1"),"Field Signals");
  assert.equal(await p.locator('.guide-content a[href$="/api/bm_map_signals.html"]').count(),1);
}

async function stationTerrain(p){
  await p.click("#connect");await p.click("#boulder");
  await p.waitForSelector("#add",{state:"hidden"});
  const selected=await read(p);
  assert.equal(selected.site,"USGS-06730200");
  assert.equal(selected.radar,"KFTG");
  assert.equal(selected.field.dbz,36.5);
  assert.equal(selected.channels[0].value,1010);
  assert.ok(Math.abs(selected.stationOffset.bearingDeg-298.75589738)<1e-6);
  assert.equal(await p.innerText("#landmarks button:first-child"),"N 75th St");
  await p.click("#full");await p.waitForSelector("#relief");
  await p.click(".strip:visible .hi");
  assert.equal((await read(p)).channels[0].value,8400);
  assert.equal((await read(p)).terrain.epsg,26913);
  await layouts(p);
  const {writeTiff}=await import("../docs/web_map_studio/geotiff-export.js");
  const dem=async east=>Buffer.from(await writeTiff({
    width:512,height:512,epsg:26913,transform:[east,1,0,4433764,0,-1],vertical:5703,
    values:Float32Array.from({length:512*512},(_,i)=>1000+i%512)
  }).arrayBuffer());
  await open(p,"ground.tif",await dem(484533));
  const attached=await read(p);
  assert.equal(attached.terrain.elevationMetres,1256);
  assert.equal(attached.sources.terrain,"Local GeoTIFF");
  assert.equal(attached.terrain.cellMetres,1);
  assert.equal(attached.channels[0].value,8400);
  await open(p,"wrong-site.tif",await dem(414533),true);
  assert.deepEqual(await read(p),attached);
  await p.press("#relief","ArrowRight");
  assert.equal((await read(p)).terrain.elevationMetres,1257);
  await p.click("#centre");
  assert.deepEqual((await save(p,"json")).terrain,attached.terrain);
  await save(p,"png");
  // Re-register the same site without relying on a special ID or label.
  const custom="time,station,channel,value,latitude,longitude\n"+
    "2013-09-12T04:25:00Z,Mine,Water,7,40.051667,-105.178333\n"+
    "2013-09-12T04:30:00Z,Mine,Water,8,40.051667,-105.178333\n";
  await open(p,"my-gauge.csv",custom);
  assert.equal((await read(p)).terrain,null);
  await p.click("#radar");
  assert.equal((await read(p)).field.dbz,36.5);
  assert.equal(await p.innerText("#landmarks button:first-child"),"Station");
  await p.click("#connect");await p.click("#restore");
  await p.waitForSelector("#add",{state:"hidden"});
  assert.equal((await read(p)).stationOffset.groundKm.toFixed(3),"69.577");
}

// Optional callback intervals for comparisons on the same machine. These
// measurements include browser scheduling and exclude GPU presentation.
async function benchmark(p,interval=false){
  if(!interval)await load(p,"view=volume");
  const stats=await p.evaluate(async ()=>{
    const $=id=>document.getElementById(id);
    const next=()=>new Promise(r=>requestAnimationFrame(()=>r(performance.now())));
    const measurements={viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,frames:90};
    const sample=async (name,change)=>{
      const times=[],work=[];
      let prev=await next();
      for(let i=0;i<measurements.frames+10;i++){
        const t=performance.now();
        change(i);
        const took=performance.now()-t;
        const now=await next();
        if(i>=10){times.push(now-prev);work.push(took)}
        prev=now;
      }
      function summary(v){
        v.sort((a,b)=>a-b);
        return [.5,.95,.99].map(q=>+v[Math.ceil(q*v.length)-1].toFixed(2));
      }
      measurements[name]={callbackMs:summary(times),dispatchMs:summary(work)};
    };
    const key=(control,key)=>$(control).dispatchEvent(new KeyboardEvent("keydown",{key}));
    if($("interval").open){
      measurements.renderer=$("endDial").dataset.render;
      await sample("interval",()=>key("endDial","ArrowLeft"));
      return measurements;
    }
    if(!$("axes").hidden){
      await sample("orbit",()=>key("axes","ArrowRight"));
      $("clipped").click();
      await sample("cut",()=>key("axes","ArrowLeft"));
      $("flatView").click();await next();
    }
    await sample("section",()=>key("plan","ArrowRight"));
    $("traces").click();await next();
    await sample("traces",i=>{
      $("position").value=200+i;
      $("position").dispatchEvent(new Event("input"));
    });
    return measurements;
  });
  console.log("Field Signals p50/p95/p99",JSON.stringify(stats));
}

async function stress(p){
  const rows=["time,station,channel,value"];
  for(let i=0;i<249999;i++){
    const n=Math.floor(i/3),ch=i%3;
    const t=Date.UTC(2020,0,1)+1000*n+(n>40000?120000:0);
    rows.push([new Date(t).toISOString(),"Test","Stream "+ch,n===3000?"":n===20000?400+ch:n%9].join(","));
  }
  await open(p,"load.csv",rows.join("\n"));
  assert.equal(await p.innerText("#readCount"),"249,996");
  assert.equal(await p.innerText("#breaks"),"6");
  await p.fill("#position","20000");
  assert.deepEqual((await read(p)).channels.map(c=>c.value),[400,401,402]);
  await p.click("#measure");await p.waitForSelector("#interval[open]");await frame(p);
  assert.equal(await p.locator("#compareRows tr").first().locator("td").nth(6).innerText(),"83,332");
  await p.locator("#endDial").press("ArrowLeft");await frame(p);
  const count=()=>p.locator("#compareRows tr").first().locator("td").nth(6).innerText();
  assert.equal(await count(),"83,331");
  if(process.env.SIGNALS_BENCH==="1"){
    await benchmark(p,true);await frame(p);
    assert.equal(await count(),"83,231");
    await p.click("#dimDials");await frame(p);
    await benchmark(p,true);await frame(p);
    assert.equal(await count(),"83,131");
  }
  await p.click("#closeInterval");
}
async function touchMeasurement(browser,errors){
  const p=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:"reduce",
    viewport:{width:390,height:844},deviceScaleFactor:2});
  p.on("pageerror",e=>errors.push(e.message));
  try{
    await load(p,"view=interval&range=ray-peak");
    await p.waitForSelector('#startDial[data-render="vector"]');
    const box=await p.locator("#startDial").boundingBox();
    await p.touchscreen.tap(box.x+.1*box.width,box.y+.5*box.height);
    await frame(p);
    assert(await p.locator("#startDial").evaluate(el=>el.fraction<.2));
    await p.tap("#startStamp");
    await p.fill("#limitTime","2023-12-05 22:43");
    await p.tap("#setLimit");
    await p.tap("#compareRows tr:nth-child(2) button");
    await p.tap('[data-columns="coverage"]');
    assert(await p.isVisible('#intervalTable th:last-child'));
    await p.tap("#intervalUse");
    const state=await read(p);
    assert.equal(state.window.first,stamp+1800000);
    assert.equal(state.window.last,Date.UTC(2023,11,6,15));
  }finally{await p.close();}
}

async function remote(browser){
  const p=await browser.newPage();
  const reads=[];
  p.on("request",r=>{if(r.url().startsWith("https://api.waterdata.usgs.gov/"))reads.push(r.url())});
  await load(p,"mode=2");
  assert.equal(reads.length,0);
  await p.click("#read");
  await p.waitForFunction(()=>!document.querySelector("#add").open||document.querySelector("#note.error"),null,{timeout:35000});
  assert.equal(await p.isVisible("#add"),false,await p.innerText("#note"));
  const s=await read(p);
  assert.equal(reads.length,1);
  assert.equal(s.recorded,false);
  assert.equal(s.site,"USGS-14242580");
  assert.ok(s.channels.length>0&&s.channels.some(c=>c.latest));
  console.log("USGS snapshot",s.channels.map(c=>[c.label,c.freshness,c.quality]));
  await p.close();
}
async function run(browser){
  const p=await browser.newPage({viewport:{width:1600,height:1000}});
  p.setDefaultTimeout(26000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  let intercepting=false;
  p.on("request",r=>{
    const u=new URL(r.url());
    if(intercepting&&u.origin==="https://api.waterdata.usgs.gov")return;
    if(u.protocol.startsWith("http")&&(u.origin!==base.origin||r.method()!=="GET"))errors.push(r.url());
  });
  await radar(p);await volume(p);await channels(p);
  await local(p);await stationTerrain(p);
  await comparisons(p);
  await touchMeasurement(browser,errors);
  intercepting=true;await manualRead(p);intercepting=false;
  if(process.env.SIGNALS_STRESS==="1")await stress(p);
  await recovery(browser,errors);
  await catalog(p);
  if(process.env.SIGNALS_BENCH==="1")await benchmark(p);
  assert.deepEqual(errors,[]);
  if(process.env.SIGNALS_USGS==="1")await remote(browser);
}

(async()=>{
  const browser=await (useWebKit?webkit:chromium).launch(useWebKit?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser)}finally{await browser.close()}
  console.log("Field Signals passed on "+(useWebKit?"WebKit":"Chrome"));
})().catch(e=>{console.error(e);process.exitCode=1});
