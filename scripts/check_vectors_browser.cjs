// Run with the optional playwright-core setup used by check_docs_browser.cjs.
const {chromium,webkit}=require("playwright-core");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const site=new URL("web_map_studio/",(process.argv[2]||"http://localhost:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";
const options=usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"};

async function run(browser){
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",hasTouch:true});
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url()+" "+r.status());});
  p.on("request",r=>{
    const u=new URL(r.url());
    if(/^https?:/.test(u.protocol)&&u.origin!==site.origin)errors.push(u.href);
    requests.push(u.pathname);
  });

  const timeout=site.protocol==="https:"?60000:20000;
  p.setDefaultTimeout(timeout);
  const page=new URL("cartography.html?mode=7",site);
  const fetches=name=>requests.filter(path=>path.endsWith("/"+name+".pmtiles")).length;
  const key=k=>p.keyboard.press(k),click=(x,y)=>p.mouse.click(x,y);
  const canvas=p.locator("canvas[data-blood]"),live=p.locator("[data-blood-live]");
  const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const wait=async text=>{
    try{await live.filter({hasText:text}).waitFor({state:"attached"});}
    catch(e){throw Error("Expected "+text+" in "+await live.textContent(),{cause:e});}
    return live.textContent();
  };
  const save=async(row,suffix)=>{
    await canvas.focus();await key("e");await wait("EXPORT");
    const [item]=await Promise.all([p.waitForEvent("download"),click(720,254+52*row)]);
    assert.ok(item.suggestedFilename().endsWith(suffix),item.suggestedFilename());
    await frame();
    return fs.readFileSync(await item.path());
  };
  const plan=async()=>JSON.parse(await save(1,".geojson"));
  const find=async(q,tiles=false)=>{
    await canvas.focus();await key("/");await wait(tiles?"TILE ADDRESS":"FIND A PLACE");
    await p.keyboard.insertText(q);await wait(q);await key("Enter");
  };
  const input=p.locator("input[data-blood-file]");
  const imported=async data=>input.setInputFiles({name:"study.geojson",mimeType:"application/geo+json",
    buffer:Buffer.from(JSON.stringify(data))});
  const change=async(index,title)=>{
    await canvas.focus();await key("o");await wait("MAP SOURCE");
    await click(720,273+51*index);await wait("Tiles. "+title+". Zoom");
  };
  const widths=async()=>{
    for(const width of [320,393,768,841,1024,1280,1440]){
      const height=width===1440?900:820;
      await p.setViewportSize({width,height});await frame();
      assert.deepEqual(await canvas.evaluate(c=>[document.documentElement.scrollWidth,c.clientWidth,c.clientHeight]),
        [width,width,height]);
    }
  };

  await p.goto(page.href);await wait("183 nodes");
  assert.equal(fetches("seattle"),1);
  assert.equal(requests.filter(s=>s.endsWith(".pmtiles")).length,1);
  // Exercise the actual downloads and live announcements with the network disconnected.
  await p.context().setOffline(true);
  const stored=await save(3,".pmtiles");
  const sample=fs.readFileSync(require("node:path").join(__dirname,"../docs/web_map_studio/data/streets/seattle.pmtiles"));
  assert.ok(stored.equals(sample));
  const initial=await plan(),walk=initial.features[0];
  assert.match(initial.attribution,/OpenStreetMap/);
  assert.equal(walk.geometry.type,"LineString");
  assert.equal(walk.geometry.coordinates.length,183);
  assert.ok(Math.abs(walk.properties.metres-2007.899)<.01);
  assert.match((await save(2,".csv")).toString(),/cumulative_m/);
  assert.equal((await save(0,".png")).readUInt32BE(0),0x89504e47);
  await key("l");await wait("MAP LAYERS");await click(720,326);await key("Escape");
  await wait("183 nodes");assert.equal(new URL(p.url()).searchParams.get("style"),"carbon");
  await click(665,835);const at=await wait("along route");
  await key("Space");await frame();await frame();await key("Space");
  assert.notEqual(await wait("along route"),at);
  await key("l");await wait("MAP LAYERS");await click(837,326);await key("Escape");
  await wait("183 nodes");assert.equal(new URL(p.url()).searchParams.get("style"),"paper");
  await find("Seattle Art Museum");await wait("Seattle Art Museum.");
  await key("Enter");await wait("4 stops");
  const extended=(await plan()).features[0];
  assert.equal(extended.properties.stops.length,4);assert.ok(extended.properties.metres>walk.properties.metres);
  await key("z");await wait("183 nodes");assert.deepEqual((await plan()).features[0],walk);
  await key("y");await wait("4 stops");
  await key("i");const inspected=await wait("Tiles. Seattle.");
  const {properties:{xyz,tile_id}}=JSON.parse(await save(2,".geojson"));
  assert.ok(inspected.includes(xyz)&&inspected.includes("ID "+tile_id));
  const bytes=await save(0,".mvt.gz");assert.ok(stored.indexOf(bytes)>0);
  assert.deepEqual(require("node:zlib").gunzipSync(bytes),await save(1,".mvt"));
  await click(312,835);await frame();assert.ok(!(await live.textContent()).includes(xyz));
  await click(1369,335);await frame();
  await find(String(tile_id),true);await wait("ID "+tile_id);
  await find("2/43/88",true);await wait("numeric tile ID");
  await key("Escape");assert.equal(fetches("seattle"),1);
  await p.context().setOffline(false);


  await change(3,"St. Helens · Imagery");
  await p.context().setOffline(true);
  assert.equal((await save(1,".jpg")).readUInt16BE(0),0xffd8);
  const photo=await save(0,".bin");assert.ok(photo.equals(await save(1,".jpg")));
  assert.equal(fetches("visible"),1);
  await p.context().setOffline(false);
  await change(4,"St. Helens · Terrarium");
  assert.equal((await save(1,".png")).readUInt32BE(0),0x89504e47);
  await change(5,"St. Helens · Spectral");
  assert.equal((await save(1,".png")).readUInt32BE(0),0x89504e47);
  await key("f");await frame();
  const archive=buffer=>input.setInputFiles({name:"sample.pmtiles",mimeType:"application/octet-stream",buffer});
  const prior=p.url();
  await archive(Buffer.alloc(800));await wait("PMTiles v3");
  assert.match(await live.textContent(),/Spectral/);
  const count=requests.length;
  await archive(stored);await wait("Custom archive ready");await frame();
  assert.equal(p.url(),prior);
  assert.ok(!requests.slice(count).some(s=>s.endsWith(".pmtiles")));
  await widths();
  await canvas.focus();await key("1");await wait("4 stops");
  assert.deepEqual((await plan()).features[0],extended);
  await key("r");await wait("4 stops");
  await click(1296,740);await wait("Drawing.");
  for(const [x,y] of [[308,275],[587,442],[415,653]])await p.touchscreen.tap(x,y);
  await key("Escape");await frame();
  const area=(await plan()).features.at(-1);
  assert.equal(area.geometry.type,"Polygon");assert.ok(area.properties.area_m2>0);
  await click(1392,119);await wait("EDIT FEATURE");
  await p.keyboard.insertText("Site A");await wait("Site A");await key("Enter");await frame();
  assert.equal((await plan()).features.at(-1).properties.name,"Site A");
  await key("z");await frame();assert.deepEqual((await plan()).features.at(-1),area);
  await key("y");await wait("Site A");
  await widths();
  await canvas.focus();await key("2");await wait("Central Sound");
  const sound=await plan(),poly=sound.features[0];
  assert.ok(poly.properties.area_m2>2e8&&poly.properties.area_m2<3e8);
  const ring=poly.geometry.coordinates[0];
  assert.deepEqual(ring[0],ring.at(-1));
  const params=new URL(p.url()).searchParams;
  const k=256*2**Number(params.get("zoom")),lat=y=>Math.asinh(Math.tan(y*Math.PI/180));
  const x=532.8+k*(ring[0][0]-Number(params.get("lon")))/360;
  const y=428+k*(lat(Number(params.get("lat")))-lat(ring[0][1]))/(2*Math.PI);
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-25,y-50,{steps:4});await p.mouse.up();
  await frame();assert.notEqual((await plan()).features[0].properties.area_m2,poly.properties.area_m2);
  await key("z");await frame();assert.deepEqual(await plan(),sound);
  await imported({type:"Point",coordinates:[-100,99]});await wait("Web Mercator");
  assert.deepEqual(await plan(),sound);
  const link=p.url();
  await imported({type:"LineString",coordinates:[[-122.33,47.6],[-111.9,40.76],[-104.99,39.74]]});
  assert.match(await wait("Imported one feature"),/Region\. World\./);
  assert.equal(p.url(),link);
  assert.ok((await plan()).features.at(-1).properties.metres>1e6);
  assert.equal(fetches("world"),1);
  await key("o");await wait("MAP SOURCE");await click(720,324);await wait("Central Sound");
  assert.deepEqual(await plan(),sound);
  await widths();

  assert.deepEqual(errors,[]);
  console.log("Cartography browser checks passed ("+(usingWK?"WebKit":"Chrome")+")");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(options);
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
