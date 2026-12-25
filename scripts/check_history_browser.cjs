// node scripts/check_history_browser.cjs http://127.0.0.1:8080/
// Uses playwright-core. ATLAS_WEBKIT=1 selects a Playwright WebKit build.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit}=require("playwright-core");
const useWebKit=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const studio=new URL("web_history_studio/",base);
const read=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const nextFrame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const waitMode=(p,mode)=>p.waitForFunction(n=>{
  const s=window.__bloodmagic?.snapshot();
  return s?.ready&&s.mode===n;
},mode);
async function load(p,params=""){
  await p.goto(studio.href+"?"+params);
  await p.waitForSelector("body[data-ready]");
  await nextFrame(p);
}
async function go(p,mode){
  await p.click('[data-mode="'+mode+'"]');
  await waitMode(p,mode);
  await nextFrame(p);
}

async function drawn(p){
  // Inspect the geometry before WebGL discards its framebuffer. Exclude
  // text and the two-dimensional annotations from the pixel count.
  const result=await p.evaluate(async()=>{
    const el=id=>document.getElementById(id);
    el("notes").dispatchEvent(new Event("change"));
    await new Promise(requestAnimationFrame);
    const canvas=document.createElement("canvas"),c=canvas.getContext("2d");
    const model=el("model"),src=model.hidden?el("paper"):model;
    canvas.width=200;canvas.height=120;
    c.drawImage(src,0,0,200,120);
    const pixels=c.getImageData(0,0,200,120).data;
    const bins=[0,0];
    for(let i=0;i<pixels.length;i+=4)
      if(pixels[i+3]>6&&Math.max(pixels[i],pixels[i+1],pixels[i+2])>32)bins[i%800<400?0:1]++;
    return {bins,gl:model.hidden?0:model.getContext("webgl2").getError()};
  });
  assert.equal(result.gl,0);
  assert.ok(Math.min(...result.bins)>40,JSON.stringify([result,await read(p)]));
}

async function layouts(p){
  for(const [width,height] of [[390,844],[320,678],[667,375],[900,658],[1440,900]]){
    await p.setViewportSize({width,height});
    await nextFrame(p);
    const bad=await p.evaluate(()=>{
      const clipped=[];
      for(const item of document.querySelectorAll("header button,header a,.tools button,.time button,.date,#rail")){
        const r=item.getBoundingClientRect();
        if(!r.width)continue;
        if(r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)clipped.push(item.id||item.textContent);
      }
      if(document.documentElement.scrollWidth>innerWidth)clipped.push("page");
      const stage=document.getElementById("ink");
      if(stage.width<200||stage.height<150)clipped.push("stage");
      return clipped;
    });
    assert.deepEqual(bad,[],JSON.stringify([width,height,await read(p)]));
  }
}

async function save(p,item){
  await p.click("#export");
  const selector="#choices button:nth-child("+(item+1)+")";
  const [download]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
  const path=await download.path();
  assert.ok(path,await download.failure());
  const bytes=readFileSync(path);
  const name=download.suggestedFilename();
  await download.delete();
  await p.waitForSelector("#exports",{state:"hidden"});
  return {bytes,name};
}

async function terrain(p){
  await load(p);
  const s=await read(p);
  assert.equal(s.scene,"dome");assert.equal(s.dates,27);
  assert.equal(s.earlier,"2000-09");assert.equal(s.later,"2007-07-05");
  assert.equal(Math.round(s.net),73219993);
  await drawn(p);
  const canvas=p.locator("#ink");
  await canvas.press("Shift+ArrowRight");
  assert.equal((await read(p)).x,s.x+10);
  await canvas.press("ArrowUp");
  assert.equal((await read(p)).y,s.y-1);
  const box=await canvas.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await p.mouse.move(x,y);await p.mouse.down();
  await p.mouse.move(x+61,y+32,{steps:3});await p.mouse.up();
  const changed=await read(p);
  assert.notEqual(changed.camera.yaw,s.camera.yaw);
  await p.selectOption("#end","11");
  assert.deepEqual((await read(p)).camera,changed.camera);
  await canvas.press("f");await canvas.press("1");
  await p.locator("#divider").press("Shift+ArrowRight");
  const moved=await read(p);
  assert.equal(moved.view,"wipe");assert.ok(Math.abs(moved.split-.56)<1e-6);
  await drawn(p);
  await p.click("#plan");
  await p.click("#settings");
  await p.locator("#limit").fill("9");
  await p.selectOption("#speed","450");
  await p.click("#display .primary");
  await p.waitForFunction(()=>new URLSearchParams(location.search).get("limit")==="9");
  await p.reload();await waitMode(p,0);
  const restored=await read(p);
  assert.equal(restored.b,11);assert.equal(restored.camera.plan,true);
  assert.equal(restored.split,.56);assert.equal(restored.threshold,9);
  assert.equal(restored.x,moved.x);assert.equal(restored.y,moved.y);
  await p.locator("#rail").press("End");assert.equal((await read(p)).b,26);
  await p.selectOption("#base","24");
  await p.click("#play");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().running);
  await p.waitForFunction(()=>!window.__bloodmagic.snapshot().running);
  assert.equal((await read(p)).b,26);
  await p.selectOption("#base","25");
  assert.ok(await p.isDisabled("#play"));
  await p.selectOption("#base","0");
  await p.click("#orbit");await canvas.press("2");
  assert.equal((await read(p)).view,"change");
  await layouts(p);
}

async function imagery(p){
  await go(p,1);
  const start=await read(p);
  assert.equal(start.view,"wipe");assert.equal(start.dates,7);assert.ok(start.strict);
  await drawn(p);
  await p.selectOption("#end","6");await p.selectOption("#base","2");
  await p.click("#plan");await p.click('[data-view="change"]');
  const change=await read(p);
  assert.ok(change.classification);assert.equal(change.snow.loss,1075);
  assert.equal(change.snow.common,499992);assert.equal(change.snow.probe,"Gained");
  assert.match(await p.textContent("#readout"),/Gained/);
  await p.click("#info");
  assert.equal(await p.locator("#records a").count(),2);
  assert.match(await p.locator("#records a").first().getAttribute("href"),/S2A_10TES_20240625_0_L2A/);
  await p.keyboard.press("Escape");
  await p.click("#settings");await p.uncheck("#strict");await p.click("#display .primary");
  const other=await read(p);
  assert.equal(other.snow.loss,31314);assert.equal(other.snow.common,589804);
  assert.equal(other.x,start.x);assert.equal(other.y,start.y);
  await p.waitForFunction(()=>location.search.includes("mask=standard"));
  await p.reload();await waitMode(p,1);
  assert.deepEqual((await read(p)).snow,other.snow);
  const report=JSON.parse((await save(p,1)).bytes);
  assert.equal(report.snow.mask,"standard");
  assert.equal(report.acquisitions.length,7);
  const {bytes}=await save(p,0);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[3840,2160]);
  await drawn(p);
  await layouts(p);
}

async function plans(p){
  await go(p,2);
  const start=await read(p);
  assert.equal(start.scene,"station");assert.equal(start.places,256);
  assert.equal(start.tag,"CAM-202");
  await drawn(p);
  await p.selectOption("#base","6");
  assert.equal((await read(p)).added,202);
  await p.click("#settings");await p.check("#separate");
  assert.match(await p.getAttribute("#locate","href"),/site=campus/);
  await p.selectOption("#floor","0");await p.click("#display .primary");
  await p.click("#plan");await drawn(p);
  assert.equal((await read(p)).floor,0);
  await p.locator("#ink").press("ArrowUp");
  assert.equal((await read(p)).floor,1);
  await p.click("#orbit");
  const files=[];
  for(const slot of [4,5]){
    const {bytes,name}=await save(p,slot);
    files.push({name,buffer:bytes,mimeType:"application/json"});
  }
  return files;
}

async function prepare(p,files){
  await p.setInputFiles("#surveys",files);
  await p.waitForFunction(()=>
    document.querySelector("#import-note.error")||(!document.querySelector("#setup").hidden&&!document.querySelector("#compose").disabled));
  assert.equal(await p.locator("#import-note.error").count(),0,await p.textContent("#import-note"));
}

async function compose(p){
  await p.click("#compose");
  await p.waitForFunction(()=>!document.querySelector("#imports").open||document.querySelector("#import-note.error"));
  assert.equal(await p.locator("#import-note.error").count(),0,await p.textContent("#import-note"));
  await nextFrame(p);
}

async function local(p,projects){
  const {writeTiff}=await import("../docs/web_map_studio/geotiff-export.js");
  const inputs=[];
  for(const [i,date] of ["2026-04-30","2026-01-16","2026-03-19"].entries()){
    const n=36;
    const values=Float32Array.from({length:n*n},(_,k)=>100+Math.sin(k/n)*2+Math.cos(k%n*.45)+i);
    const blob=writeTiff({width:n,height:n,transform:[561400,1,0,5116070,0,-1],values,epsg:26910,vertical:5703});
    inputs.push({name:"private-"+date+".tif",mimeType:"image/tiff",buffer:Buffer.from(await blob.arrayBuffer())});
  }
  // Block all networking during the local session, including exports.
  const outbound=[],network=/^https?:/;
  await p.waitForLoadState("networkidle");
  const offline=route=>{outbound.push(route.request().url());return route.abort();};
  await p.route(network,offline);
  await p.click("#local");
  await prepare(p,inputs);
  await p.fill("#local-name","Local study");
  await p.fill("#side","24");await p.fill("#column","6");await p.fill("#row","5");
  await p.fill("#epoch","2019.5");
  await compose(p);
  const survey=await read(p);
  assert.equal(survey.scene,"field");assert.equal(survey.earlier,"2026-01-16");
  assert.equal(survey.later,"2026-04-30");assert.equal(survey.dates,3);
  assert.ok(Math.abs(survey.net+529)<.01);
  assert.doesNotMatch(p.url(),/private|2026|2019|[?&](x|y|floor|tag|split|limit)=/);
  const report=JSON.parse((await save(p,1)).bytes);
  assert.equal(report.grid.coordinate_epoch,2019.5);
  assert.deepEqual(report.grid.transform,[561406,1,0,5116065,0,-1]);
  assert.doesNotMatch(JSON.stringify(report),/private|\.tif/);
  await p.click("#local");
  await p.waitForSelector("#imports[aria-busy=false]");
  assert.equal(await p.inputValue("#side"),"24");
  const dates=p.locator("#sheets input[type=text]");
  await dates.nth(1).fill(await dates.first().inputValue());
  await p.click("#compose");
  await p.waitForSelector("#import-note.error");
  assert.match(await p.textContent("#import-note"),/overlapping/);
  await p.click("#local-close");
  assert.equal((await read(p)).net,survey.net);
  await p.click("#local");await p.waitForSelector("#imports[aria-busy=false]");
  await p.click("#replace");
  await prepare(p,projects.reverse());
  assert.ok(await p.isHidden("#grid-controls"));
  await p.check("#datum");await compose(p);
  const model=await read(p);
  assert.equal(model.scene,"plans");assert.equal(model.added,202);
  assert.equal(model.places,256);
  assert.ok(await p.isDisabled("#play"));
  await p.click("#settings");await p.selectOption("#placement","CAM-202");
  assert.ok(await p.isHidden("#locate"));
  await p.click("#display .primary");
  assert.equal((await read(p)).tag,"CAM-202");
  assert.doesNotMatch(p.url(),/2025|CAM|tag=|floor=/);
  await p.click("#local");await p.click("#forget");
  await waitMode(p,2);
  assert.deepEqual(outbound,[]);
  await p.unroute(network,offline);
}

async function recovery(p){
  // Simulate a missing terrain package, then a user switching series before
  // the satellite request completes. Old reads cannot replace a newer choice.
  const path="**/web_history_studio/data/dome.bin";
  await p.route(path,route=>route.abort(),{times:1});
  await load(p);
  await waitMode(p,2);
  assert.match(await p.textContent("#message"),/survey series/);
  await p.click("#dismiss");await go(p,0);
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  const slow="**/web_history_studio/data/snow.bin";
  await p.route(slow,async route=>{await hold;await route.continue().catch(()=>{});},{times:1});
  const request=p.waitForRequest(slow);
  await p.click('[data-mode="1"]');await request;
  assert.equal((await read(p)).ready,false);
  await go(p,2);release();
  await nextFrame(p);
  assert.equal((await read(p)).scene,"station");
  await load(p,"mode=0&renderer=canvas&view=wipe");
  assert.equal((await read(p)).renderer,"canvas");
  await drawn(p);await p.click('[data-view="change"]');await drawn(p);
  await go(p,2);await drawn(p);
  assert.equal((await read(p)).renderer,"canvas");
}

async function contextLoss(p){
  const canLose=await p.evaluate(()=>{
    if(window.__bloodmagic.snapshot().renderer!=="webgl2")return false;
    const ext=document.querySelector("#model").getContext("webgl2").getExtension("WEBGL_lose_context");
    if(!ext)return false;
    window.recover=()=>ext.restoreContext();
    ext.loseContext();
    return true;
  });
  if(!canLose)return;
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().renderer==="canvas");
  await drawn(p);
  await p.evaluate(()=>window.recover());
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().renderer==="webgl2");
  await drawn(p);
}

async function catalog(p){
  await p.goto(new URL("storybook/?story=bm_map_time",base).href);
  await p.waitForFunction(()=>document.querySelector("#mini-stage .meter")?.textContent.includes("days"));
  assert.equal(await p.textContent("#tab-preview"),"Design preview");
  await p.locator("#history-0").fill("10");
  await p.locator("#history-1").fill("23");
  await p.locator("#history-2").fill("400");
  assert.match(await p.textContent("#mini-stage .meter"),/543 days.*67\.0 m/);
  const href=await p.locator("#mini-stage [data-live]").getAttribute("href");
  await p.goto(new URL(href,p.url()).href);await waitMode(p,0);
  const point=await read(p);
  assert.equal(point.x,200);assert.equal(point.y,264);
  assert.equal(point.earlier,"2005-02-21");assert.equal(point.later,"2006-08-18");
  assert.equal(point.value.toFixed(1),"67.0");
  await p.goto(new URL("guides/?read=history",base).href);
  await p.waitForSelector(".guide-content #compare-plan-revisions");
  assert.equal(await p.locator(".guide-content h1").textContent(),"Survey history");
  assert.equal(await p.locator('.guide-content a[href$="/api/bm_map_time.html"]').count(),1);
}

// Opt in to a real, credential-free range read. Default CI depends
// only on the docs server. No requests leave the site before Read headers.
async function remote(browser){
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  p.setDefaultTimeout(90000);
  const errors=[],transfers=[];
  const {powell,sceneAddress}=await import("../docs/web_history_studio/cogs.js");
  const urls=powell.map(sceneAddress);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{
    if(urls.includes(r.url())){
      const method=r.request().method();
      if(method==="GET"&&r.status()!==206||method==="HEAD"&&r.status()!==200)errors.push(method+" "+r.status());
      if(method==="GET")transfers.push(Number(r.headers()["content-length"]));
    }
  });
  try{
    await load(p,"mode=3");
    await p.click("#urls summary");
    await p.click("#powell");
    assert.equal(await p.inputValue("#addresses"),urls.join("\n"));
    assert.equal(transfers.length,0);
    await p.click("#connect");
    await p.waitForSelector("#imports[aria-busy=false]");
    assert.equal(await p.locator("#import-note.error").count(),0,await p.textContent("#import-note"));
    assert.equal(await p.inputValue("#column"),"2048");
    await compose(p);
    const result=await read(p);
    assert.equal(result.dates,3);assert.equal(result.changed,109427);
    assert.equal(result.earlier,"2023-04-17");assert.equal(result.later,"2023-08-05");
    const report=JSON.parse((await save(p,1)).bytes);
    assert.deepEqual(report.grid.transform,[520460,10,0,4148800,0,-10]);
    assert.deepEqual(report.acquisitions.map(f=>f.id),powell);
    assert.match(report.credit,/Copernicus Sentinel data 2023/);
    assert.doesNotMatch(JSON.stringify(report),/https?:/);
    assert.deepEqual(errors,[]);
    const bytes=transfers.reduce((s,n)=>s+n,0);
    assert.ok(bytes>0&&bytes<32*1024*1024);
    console.log("Lake Powell",bytes,"bytes across",transfers.length,"partial responses");
  }finally{await p.close();}
}

async function run(browser){
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  p.setDefaultTimeout(30000);
  const errors=[];
  p.on("pageerror",e=>errors.push(p.url()+" "+e.message));
  p.on("request",r=>{
    const u=new URL(r.url());
    if(u.protocol.startsWith("http")&&(u.origin!==base.origin||r.method()!=="GET"))errors.push(r.url());
  });
  p.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  await terrain(p);
  await contextLoss(p);
  await imagery(p);
  const projects=await plans(p);
  await local(p,projects);
  await recovery(p);
  await catalog(p);
  assert.deepEqual(errors,[]);
  if(process.env.HISTORY_SENTINEL==="1")await remote(browser);
}
(async()=>{
  const browser=await (useWebKit?webkit:chromium).launch(useWebKit?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
  console.log("Survey History passed on "+(useWebKit?"WebKit":"Chrome"));
})().catch(e=>{console.error(e);process.exitCode=1;});
