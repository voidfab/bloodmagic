// Run with the optional playwright-core setup used by check_map_browser.cjs.
const {chromium,webkit}=require("playwright-core");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const site=new URL("web_map_studio/",(process.argv[2]||"http://localhost:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";
const options=usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"};

async function run(browser){
  const p=await browser.newPage({viewport:{width:1500,height:940},reducedMotion:"reduce",hasTouch:true});
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url()+" "+r.status());});
  p.on("request",r=>{
    const u=new URL(r.url());
    if(/^https?:/.test(u.protocol)&&u.origin!==site.origin)errors.push(u.href);
    requests.push(u.pathname);
  });
  p.setDefaultTimeout(16000);
  // Cold Pages transfers can take longer than local interactions.
  const transferTime=site.protocol==="https:"?60000:16000;
  p.setDefaultNavigationTimeout(transferTime);
  const snap=()=>p.evaluate(()=>window.__bloodmagic.snapshot().atlas);
  const ready=async view=>{
    await p.waitForFunction(name=>{
      const a=window.__bloodmagic?.snapshot().atlas;return a?.ready&&a.view===name;
    },view,{timeout:transferTime});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  };
  const open=async (mode,view,params="")=>{
    await p.goto(site.href+"?mode="+mode+params,{waitUntil:"domcontentloaded"});await ready(view);
  };
  const click=selector=>p.click(selector);
  const tab=async(id,view)=>{await click(`[data-mode="${id}"]`);await ready(view);};
  const file=async(name)=>{
    await click("#export-btn");
    const button=p.locator("#chart-export div button").filter({hasText:name});
    const [item]=await Promise.all([p.waitForEvent("download"),button.click()]);
    return fs.readFileSync(await item.path());
  };
  const widths=async(view)=>{
    for(const width of [320,393,768,841,1024,1280,1500]){
      await p.setViewportSize({width,height:width<1280?820:940});await ready(view);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,"page width in "+view);
      const bad=await p.locator("#"+view+" .chart-panel").evaluate(el=>
        [...el.querySelectorAll("section, .chart-row, dl div")].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.innerText.slice(0,50)));
      assert.deepEqual(bad,[],view+" at "+width+" px");
    }
  };
  const g=id=>`#globe [data-id="${id}"]`;
  async function locate(input){
    await p.fill(g("query"),input);await p.press(g("query"),"Enter");
  }
  // Hold all four large assets. The overview alone must be interactive.
  const layers=/\/globe\/(?:july\.jpg|relief\.jpg|night\.jpg|height\.i16\.gz)$/;
  let resume;
  const gate=new Promise(resolve=>resume=resolve);
  await p.route(layers,async route=>{await gate;await route.continue();});
  await open(3,"globe");
  assert.equal((await snap()).detail,false);
  assert.equal((await snap()).elevations,false);
  assert.ok(requests.some(path=>path.endsWith("/globe/overview.jpg")));
  assert.equal(requests.some(x=>x.endsWith(".pmtiles")),false);
  assert.ok((await snap()).metres>8900000);
  const r=await p.locator("#globe-map").boundingBox();
  await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  const [x,y]=(await snap()).point;
  assert.ok(Math.abs(x+40)<.4&&Math.abs(y-30)<.4);
  await p.focus("#globe-map");await p.keyboard.press("ArrowRight");await p.keyboard.press("Enter");
  assert.equal((await snap()).point[0],-35);
  await locate("Reykjavik");assert.equal((await snap()).place,"Reykjavík");
  await locate("48, 174");await click(g("from"));
  await locate("48, -171");await click(g("to"));
  const metres=(await snap()).metres;
  assert.ok(metres>1000000&&metres<1200000);
  await click(g("align"));await click(g("reverse"));assert.ok(Math.abs((await snap()).metres-metres)<.01);
  await p.focus(g("plot"));await p.keyboard.press("ArrowRight");
  const before=await snap();
  assert.equal(before.station,385);
  await click("#export-btn");
  assert.equal(await p.locator("#chart-export div button:disabled").count(),2);
  resume();
  const detailed=()=>p.waitForFunction(()=>{
    const a=window.__bloodmagic.snapshot().atlas;return a.detail&&a.elevations;
  },null,{timeout:transferTime});
  await detailed();
  await p.unroute(layers);
  assert.equal((await snap()).station,before.station);
  assert.equal((await snap()).metres,before.metres);
  assert.deepEqual((await snap()).center,before.center);
  assert.equal(await p.locator("#chart-export div button:disabled").count(),0);
  await p.keyboard.press("Escape");
  await p.focus(g("plot"));await p.keyboard.press("Escape");
  const geo=JSON.parse(await file("Selected point"));
  assert.equal(geo.features.at(-1).geometry.type,"MultiLineString");
  assert.equal((await file("profile")).toString().trim().split("\n").length,770);
  assert.ok((await file("Earth view")).length>25000);
  await p.focus(g("plot"));await p.keyboard.press("ArrowLeft");
  assert.equal((await snap()).station,383);
  await p.keyboard.press("Escape");assert.equal((await snap()).station,null);
  await click(g("night"));assert.equal(await p.isDisabled(g("utc")),true);
  await click(g("relief"));await locate("90,0");
  assert.equal((await snap()).tile,"Outside Mercator");
  await click("#btn-reset");await widths("globe");
  const local=["127.0.0.1","localhost","[::1]"].includes(site.hostname);
  // Deliberately truncate one elevation and one image response on a local
  // fixture. Preserve the user's selection when each layer is retried.
  if(local)await p.route(layers,route=>/height|relief/.test(route.request().url())
    ?route.fulfill({status:200,body:"truncated"}):route.continue());
  await open(3,"globe","&renderer=canvas");
  assert.equal((await snap()).renderer,"canvas");
  if(local){
    await p.waitForSelector(g("retryImages"));
    await p.waitForSelector(g("retryHeight"));
    await click(g("night"));
    await p.unroute(layers);
    await click(g("retryImages"));await click(g("retryHeight"));
    await detailed();assert.equal((await snap()).style,"night");
  }else await detailed();
  assert.ok((await file("Earth view")).length>25000);

  await tab(4,"galaxy");
  const d=id=>`#galaxy [data-id="${id}"]`;
  assert.equal((await snap()).stars,120000);
  assert.equal((await snap()).route.length,6);
  const first=await snap();
  await click(d("reverse"));assert.deepEqual((await snap()).route,first.route.toReversed());
  await p.focus(d("jump"));await p.keyboard.press("Home");
  assert.equal((await snap()).distance,null);
  await click("#export-btn");
  assert.equal(await p.locator("#chart-export div button").filter({hasText:"Jump sequence"}).isDisabled(),true);
  await p.keyboard.press("Escape");await click("#btn-reset");
  assert.equal((await file("Jump sequence")).toString().trim().split("\n").length,7);
  await click(d("regions"));await click(d("face"));assert.equal((await snap()).pitch,90);
  await click(d("system"));
  const system=JSON.parse(await file("Selected system"));
  assert.equal(system.planets.length,8);assert.equal(system.spectral,"G");
  await p.focus(d("plot"));await p.keyboard.press("ArrowRight");assert.equal((await snap()).planet,1);
  await click(d("compress"));await click(d("spin"));await click(d("spin"));
  await p.selectOption(d("hub"),"2");assert.equal((await snap()).hub,2);
  await widths("galaxy");await click(d("galaxy"));
  await p.fill(d("seed"),"4099");await p.press(d("seed"),"Enter");
  assert.equal((await snap()).seed,4099);
  assert.ok((await file("Current view")).length>24000);
  await tab(3,"globe");await tab(4,"galaxy");assert.equal((await snap()).seed,4099);
  await widths("galaxy");
  await open(4,"galaxy","&renderer=canvas");
  assert.equal((await snap()).distance,first.distance);

  await open(0,"island","&scene=island");
  const island=id=>`#island [data-id="${id}"]`;
  const old=await snap();
  assert.ok(old.land>0&&old.contours>0);
  await p.focus(island("sea"));await p.keyboard.press("End");await ready("island");
  assert.ok((await snap()).land<old.land);
  await click("#btn-reset");await ready("island");
  const webgl=await p.evaluate(()=>!!document.createElement("canvas").getContext("webgl2"));
  if(webgl){
    await click(island("mesh"));await ready("island");assert.equal((await snap()).tilted,true);
    const b=await p.locator("#stage").boundingBox();
    await p.mouse.click(b.x+b.width/2,b.y+b.height*.55);
    const picked=(await snap()).point;
    assert.notDeepEqual(picked,old.point);
    await click(island("flat"));assert.deepEqual((await snap()).point,picked);
  }
  await tab(1,"island");await p.selectOption(island("layer"),"2");
  assert.equal((await snap()).band,"Surface normals");
  await tab(2,"island");await p.selectOption(island("layer"),"4");
  assert.equal((await snap()).band,"Radar SAR");
  assert.ok((await file("Cross-section")).toString().includes("thermal_c,sar"));
  await widths("island");
  await p.fill(island("seed"),"4099");await p.press(island("seed"),"Enter");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().atlas?.seed===4099);
  if(webgl){
    for(const params of ["?mode=0","?mode=2&scene=rim"]){
      await p.goto(site.href+params);
      await p.waitForFunction(()=>window.__bloodmagic?.snapshot().survey?.ready&&!window.__bloodmagic.snapshot().survey.rendering,null,{timeout:transferTime});
      await click("#open-terrain");await p.waitForSelector("#terrain-dialog[open]");
      const b=await p.locator("#terrain-hit").boundingBox();
      await p.mouse.click(b.x+b.width/2,b.y+b.height*.53);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())));
      const probe=await p.textContent("#terrain-probe");
      const [y,x,z]=probe.replace(/,(?=\d{3}\.)/g,"").match(/-?\d+\.\d+/g).map(Number);
      assert.ok(Number.isFinite(z));
      await click("#terrain-pin");
      await p.waitForFunction(([x,y,z])=>{
        const s=window.__bloodmagic.snapshot().survey;
        return s.pinned&&Math.abs(s.coordinates[0]-x)<1e-6&&Math.abs(s.coordinates[1]-y)<1e-6&&Math.abs(s.elevation-z)<.01;
      },[x,y,z]);
    }
  }

  assert.deepEqual(errors,[]);
  console.log("Atlas browser checks passed ("+(usingWK?"WebKit":"Chrome")+")");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(options);
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
