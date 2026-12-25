// Run with playwright-core against the docs root. A loopback-only fixture
// exercises genuine CORS 206 responses and request cancellation.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {once}=require("node:events");
const {createServer}=require("node:http");
const {chromium,webkit}=require("playwright-core");
const base=new URL("web_blueprint_studio/",(process.argv[2]||"http://localhost:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";
const local=["localhost","127.0.0.1","[::1]"].includes(base.hostname);
const files=["rim-dem.cog.tif","rim-aerial.cog.tif","rim.copc.laz"].map(n=>
  path.resolve(__dirname,"../docs/web_blueprint_studio/samples",n));

async function rangeServer(){
  const data=files.map(f=>fs.readFileSync(f));
  const requests=[];
  let pending;
  const server=createServer((req,res)=>{
    const cors={"Access-Control-Allow-Origin":base.origin,"Access-Control-Expose-Headers":"Content-Range, ETag",
      "Access-Control-Allow-Headers":"Range","Access-Control-Allow-Methods":"GET, OPTIONS","Cache-Control":"no-store"};
    if(req.method==="OPTIONS")return res.writeHead(204,cors).end();
    const m=/^bytes=(\d+)-(\d+)$/.exec(req.headers.range);
    const src=data[Number(req.url.slice(1,2))];
    if(!m||!src||req.method!=="GET")return res.writeHead(400,cors).end();
    const a=+m[1],b=Math.min(+m[2],src.length-1);
    requests.push({a,b,ref:req.headers.referer,cookie:req.headers.cookie});
    const write=()=>res.writeHead(206,{...cors,"Content-Range":"bytes "+a+"-"+b+"/"+src.length,
      "Content-Length":b+1-a,"ETag":'"1"'}).end(src.subarray(a,b+1));
    if(req.url.includes("hold")){
      const timer=setTimeout(write,10000);
      res.on("close",()=>clearTimeout(timer));
      pending?.();
    }else write();
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+"/";
  return {requests,url,waiting:()=>new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(Error("Expected a cancellable range")),8000);
    pending=()=>{clearTimeout(t);resolve();};
  }),close(){server.close();server.closeAllConnections();}};
}

// Exercise the published range path even on a plain static test server.
// Change the sample validator after the first view and then make it fail
// persistently. A new index must neither reset the view nor loop forever.
async function sampleRefresh(browser){
  const p=await browser.newPage({viewport:{width:1280,height:920},reducedMotion:"reduce"});
  const data=new Map(files.map(f=>[path.basename(f),fs.readFileSync(f)]));
  let generation=1,indexes=0,unavailable=false;
  await p.route("**/samples/rim*",async route=>{
    const req=route.request(),key=path.basename(new URL(req.url()).pathname);
    const buf=data.get(key),match=/^bytes=(\d+)-(\d+)$/.exec(req.headers().range);
    if(!buf||!match)return route.abort();
    const a=+match[1],b=Math.min(+match[2],buf.length-1);
    if(key==="rim-dem.cog.tif"&&!a){
      indexes++;
      if(indexes===1||unavailable)return route.fulfill({status:503,body:"Temporarily unavailable"});
    }
    return route.fulfill({status:206,headers:{
      "Content-Range":`bytes ${a}-${b}/${buf.length}`,"ETag":`"sample-${generation}"`
    },body:buf.subarray(a,b+1)});
  });
  const ready=async()=> (await p.waitForFunction(()=>{
    const w=window.__bloodmagic?.snapshot().facility?.survey?.window;
    return w?.open&&!w.busy&&w;
  },null,{timeout:30000})).jsonValue();
  const url=base+"?site=campus&view=window";
  try{
    await p.goto(url);
    const initial=await ready();
    assert.equal(initial.error,null);assert.equal(initial.visible,121558);
    assert.equal(indexes,2,"A failed initial range should reopen once");
    const aerial=p.locator("[data-window-layer=imagery]");
    await aerial.click();generation++;
    await p.locator("#fac-win-map").press("Shift+ArrowRight");
    const moved=await ready();
    assert.equal(moved.error,null);assert.equal(moved.preview,false);
    assert.equal(indexes,3,"A changed survey must be opened from a fresh index");
    assert.deepEqual([moved.x,moved.y,moved.width],[66,16,144]);
    assert.ok(moved.valid>0&&moved.visible>0&&moved.bytes>0);
    assert.equal(await aerial.getAttribute("aria-pressed"),"true");
    assert.ok(await p.locator("#fac-win-analyze").isEnabled());
    unavailable=true;
    await p.reload();
    const failed=await ready();
    assert.match(failed.error,/HTTP 503/);assert.equal(indexes,5);
    assert.ok(await p.locator("#fac-win-analyze").isDisabled());
    assert.ok(await p.locator("#fac-win-apply").isDisabled());
    console.log("Example refresh passed. Initial failure, new version mid-pan and persistent outage.");
  }finally{await p.close();}
}

async function run(browser,remote){
  const p=await browser.newPage({viewport:{width:1500,height:960},reducedMotion:"reduce",acceptDownloads:true});
  p.setDefaultTimeout(30000);
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
  p.on("request",r=>requests.push(r.url()));
  const state=()=>p.evaluate(()=>window.__bloodmagic.snapshot().facility);
  const survey=async()=>(await state()).survey;
  const read=async()=>(await survey()).window;
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const ctl=id=>p.locator("#fac-"+id),click=async id=>{await ctl(id).click();await frame();};
  const ready=async()=>{
    await p.waitForFunction(()=>{
      const s=window.__bloodmagic?.snapshot().facility?.survey;
      return !!s?.mode&&!s.busy;
    },null,{timeout:60000});
    await frame();
  };
  const finished=async(fail=false)=>{
    await p.waitForFunction(()=>{
      const s=window.__bloodmagic?.snapshot().facility?.survey?.window;
      return s?.open&&!s.busy;
    },null,{timeout:60000});
    await frame();
    const w=await read();
    assert.equal(w.preview,false);
    if(!fail)assert.equal(w.error,null);
    return w;
  };
  const layer=async key=>{await p.locator("[data-window-layer="+key+"]").click();await frame();};
  const focus=async tag=>{
    const option=ctl("win-spot").locator("option").filter({hasText:tag}).first();
    await ctl("win-spot").selectOption(await option.getAttribute("value"));
    const s=await finished();
    assert.equal(s.tag,tag);assert.equal(s.width,32);assert.ok(s.visible>0);
    assert.match(await ctl("win-pin").innerText(),/Mount minus terrain/);
    return s;
  };
  const save=async k=>{
    await ctl("win-save").selectOption(k);
    const [d]=await Promise.all([p.waitForEvent("download"),ctl("win-export").click()]);
    assert.equal(await d.failure(),null);
    const buffer=fs.readFileSync(await d.path());
    assert.equal(buffer.toString("ascii",0,k==="points"?4:2),k==="points"?"LASF":"II");
    return {name:d.suggestedFilename(),buffer,mimeType:"application/octet-stream"};
  };
  await p.goto(base+"?site=campus");await ready();
  assert.ok(!requests.some(path=>/rim.*\.(cog\.tif|copc\.laz)/.test(path)));
  await p.locator('[data-pane="survey"]').click();await click("window-open");
  const initial=await finished();
  assert.deepEqual([initial.x,initial.y,initial.width,initial.valid,initial.visible],[30,16,144,20769,121558]);
  assert.equal(await ctl("win-spot").locator("option").count(),262);
  assert.equal((await survey()).count,0);
  const offline={};
  for(const k of ["terrain","imagery","points"])offline[k]=await save(k);
  assert.equal(Number(offline.points.buffer.readBigUInt64LE(247)),initial.stats.points.count);
  const map=ctl("win-map");
  await map.focus();await p.keyboard.press("ArrowRight");await p.keyboard.press("ArrowDown");
  const pan=await finished();
  assert.ok(pan.x>initial.x&&pan.y<initial.y);
  const box=await map.boundingBox(),x=box.x+box.width*.35,y=box.y+box.height*.52;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+42,y+15,{steps:5});await p.mouse.up();
  const moved=await finished();
  assert.ok(moved.x<pan.x&&moved.y>pan.y);
  await map.focus();await p.keyboard.press("Home");assert.equal((await finished()).bytes,0);
  await layer("points");await layer("imagery");
  const roof=await focus("CAM-401");
  assert.equal(roof.level,3);
  await focus("CAM-202");
  assert.match(await ctl("win-pin").innerText(),/5\.80 m/);
  await click("dismiss");assert.equal((await survey()).count,0);
  assert.equal((await state()).focus,null);
  await click("window-open");await finished();await click("win-fit");await finished();
  await click("win-sources");await ctl("win-files").setInputFiles([files[0],files[0]]);
  await ctl("win-assume").check();await click("win-load");
  assert.match((await finished(true)).error,/one source/);
  assert.equal((await survey()).count,0);
  await ctl("win-files").setInputFiles(files);await ctl("win-cap").selectOption("60000");
  await click("win-load");
  const small=await finished();
  assert.equal(small.stats.points.count,60000);assert.equal(small.stats.points.sampled,true);
  assert.match(await ctl("win-quality").innerText(),/Sampled 60,000/);
  assert.ok(small.bytes<small.size/2);
  if(remote){
    await click("win-sources");
    await ctl("win-urls").fill(remote.url+"0?hold");
    const waiting=remote.waiting();
    await click("win-load");await waiting;
    assert.ok((await read()).busy);await click("win-stop");
    assert.equal((await finished()).visible,small.visible);
    assert.equal((await survey()).count,0);
    await ctl("win-urls").fill(files.map((_,i)=>remote.url+i).join("\n"));
    await ctl("win-cap").selectOption("240000");await click("win-load");
    const net=await finished();
    assert.equal(net.visible,initial.visible);assert.equal(net.valid,initial.valid);
    assert.ok(remote.requests.length>6);
    assert.ok(remote.requests.every(r=>!r.ref&&!r.cookie));
    assert.equal(net.bytes,remote.requests.slice(1).reduce((n,r)=>n+r.b-r.a+1,0));
    assert.ok(net.bytes<net.size/2);
    const before=remote.requests.length;
    await click("win-fit");assert.equal((await finished()).bytes,0);
    assert.equal(remote.requests.length,before);
  }
  for(const width of [1024,854,390,320,1540]){
    await p.setViewportSize({width,height:864});await frame();
    const dims=await p.evaluate(()=>["dialog","window","win-map"].map(id=>{
      const el=document.getElementById("fac-"+id);
      return [el.scrollWidth-el.clientWidth,el.clientWidth,el.clientHeight];
    }));
    assert.ok(dims.every(([over,w,h])=>over<2&&w>245&&h>200),JSON.stringify(dims));
  }
  await click("win-sources");await ctl("win-files").setInputFiles([files[1]]);await click("win-load");
  const ortho=await finished();
  assert.ok(ortho.stats.imagery.valid>0);
  assert.ok(await ctl("win-apply").isDisabled());assert.ok(await ctl("win-export").isEnabled());
  await click("win-sources");await click("win-sample");await finished();
  await layer("points");await layer("imagery");
  const cam=await focus("CAM-202");
  await click("win-apply");
  const installed=await survey();
  assert.equal((await state()).focus,"CAM-202");
  assert.equal(installed.count,cam.visible);assert.equal(installed.loaded,20769);
  assert.ok(installed.points&&installed.imagery&&installed.terrain);
  assert.ok(!installed.window.open);
  await click("clear");
  assert.equal((await survey()).count,0);assert.equal((await survey()).window,undefined);
  for(const kind of ["terrain","imagery","points"]){
    await click("load");await ctl("input").selectOption(kind);
    await ctl("files").setInputFiles(offline[kind]);await ctl("zero").fill("2242");await ctl("epoch").fill("2010");
    await ctl("assume").check();await ctl("import").locator("button.primary").click();await ready();
    assert.equal((await survey()).error,null);
  }
  const restored=await survey();
  assert.ok(restored.points&&restored.imagery&&restored.terrain&&restored.loaded>0&&restored.count>0);
  await p.goto(base+"?site=campus&view=window");await ctl("win-map").waitFor();
  assert.equal((await finished()).visible,initial.visible);
  await click("dismiss");await p.locator('[data-pane="survey"]').click();await click("load");
  await ctl("files").setInputFiles([files[2],files[0]]);
  await ctl("zero").fill("2242");await ctl("epoch").fill("2010");await ctl("assume").check();
  await ctl("import").locator("button.primary").click();await ctl("win-map").waitFor();
  const indexed=await finished();
  assert.deepEqual([indexed.visible,indexed.valid],[initial.visible,initial.valid]);
  assert.ok(!indexed.stats.imagery);
  await p.goto(base+"?site=campus&view=window&tag=CAM-202");await ctl("win-map").waitFor();
  const deep=await finished();
  assert.deepEqual([deep.tag,deep.visible,deep.width],["CAM-202",cam.visible,32]);
  assert.deepEqual(errors,[]);
  console.log("Survey window passed ("+(usingWK?"WebKit":"Chrome")+"). Navigation, device ties, sampled reads, 3D install, offline reload, "+
    (remote?"loopback ranges and cancellation, ":"")+"320–1540 px.");
}
(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  const remote=local?await rangeServer():null;
  try{
    if(local)await sampleRefresh(browser);
    await run(browser,remote);
  }finally{remote?.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
