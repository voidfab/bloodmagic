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
  p.setDefaultTimeout(30000);
  const snap=()=>p.evaluate(()=>window.__bloodmagic.snapshot().atlas);
  const ready=async view=>{
    await p.waitForFunction(name=>{
      const a=window.__bloodmagic?.snapshot().atlas;return a?.ready&&a.view===name&&a.pending===0;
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

  const d=id=>`.chart:not([hidden]) [data-id="${id}"]`;
  const press=id=>click(d(id));
  const query=async q=>{await p.fill(d("query"),q);await p.press(d("query"),"Enter");};
  async function change(source){
    await p.selectOption(d("source"),source);
    await p.waitForFunction(s=>window.__bloodmagic.snapshot().atlas.source===s,source);
    await ready((await snap()).view);
  }
  function screen(a,b,point){
    const k=256*2**a.zoom,y=v=>Math.asinh(Math.tan(v*Math.PI/180));
    return [b.x+b.width/2+k*(point[0]-a.center[0])/360,b.y+b.height/2+k*(y(a.center[1])-y(point[1]))/(2*Math.PI)];
  }
  const archive=(buffer,name="sample.pmtiles")=>p.setInputFiles(d("archive"),{name,buffer,mimeType:"application/octet-stream"});
  const imported=async data=>p.setInputFiles(d("geojson"),{name:"plan.geojson",buffer:Buffer.from(JSON.stringify(data)),mimeType:"application/geo+json"});

  await open(7,"streets");
  assert.ok(!requests.some(path=>/sound\.pmtiles|world\.pmtiles|relief\.pmtiles/.test(path)),"lazy sources");
  const initial=await snap();
  assert.ok(initial.plan.network>80000&&initial.plan.metres>2000&&initial.plan.vertices>160);
  const fetches=name=>requests.filter(path=>path.endsWith("/"+name+".pmtiles")).length;
  assert.equal(fetches("seattle"),1,"the bundled Seattle map uses one snapshot");
  // Disconnect after initial load. A search, new viewport, inspection and
  // exports must work without a tile server or further Blob reads.
  await p.context().setOffline(true);
  const stored=await file("Offline archive");
  assert.equal(fetches("seattle"),1,"export reuses the displayed archive without another request");
  const sample=fs.readFileSync(require("node:path").join(__dirname,"../docs/web_map_studio/data/streets/seattle.pmtiles"));
  assert.ok(stored.equals(sample),"Offline export must match the complete PMTiles archive in the studio");
  const drawn=JSON.parse(await file("All features"));
  assert.equal(drawn.features[0].geometry.type,"LineString");
  assert.match(drawn.attribution,/OpenStreetMap/);
  assert.match((await file("Path vertices")).toString(),/cumulative_m/);
  assert.equal((await file("Map image")).readUInt32BE(0),0x89504e47);
  await press("carbon");await p.fill(d("seek"),"655");
  assert.equal((await snap()).trace,.655);
  await press("trace");await p.waitForFunction(()=>window.__bloodmagic.snapshot().atlas.trace>.66);
  await press("trace");await press("paper");
  await query("Seattle Art Museum");await ready("streets");assert.ok((await snap()).pin);
  await press("use");const extended=await snap();
  assert.ok(extended.plan.points.length===4&&extended.plan.metres>initial.plan.metres);
  await press("undo");assert.equal((await snap()).plan.metres,initial.plan.metres);
  await press("redo");assert.equal((await snap()).plan.points.length,4);
  await press("inspectTile");await ready("tiles");
  const match=await snap();
  assert.equal(match.source,"seattle");assert.equal(match.tile,extended.tile);
  assert.equal(match.errors,0,await p.textContent(d("warning")));
  const xyz=await p.inputValue(d("xyz"));
  const id=await p.textContent(d("hilbert"));
  const footprint=JSON.parse(await file("Tile footprint"));
  assert.equal(String(footprint.properties.tile_id),id);
  const bytes=await file("Stored bytes");
  assert.deepEqual(require("node:zlib").gunzipSync(bytes),await file("Tile payload"));
  await press("parent");await ready("tiles");assert.notEqual((await snap()).tile,xyz);
  await press("child3");await ready("tiles");
  await p.fill(d("xyz"),id);await p.press(d("xyz"),"Enter");await ready("tiles");
  assert.equal((await snap()).tile,xyz);
  await p.fill(d("xyz"),"2/43/88");await p.press(d("xyz"),"Enter");
  assert.match(await p.textContent(d("status")),/tile ID/);
  assert.equal(fetches("seattle"),1);
  await p.context().setOffline(false);
  await change("visible");
  assert.match(await p.textContent(d("progress")),/12 \/ 12 tiles/);
  const parent=(await snap()).tile;
  await p.context().setOffline(true);
  await press("child1");await ready("tiles");
  assert.notEqual((await snap()).tile,parent);
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().atlas.pending===0);
  assert.equal((await snap()).errors,0,await p.textContent(d("warning")));
  assert.equal((await file("Tile payload")).readUInt16BE(0),0xffd8);
  assert.equal(fetches("visible"),1);
  await p.context().setOffline(false);
  await change("relief");
  assert.equal((await file("Tile payload")).readUInt32BE(0),0x89504e47);
  await change("bands");await press("rasterGrid");await press("bounds");
  await press("open");
  await archive(Buffer.from("invalid"));
  await p.waitForFunction(()=>document.querySelector('#tiles [data-id=error]').textContent.includes("PMTiles"));
  assert.equal((await snap()).source,"bands");
  // Open the saved file without any further archive fetches.
  const count=requests.length;
  await archive(stored);await p.waitForFunction(()=>window.__bloodmagic.snapshot().atlas.source==="local");await ready("tiles");
  assert.ok(!requests.slice(count).some(s=>s.endsWith(".pmtiles")));
  assert.equal((await snap()).errors,0);await widths("tiles");
  await tab(7,"streets");assert.equal((await snap()).plan.points.length,4);
  await click("#btn-reset");await ready("streets");await press("area");
  const rect=await p.locator("#streets-map").boundingBox();
  for(const [x,y] of [[.3,.27],[.55,.45],[.4,.8]])await p.touchscreen.tap(rect.x+rect.width*x,rect.y+rect.height*y);
  assert.ok((await snap()).plan.area>0);
  await press("rename");await p.fill(d("name"),"Site A");await p.press(d("name"),"Enter");
  assert.equal(JSON.parse(await file("All features")).features[1].properties.name,"Site A");
  await press("remove");await press("undo");assert.ok((await snap()).plan.area>0);
  await widths("streets");
  await tab(8,"region");
  const region=await snap(),b=await p.locator("#region-map").boundingBox();
  assert.ok(region.plan.area>2e8&&region.plan.area<3e8);
  const [x,y]=screen(region,b,region.plan.points[0]);
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-25,y-50,{steps:4});await p.mouse.up();
  assert.notEqual((await snap()).plan.area,region.plan.area);
  await press("undo");assert.equal((await snap()).plan.area,region.plan.area);
  const poly=JSON.parse(await file("All features")).features[0];
  assert.deepEqual(poly.geometry.coordinates[0][0],poly.geometry.coordinates[0].at(-1));
  await imported({type:"Point",coordinates:[-100,99]});
  await p.waitForFunction(()=>document.querySelector("#region [data-id=status]").textContent.includes("WGS"));
  assert.equal((await snap()).plan.count,2);
  await imported({type:"LineString",coordinates:[[-122.33,47.6],[-111.9,40.76],[-104.99,39.74]]});
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().atlas.source==="world"&&window.__bloodmagic.snapshot().atlas.plan.metres>1e6);
  await ready("region");assert.equal((await snap()).errors,0,await p.textContent(d("warning")));
  assert.equal(fetches("world"),1,"tiles and metadata must come from one version of the world sample");
  await press("relief");await press("carbon");
  await change("sound");assert.equal((await snap()).plan.count,2);
  await widths("region");
  assert.deepEqual(errors,[]);
  console.log("Cartography browser checks passed ("+(usingWK?"WebKit":"Chrome")+")");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(options);
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
