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
  const snap=()=>p.evaluate(()=>window.__bloodmagic.snapshot().atlas);
  const ready=async view=>{
    await p.waitForFunction(name=>{
      const a=window.__bloodmagic?.snapshot().atlas;return a?.ready&&a.view===name;
    },view);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  };
  const open=async (mode,view,params="")=>{
    await p.goto(site.href+"?mode="+mode+params);await ready(view);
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
  await open(3,"globe");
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
  await open(3,"globe","&renderer=canvas");
  assert.equal((await snap()).renderer,"canvas");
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

  assert.deepEqual(errors,[]);
  console.log("Atlas browser checks passed ("+(usingWK?"WebKit":"Chrome")+")");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(options);
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
