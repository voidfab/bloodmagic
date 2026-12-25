// Run against docs served at the base URL using playwright-core.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit}=require("playwright-core");
const base=new URL("web_blueprint_studio/",(process.argv[2]||"http://localhost:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";

async function run(browser){
  const p=await browser.newPage({viewport:{width:1540,height:960},reducedMotion:"reduce",hasTouch:true});
  p.setDefaultTimeout(40000);
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
  p.on("request",r=>{
    const u=new URL(r.url());
    if(!u.protocol.startsWith("http"))return;
    if(u.origin!==base.origin||r.method()!=="GET")errors.push(r.url());
    requests.push(u.pathname);
  });
  const snapshot=()=>p.evaluate(()=>window.__bloodmagic.snapshot());
  const state=async()=>(await snapshot()).facility;
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const ctl=id=>p.locator("#fac-"+id);
  const click=async id=>{await ctl(id).click();await frame();};
  const choose=async tag=>{await p.locator('[data-tag="'+tag+'"]').click();await frame();};
  const option=async(id,v)=>{await ctl(id).selectOption(String(v));await frame();};
  const view=async v=>{await p.locator('button[data-scene="'+v+'"]').click();await frame();};
  const pane=async v=>{await p.locator('button[data-pane="'+v+'"]').click();await frame();};
  async function survey(){
    await p.waitForFunction(()=>{
      const data=window.__bloodmagic?.snapshot().facility?.survey;
      return data?.mode&&!data.busy;
    },null,{timeout:60000});
    await frame();
    return (await state()).survey;
  }
  const action=async key=>{
    await p.locator("button[data-ground="+key+"]").click();
    const data=await survey();
    assert.equal(data.error,null);return data;
  };
  async function download(id){
    const [d]=await Promise.all([p.waitForEvent("download"),ctl(id).click()]);
    assert(!await d.failure());return fs.readFileSync(await d.path());
  }
  const output=async id=>{await click("export");return download(id);};
  const mapPoint=async(u,v)=>{
    const b=await ctl("map").boundingBox();
    await p.mouse.click(b.x+b.width*u,b.y+b.height*v);await frame();
  };
  async function layout(width,height=850){
    await p.setViewportSize({width,height});await frame();
    const screen=await p.evaluate(()=>{
      const map=document.getElementById("fac-map").getBoundingClientRect();
      const ids=[...document.querySelectorAll("[id]")].map(e=>e.id);
      return [document.documentElement.scrollWidth,map.width,map.height,ids.filter((v,i)=>ids.indexOf(v)!==i)];
    });
    assert.ok(screen[0]<=width+1,JSON.stringify(screen));
    assert.ok(screen[1]>254&&screen[2]>=118,JSON.stringify(screen));
    assert.deepEqual(screen[3],[]);
  }
  await p.goto(base+"?site=campus");await ctl("map").waitFor();
  const first=await survey();
  assert.equal(first.loaded,20769);
  assert.equal(first.routes,5);
  assert.equal(first.codes.terrain,26910);
  assert(!requests.some(s=>/rim-aerial|returns\.laz/.test(s)));
  assert.equal((await state()).devices,256);
  assert.equal((await snapshot()).levels.length,6);
  let data=await action("imagery");
  assert(data.terrain&&data.imagery);
  data=await action("points");assert.equal(data.count,118447);
  assert.deepEqual(data.codes,{terrain:26910,points:6339,imagery:32610});
  for(const w of [320,390,768,955,956,1024,1180,1440])await layout(w);
  await pane("layers");
  for(const [key,prop] of [["bare","ground"],["contours","contours"],["parcel","parcel"],["services","services"]]){
    const box=p.locator('input[data-ground="'+key+'"]');
    assert.equal(await box.isChecked(),data[prop]);
    await box.click();assert.notEqual((await state()).survey[prop],data[prop]);
    await box.click();
  }
  await click("cut");await option("axis","z");
  await ctl("station").fill("700");assert.equal((await state()).axis,"z");
  await click("reverse");await view("section");assert.equal((await state()).axis,"y");
  await option("axis","x");await ctl("width").fill("4.75");await ctl("width").blur();
  assert.equal((await state()).band,4.75);await view("model");await click("cut");
  await click("solo");assert((await state()).solo);await click("solo");

  await pane("devices");await option("scope","all");await option("group","security");
  await ctl("search").fill("Entrance cam");assert.equal(await p.locator(".fac-item").count(),1);
  await choose("CAM-201");assert.equal((await state()).focus,"CAM-201");
  await click("locate");const close=(await state()).zoom;
  await click("locate");assert.equal((await state()).zoom,close);
  await click("fit");
  await click("inspect");await click("context");await click("face");await click("above");
  await layout(390);await click("dismiss");await layout(1500,980);
  const camera=(await state()).selected;
  await click("lens");await ctl("lens-view").waitFor();
  for(const width of [320,390,768,1350])await layout(width);
  await click("lens-tags");await click("lens-xray");
  await ctl("field").fill("58");await ctl("heading").fill("308");await ctl("tilt").fill("-21");
  assert.deepEqual((await state()).selected,camera,"Aim is staged");
  await click("lens-reset");assert(await ctl("lens-apply").isDisabled());
  await ctl("lens-view").focus();await p.keyboard.press("ArrowUp");await frame();
  assert.equal(await ctl("tilt").inputValue(),String(camera.tilt+1));
  await ctl("field").fill("70");
  const lensPng=await download("lens-png");
  assert.equal(lensPng.readUInt32BE(16),4096);assert.equal(lensPng.readUInt32BE(20),2304);
  await click("lens-apply");
  assert.equal((await state()).selected.fov,70);
  await click("undo");await choose("CAM-201");assert.deepEqual((await state()).selected,camera);
  await click("redo");await choose("CAM-201");assert.equal((await state()).selected.fov,70);
  await ctl("search").fill("");await option("group","");
  await choose("OH-201");await click("inspect");await ctl("travel-input").fill("18");
  await click("travel-save");assert.equal((await state()).selected.opening,18);
  await click("undo");await choose("OH-201");assert.equal((await state()).selected.opening,35);
  await click("redo");await choose("OH-201");assert.equal((await state()).selected.opening,18);

  await click("new");await option("kind","air");await ctl("tag").fill("cam-201");
  await click("apply");assert.match(await ctl("error").innerText(),/unique/i);
  await ctl("tag").fill("AQ-LOCAL");await ctl("zone").fill("North well");
  await ctl("mount").fill("1.3");await ctl("turn").fill("45");await click("apply");
  assert.equal((await state()).placing,"air");
  await mapPoint(.55,.52);
  const added=await state();
  assert.equal(added.focus,"AQ-LOCAL");assert.equal(added.devices,257);
  assert.equal(added.point[2],1.3);
  await click("move");await mapPoint(.66,.41);
  assert.notDeepEqual((await state()).point,added.point);
  await click("edit");await ctl("x").fill("12.25");await ctl("y").fill("17.5");
  await click("apply");assert.deepEqual((await state()).point,[12.25,17.5,1.3]);
  await click("edit");await click("copy");await mapPoint(.62,.55);
  assert.equal((await state()).devices,258);
  assert.notEqual((await state()).focus,"AQ-LOCAL");
  await click("edit");await click("remove");assert.equal((await state()).devices,257);

  await view("eye");await option("stops","2");await click("xray");
  assert((await state()).xray);
  for(let i=0;i<8;i++)await click("plus");
  assert.equal((await state()).zoom,5);
  await click("minus");assert((await state()).zoom<5);
  for(let i=0;i<9;i++)await click("minus");
  assert.equal((await state()).zoom,.58);
  await click("plus");assert((await state()).zoom>.58);
  const eye=(await state()).eye;
  await ctl("map").focus();await p.keyboard.press("w");
  assert.notEqual((await state()).eye.y,eye.y);
  await click("save-stop");await ctl("view-name").fill("Field review");await ctl("height").fill("1.86");
  await ctl("pitch").fill("-5");await p.locator("#fac-viewpoint button.primary").click();
  await frame();assert.equal((await state()).eye.height,1.86);
  await option("stops","0");await option("stops","9");assert.equal((await state()).eye.height,1.86);
  await layout(320,700);await layout(1024,768);await layout(1620,1020);
  await ctl("mini").click();assert.equal((await state()).eye.index,-1);
  await view("model");await pane("survey");
  const routes=await download("export-routes");assert.equal(JSON.parse(routes).features.length,5);
  await click("import-routes");
  await ctl("route-file").setInputFiles({name:"utility.geojson",mimeType:"application/geo+json",buffer:routes});
  await p.locator("#fac-route-form button.primary").click();
  await ctl("dialog").waitFor({state:"hidden"});
  assert.equal((await state()).survey.routes,10);await click("undo");assert.equal((await state()).survey.routes,5);

  // Reopen the published local files without the example's frame settings.
  const fixture=(...parts)=>path.resolve(__dirname,"../docs",...parts);
  const sample=(file)=>fixture("web_blueprint_studio","samples",file);
  await click("clear");
  const layer=async(kind,files,epsg)=>{
    await click("load");await option("input",kind);await ctl("files").setInputFiles(files);
    await ctl("zero").fill("2242");await ctl("epoch").fill("2010");await ctl("assume").check();
    if(epsg)await ctl("epsg").fill(epsg);
    await p.locator("#fac-import button.primary").click();
    return survey();
  };
  const ground=await layer("terrain",sample("cascade-ground.tif"));
  assert.equal(ground.error,null);assert.equal(ground.loaded,20769);
  const names=["jpg","jgw"].map(ext=>fixture("web_map_studio","data","rim-aerial."+ext));
  const aerial=await layer("imagery",names,"32610");
  assert.equal(aerial.error,null);assert(aerial.imagery&&aerial.terrain);
  const cloud=await layer("points",sample("cascade-returns.laz"),"6339");
  assert.equal(cloud.error,null);assert.equal(cloud.count,118447);
  assert.equal((await layer("terrain",sample("cascade-returns.laz"))).count,118447);
  assert((await state()).survey.error);
  await click("reset");await survey();
  const png=await output("snapshot");
  assert.equal(png.readUInt32BE(0),0x89504e47);
  assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),4096);
  const project=await output("project"),doc=JSON.parse(project);
  assert.equal(doc.levels[1].views.at(-1).name,"Field review");
  assert(!project.includes("cascade-ground.tif"));
  assert.equal(doc.context.length,5);
  const csv=(await output("csv")).toString();
  assert.equal(csv.trim().split("\r\n").length,258);
  assert(csv.includes("AQ-LOCAL"));
  const geo=JSON.parse(await output("geo"));
  assert.equal(geo.features.length,257);
  const lensData=geo.features.find(f=>f.properties.name==="CAM-201").properties;
  assert.equal(lensData.hfov_deg,70);assert.equal(lensData.tilt_deg,camera.tilt+1);
  assert.equal(geo.features.find(f=>f.properties.name==="AQ-LOCAL").properties.local_z_m,1.3);

  await click("export");await click("plot");
  await ctl("proof").locator("svg").waitFor();
  const svg=(await download("svg")).toString();
  assert.match(svg,/A-101/);assert.match(svg,/AQ-LOCAL/);
  await click("next");await click("prev");await click("paper");await click("enlarge");
  await layout(320,700);await layout(1520,980);
  await p.evaluate(()=>{window.print=()=>{window.pageCount=document.querySelectorAll("#fac-book>svg").length;};});
  await click("print-all");
  await p.waitForFunction(()=>window.pageCount);
  assert.equal(await p.evaluate(()=>window.pageCount),15);
  await p.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
  await click("dismiss");await click("editor");await p.click("#open");await p.click("#blank");
  await p.click("#open");await p.setInputFiles("#file",{name:"reopen.blueprint.json",mimeType:"application/json",buffer:project});
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().title==="Cascade 17");
  await p.click("#facility");await ctl("map").waitFor();await survey();
  assert.equal((await state()).devices,257);
  await choose("AQ-LOCAL");assert.deepEqual((await state()).point,[12.25,17.5,1.3]);
  await choose("CAM-201");assert.equal((await state()).selected.fov,70);

  await p.goto(base+"?site=campus&view=drawings&sheet=C-101");
  await ctl("proof").locator(":scope>svg").waitFor();
  assert.match(await ctl("proof").textContent(),/USGS 3DEP/);
  assert.match(await ctl("proof").textContent(),/NAVD88/);
  assert.match(await ctl("proof").textContent(),/1 : 200/);
  await p.goto(base+"?site=campus&view=lens&tag=CAM-301");await ctl("lens-view").waitFor();
  assert.equal((await state()).focus,"CAM-301");
  await p.goto(base+"?site=campus&view=walk&reduced=1");await ctl("walk").waitFor();
  await survey();
  const arrival=(await state()).eye;
  assert.equal((await state()).walk.total,8);
  assert.equal((await state()).walk.playing,false);
  for(const w of [320,390,760,957,1141,1440])await layout(w,870);
  await click("walk-play");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().facility.walk?.progress>.02);
  await click("walk-play");
  assert.equal((await state()).walk.playing,false);
  await ctl("walk-seek").fill("840");await frame();
  assert((await state()).eye.y>arrival.y+4);
  for(let i=1;i<=4;i++)await click("walk-next");
  assert.equal((await state()).eye.level,2);
  await click("walk-prev");assert.equal((await state()).eye.level,1);
  await ctl("map").focus();await p.keyboard.press("w");await frame();
  assert.equal((await state()).walk,null);
  await option("stops","2");
  await ctl("map").focus();await p.keyboard.press("w");await frame();
  const end=(await state()).eye;
  await click("save-stop");await option("walk-end","0");
  await ctl("viewpoint").locator("button.primary").click();await frame();
  await click("start-walk");assert.equal((await state()).walk.playing,false);
  assert.equal((await state()).walk.total,9);
  await ctl("walk-seek").fill("1000");await frame();
  assert(Math.abs((await state()).eye.y-end.y)<1e-5);
  await click("walk-close");await click("undo");await click("start-walk");
  assert.equal((await state()).walk.total,8);await click("walk-close");

  await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(k,...args){return k==="webgl2"?null:get.call(this,k,...args);};
  });
  await p.goto(base+"?site=campus&view=eye&level=3");await ctl("map").waitFor();
  assert.equal((await survey()).mode,"wire");assert.equal((await state()).view,"eye");
  assert.equal((await state()).eye.level,2);
  await view("model");await action("imagery");await action("points");await view("section");
  await layout(393,844);
  assert.deepEqual(errors,[]);
  console.log("Cascade 17 passed ("+(usingWK?"WebKit":"Chrome")+"). Camera aim and walkthrough, survey and fallback, 256 placements, door travel, edits, routes, 15 sheets, exports and reload.");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
