// Optional end-to-end checks against a local or published docs server.
// Use the same temporary playwright-core setup as check_docs_browser.cjs.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright-core");
const {laser,tiff}=require("./map_fixtures.cjs");

const base=new URL(process.argv[2]||"http://localhost:8080/");
if(!base.pathname.endsWith("/"))base.pathname+="/";
const site=new URL("web_map_studio/",base);
const archive=name=>path.join(__dirname,"../docs/web_map_studio/data/",name+".pmtiles");
const upload=(name,buffer)=>({name,buffer,mimeType:"application/octet-stream"});

async function check(page){
  const errors=[];
  let codecRequests=0;
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  page.on("request",r=>{
    const url=new URL(r.url());
    if(url.pathname.endsWith("/map_laz.wasm"))codecRequests++;
    if(/^https?:/.test(url.protocol) && url.origin!==site.origin)errors.push("Unexpected request "+url.href);
  });
  page.setDefaultTimeout(15000);
  const state=()=>page.evaluate(()=>window.__bloodmagic.snapshot().survey);
  const ready=async()=>{
    await page.waitForFunction(()=>{
      const s=window.__bloodmagic?.snapshot()?.survey;
      return s?.error || s?.ready && !s.rendering;
    });
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal((await state()).error,null);
  };
  const click=selector=>page.click(selector);
  const tab=async id=>{
    await click(`[data-mode="${id}"]`);
    if(id<=2 || id===5)await ready();
  };
  const download=async key=>{
    await click("#export-btn");
    const [item]=await Promise.all([page.waitForEvent("download"),click("#download-"+key)]);
    return fs.readFileSync(await item.path());
  };
  const open=async(key,files,as="survey",expectedError=null)=>{
    await click("#layers-btn");
    await page.selectOption("#open-as",as);
    await page.setInputFiles("#"+key+"-file",files);
    await page.waitForFunction(()=>!document.querySelector("#data-dialog").open ||
      document.querySelector("#file-message").hasAttribute("data-error"));
    if(expectedError){
      assert.match(await page.textContent("#file-message"),expectedError);
      await page.keyboard.press("Escape");
      await page.locator("#data-dialog").waitFor({state:"hidden"});
    }else{
      assert.equal(await page.isVisible("#data-dialog"),false,await page.textContent("#file-message"));
      await ready();
    }
  };
  await page.goto(site.href);
  await ready();
  const start=await state();
  assert.equal(start.dataset,"sample");assert.equal(start.layer,"slate");
  assert.ok(Math.abs(start.distance-12491.88260589)<.001);
  assert.ok(Math.abs(start.elevation-2490.82074)<.001);
  const png=await download("image");
  assert.equal(png.readUInt32BE(0),0x89504e47);
  const {readTiff}=await import("../docs/web_map_studio/geotiff.js");
  const elevation=await readTiff(new Blob([await download("dem")]));
  assert.equal(elevation.width,2048);assert.equal(elevation.height,1536);
  assert.equal(elevation.epsg,3857);assert.equal(elevation.vertical,5703);
  assert.equal(elevation.verticalUnit,9001);
  const view=await readTiff(new Blob([await download("view")]));
  const [west,dx,,north,,dy]=view.transform;
  assert.equal(view.epsg,3857);
  const [lon,lat]=start.center;
  assert.ok(Math.abs(west+dx*view.width/2-6378137*lon*Math.PI/180)<1e-6);
  assert.ok(Math.abs(north+dy*view.height/2-6378137*Math.asinh(Math.tan(lat*Math.PI/180)))<1e-6);
  const csv=(await download("profile")).toString().trim().split(/\r?\n/);
  assert.equal(csv.length,946);assert.equal(csv[473].split(",")[3],"1995.85");
  const geo=JSON.parse(await download("geo"));
  assert.equal(geo.features[0].properties.vertical_datum,"NAVD88");
  assert.equal(geo.features[1].geometry.coordinates.length,csv.length-1);
  await page.focus("#profile");await page.keyboard.press("Home");
  await page.waitForFunction(()=>window.__bloodmagic.snapshot().survey.elevation<1200);
  await page.keyboard.press("End");await ready();
  assert.ok(Math.abs((await state()).elevation-673.05596)<.001);
  await page.keyboard.press("Escape");
  const box=await page.locator("#field-overlay").boundingBox();
  const at=(x,y)=>[box.x+box.width*x,box.y+box.height*y];
  await click("#measure");await page.mouse.click(...at(.25,.6));
  await page.keyboard.press("Escape");assert.deepEqual((await state()).transect,start.transect);
  await click("#measure");await page.mouse.click(...at(.25,.55));await page.mouse.click(...at(.72,.52));
  assert.notEqual((await state()).distance,start.distance);
  await page.mouse.click(...at(.55,.48));await ready();
  assert.equal((await state()).pinned,true);
  await click("#compare");await ready();
  await page.mouse.move(...at(.5,.5));await page.mouse.down();
  await page.mouse.move(...at(.3,.5),{steps:6});await page.mouse.up();
  assert.ok(Math.abs((await state()).split-.3)<.01);
  await click("#compare");await click("#btn-reset");await ready();
  await page.focus("#field-overlay");await page.keyboard.press("p");
  await page.selectOption("#point-format","utm");
  assert.equal(await page.inputValue("#point-zone"),"10N");
  await page.fill("#point-name","Rim");
  await page.fill("#point-note","Check <marker> & elevation");
  await click("#point-save");await ready();
  assert.equal((await state()).points,1);
  const marks=await download("points");
  const saved=JSON.parse(marks).features[0];
  assert.deepEqual(saved.properties.note,"Check <marker> & elevation");
  assert.ok(Math.abs(saved.geometry.coordinates[0]+122.1944)<.0000001);
  await click("#points-open");await page.selectOption("#point-format","degrees");
  await page.fill("#point-lat","0");await click("#point-go");
  assert.match(await page.textContent("#point-message"),/Outside/);
  await page.getByTitle("Use Rim as A").click();await ready();
  assert.ok(Math.abs((await state()).transect[0][0]+122.1944)<.0000001);
  await click("#points-open");await page.getByTitle("Remove Rim").click();
  await click("#point-undo");assert.equal((await state()).points,1);
  await page.getByTitle("Remove Rim").click();
  await page.setInputFiles("#points-file",upload("marks.geojson",marks));
  await page.waitForFunction(()=>window.__bloodmagic.snapshot().survey.points===1);
  assert.equal(await page.locator("#point-list marker").count(),0);
  await page.keyboard.press("Escape");await click("#btn-reset");await ready();
  await tab(1);
  assert.equal((await state()).layer,"slope");
  await page.selectOption("#analysis-style","hillshade");await ready();
  await tab(2);
  for(const layer of ["ndvi","infrared","visible"]){
    await page.selectOption("#image-style",layer);await ready();
    assert.equal((await state()).layer,layer);
  }
  await click("#crater-aerial");
  await page.waitForFunction(()=>window.__bloodmagic.snapshot().survey?.dataset==="rim");
  await ready();
  const rim=await state();
  assert.equal(rim.layer,"orthophoto");assert.equal(rim.overlay,true);
  assert.ok(Math.abs(rim.distance-568.518837)<.001);
  assert.ok(Math.abs(rim.elevation-2500.632535)<.001);
  assert.equal(await page.textContent("#datum"),"NAVD88");
  const original=await readTiff(new Blob([fs.readFileSync(path.join(__dirname,"../docs/web_map_studio/data/rim-elevation.tif"))]));
  const crater=await readTiff(new Blob([await download("dem")]));
  assert.equal(crater.epsg,26910);assert.equal(crater.vertical,5703);assert.equal(crater.verticalUnit,9001);
  assert.equal(crater.width,1200);assert.equal(crater.height,1200);
  assert.deepEqual(crater.transform,original.transform);
  assert.deepEqual(crater.values,original.values);
  await click("#compare");await ready();assert.equal((await state()).compare,true);
  await click("#compare");await tab(0);assert.equal((await state()).layer,"slate");
  assert.equal(await page.inputValue("#interval"),"10");
  await tab(1);assert.deepEqual((await state()).transect,rim.transect);
  await click("#footprint");await click("#returns");await ready();
  assert.equal(await page.isVisible("#returns-mix"),true);
  await page.focus("#returns-opacity");await page.keyboard.press("ArrowRight");
  assert.equal(await page.textContent("#returns-opacity-val"),"56%");
  await click("#returns");await click("#footprint");
  await tab(5);
  await page.selectOption("#slice-direction","map");await ready();
  assert.equal((await state()).section,true);assert.equal((await state()).strip,1892);
  assert.equal(await page.isVisible("#slice-dem"),true);
  await tab(0);assert.deepEqual((await state()).transect,rim.transect);
  await page.selectOption("#scene","field");await ready();
  assert.equal((await state()).dataset,"sample");assert.equal((await state()).distance,start.distance);
  assert.equal((await state()).overlay,false);
  await tab(5);
  assert.equal((await state()).count,111554);assert.equal((await state()).epsg,6339);
  await click("#draw-strip");await ready();
  assert.equal(await page.isChecked("#returns"),true);
  await page.mouse.click(...at(.02,.43));
  assert.match(await page.textContent("#map-notice"),/within/);
  await page.mouse.click(...at(.37,.65));await page.mouse.click(...at(.62,.31));await ready();
  const linked=await state();
  assert.ok(linked.section && linked.strip>100);
  assert.equal(await page.isVisible("#slice-dem"),true);
  await click("#cloud-clip");await ready();
  const rows=(await download("stripe")).toString().trim().split(/\r?\n/);
  assert.equal(rows.length-1,linked.strip);assert.match(rows[0],/station_m,offset_m$/);
  for(const row of rows.slice(1)){
    const values=row.split(",").map(Number);
    assert.ok(values[7]>=0 && Math.abs(values[8])<=15);
  }
  await page.focus("#cloud-chart");await page.keyboard.press("Home");await ready();
  assert.ok((await state()).selected>=0);
  await click("#ground-view");await ready();assert.ok((await state()).pinned);
  await open("las",upload("invalid.las",Buffer.alloc(30)),"survey",/truncated/i);
  assert.equal((await state()).dataset,"sample");
  await open("las",upload("color.las",laser()));
  assert.equal((await state()).epsg,32610);assert.equal((await state()).count,63);
  await page.selectOption("#cloud-mode","rgb");await ready();
  assert.match(await page.textContent("#cloud-key"),/16 bits/);
  assert.equal(codecRequests,0);
  const laz=fs.readFileSync(path.join(__dirname,"fixtures/map-grid.laz"));
  await open("las",upload("color.laz",laz));
  assert.equal((await state()).epsg,32610);assert.equal((await state()).count,63);
  assert.match(await page.textContent("#tile-detail"),/LAZ/);
  assert.equal(codecRequests,1);
  await page.selectOption("#cloud-mode","rgb");await ready();
  assert.match(await page.textContent("#cloud-key"),/16 bits/);
  const invalid=laser();
  invalid[104]|=128;
  await open("las",upload("malformed.laz",invalid),"survey",/LASzip/);
  await ready();assert.equal((await state()).count,63);
  assert.equal(await page.textContent("#map-notice"),"");
  await open("raster",upload("rotated.tif",tiff({big:true})));
  const external=await state();
  assert.equal(external.dataset,"local");assert.equal(external.layer,"slate");
  assert.ok(external.elevation>90 && external.elevation<120);
  const source=await readTiff(new Blob([tiff({big:true})]));
  const output=await readTiff(new Blob([await download("dem")]));
  assert.deepEqual(output.transform,source.transform);
  assert.deepEqual(output.values,source.values);
  assert.equal(output.epsg,source.epsg);
  await open("raster",upload("no-projection.tif",tiff({epsg:0})),"survey",/EPSG/);
  assert.equal((await state()).distance,external.distance);
  await click("#layers-btn");await page.click("#data-dialog summary");
  await page.fill("#file-crs","32610");
  await page.keyboard.press("Escape");
  const photo=await page.evaluate(()=>{
    const c=document.createElement("canvas");
    c.width=c.height=8;
    const ctx=c.getContext("2d");ctx.fillStyle="#e64212";ctx.fillRect(0,0,8,8);
    return c.toDataURL("image/png").split(",")[1];
  });
  const photoFiles=[{name:"ortho.png",mimeType:"image/png",buffer:Buffer.from(photo,"base64")},
    upload("ortho.pgw",Buffer.from("10\n1\n1\n-10\n562405.5\n5115595.5\n"))];
  await open("image",photoFiles,"overlay");assert.equal((await state()).overlay,true);
  assert.equal((await state()).distance,external.distance);
  await tab(2);await click("#remove-layer");await ready();
  assert.equal((await state()).overlay,false);assert.equal((await state()).layer,"slate");
  await open("archive",archive("visible"));
  assert.equal((await state()).elevation,null);assert.equal(await page.isVisible("#measure"),true);
  assert.equal(await page.isVisible("#profile-panel"),false);
  await click("#measure");await ready();
  const photoBox=await page.locator("#field-overlay").boundingBox();
  const overImage=(x,y)=>[photoBox.x+photoBox.width*x,photoBox.y+photoBox.height*y];
  await page.mouse.click(...overImage(.4,.45));await page.mouse.click(...overImage(.6,.45));await ready();
  assert.equal(await page.textContent("#bearing"),"90.0°");
  assert.equal(await page.isVisible("#profile"),false);
  const measured=JSON.parse(await download("geo")).features[1].properties;
  assert.equal(measured.max_elevation_m,null);
  assert.ok(measured.length_m>100);
  assert.equal(measured.initial_bearing_deg,90);
  await tab(5);assert.equal(await page.textContent("#ground-view"),"Show on image");
  await click("#draw-strip");await ready();
  assert.equal((await state()).layer,"visible");assert.equal((await state()).elevation,null);
  await page.mouse.click(...overImage(.47,.56));await page.mouse.click(...overImage(.53,.44));await ready();
  assert.equal((await state()).layer,"lidar");assert.equal((await state()).section,true);
  assert.equal(await page.isVisible("#slice-dem"),false);
  await tab(2);
  assert.equal(await page.isDisabled('[data-mode="0"]'),true);
  await page.mouse.click(...at(.3,.6));assert.equal((await state()).pinned,true);
  await open("archive",archive("relief"));
  assert.equal((await state()).layer,"slate");
  assert.equal(await page.textContent("#datum"),"NAVD88");
  assert.ok((await state()).elevation>0);
  await open("archive",archive("visible"),"overlay");
  await click("#compare");await ready();assert.equal((await state()).compare,true);
  await page.selectOption("#scene","island");
  assert.equal((await state()),null);assert.ok(await page.isVisible("#stage"));
  for(const id of [3,4]) {
    await tab(id);
    assert.equal(await page.evaluate(()=>window.__bloodmagic.snapshot().mode),id);
  }
  await click('[data-mode="0"]');await page.selectOption("#scene","field");await ready();
  for(const width of [320,393,768,841,1024,1280]){
    await page.setViewportSize({width,height:820});await ready();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(await page.locator(".map-frame").isVisible());
  }
  const regional=[];
  page.on("request",r=>{if(r.url().endsWith(".pmtiles"))regional.push(r.url());});
  await page.setViewportSize({width:393,height:852});
  await page.goto(site.href+"?scene=rim&mode=2");await ready();
  assert.equal((await state()).dataset,"rim");assert.equal((await state()).layer,"orthophoto");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),393);
  assert.deepEqual(regional,[]);
  const detail="**/rim-elevation.tif";
  await page.route(detail,request=>request.abort());
  await page.goto(site.href+"?scene=rim");
  await page.locator("#file-message[data-error]").waitFor();
  assert.match(await page.textContent("#file-message"),/Crater survey unavailable/);
  await page.keyboard.press("Escape");await ready();
  assert.equal((await state()).dataset,"sample");
  await page.unroute(detail);
  await page.selectOption("#scene","rim");
  await page.waitForFunction(()=>window.__bloodmagic.snapshot().survey?.dataset==="rim");
  await ready();assert.equal((await state()).layer,"slate");
  await page.setViewportSize({width:1280,height:820});
  await page.goto(site.href+"?mode=5");await ready();
  assert.equal((await state()).layer,"lidar");assert.equal((await state()).epsg,6339);
  await tab(0);assert.equal((await state()).layer,"slate");
  assert.deepEqual(errors,[]);
  console.log("Map Atlas passed. Verified field analysis, profiles, exports, linked LiDAR sections, imports, mobile layouts and legacy scenes.");
}

async function main(){
  const browser=await chromium.launch({channel:"chrome"});
  try{
    const page=await browser.newPage({viewport:{width:1536,height:920},reducedMotion:"reduce"});
    await check(page);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
