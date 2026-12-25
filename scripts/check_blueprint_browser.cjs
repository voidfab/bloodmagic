// Run with playwright-core (see the industrial component guide).
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit}=require("playwright-core");
const base=new URL("web_blueprint_studio/",(process.argv[2]||"http://localhost:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";

async function run(browser){
  const p=await browser.newPage({viewport:{width:1540,height:960},reducedMotion:"reduce",hasTouch:true});
  p.setDefaultTimeout(25000);
  const tileReady=async()=>{
    try{
      await p.waitForFunction(()=>document.querySelector("#siteMap")?.getAttribute("aria-busy")==="false",
        null,{timeout:base.hostname==="localhost"||base.hostname==="127.0.0.1"?15000:60000});
    }catch(e){
      console.error("Site map",await p.textContent("#siteStatus"),await p.textContent("#siteNote"),errors);
      throw e;
    }
  };
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
  p.on("request",r=>{
    const url=new URL(r.url());
    if(!url.protocol.startsWith("http"))return;
    if(url.origin!==base.origin||r.method()!=="GET")errors.push(r.url());
    requests.push(url.pathname);
  });
  const state=()=>p.evaluate(()=>window.__bloodmagic.snapshot());
  const delay=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const click=async sel=>{await p.click(sel);await delay();};
  const trigger=async(id,value)=>{
    await p.evaluate(([key,v])=>window.__bloodmagic.setValue(key,v),[id,value]);await delay();
  };
  const open=async(mode=0)=>{
    await p.goto(base+"?mode="+mode);
    await p.waitForFunction(()=>window.__bloodmagic?.snapshot().ready);
    await delay();
  };
  async function screen(x,y){
    const {plan:v}=await state(),r=await p.locator("#plan").boundingBox();
    return [r.x+v.x+v.k*x,r.y+v.y-v.k*y];
  }
  const mark=async(x,y)=>{await p.mouse.click(...await screen(x,y));await delay();};
  const tool=t=>click("[data-tool="+t+"]");
  const view=v=>click("button[data-view="+v+"]");
  async function download(id){
    await click("#export");await p.waitForSelector("#"+id);
    if(id.endsWith("PNG"))await trigger("size",2048);
    const [item]=await Promise.all([p.waitForEvent("download"),p.click("#"+id)]);
    return fs.readFileSync(await item.path());
  }
  async function importFile(name,buffer,dest="project",mimeType="application/octet-stream"){
    await click("#open");await p.selectOption("#destination",dest);
    await p.setInputFiles("#file",{name,mimeType,buffer});await delay();
  }
  async function valid(){
    await p.waitForFunction(()=>!document.querySelector("dialog").open||!document.querySelector("#error").hidden);
    assert.equal(await p.isVisible("#error"),false,await p.textContent("#error"));await delay();
  }
  async function checkWidths(){
    for(const width of [320,375,393,601,730,768,920,921,1024,1121,1280,1540]){
      await p.setViewportSize({width,height:width<1280?820:960});await delay();
      const bad=await p.evaluate(()=>[...document.querySelectorAll("html,.bar,.tools,.cap,.checks,aside section,.row,.floor,footer")]
        .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className||el.tagName));
      assert.deepEqual(bad,[],"Layout overflow at "+width);
    }
  }


  async function sheetCheck(){
    await p.goto(base+"?site=sheet");
    await p.waitForSelector("#siteLayer",{timeout:60000});await tileReady();await delay();
    const initial=await state();
    assert.equal(initial.site.sample,true);
    assert.equal(initial.levels.length,3);assert.equal(initial.active,1);
    assert.equal(initial.levels.reduce((n,l)=>n+l.edges,0),358);
    for(const l of initial.levels){
      assert.deepEqual(l.image,[2400,3000]);assert.ok(l.calibrated);
      assert.equal(l.registration.scale,1/60);
    }
    assert.equal(await p.inputValue("#siteAngle"),"270");
    const luminance=()=>p.evaluate(()=>{
      const c=document.getElementById("siteBase");
      // Read a copy. Repeated readback of the live canvas can switch its
      // drawing backend and change antialiasing on the base map.
      const sample=document.createElement("canvas");
      sample.width=c.width;sample.height=c.height;
      const ctx=sample.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(c,0,0);
      const data=ctx.getImageData(0,0,c.width,c.height).data;
      let sum=0;
      for(let i=0;i<data.length;i+=28)sum+=data[i]+data[i+1]+data[i+2];
      return sum;
    });
    const ink=await luminance();
    await trigger("siteLayer","off");await tileReady();
    assert.ok(await p.isDisabled("#siteFade"));
    const off=await luminance();assert.ok(ink>off);
    await trigger("siteLayer","paper");await trigger("siteFade",100);await tileReady();
    assert.ok(await luminance()>ink);
    await trigger("siteFade",0);await tileReady();
    assert.equal(await luminance(),off);
    await trigger("siteFade",60);await click("#siteWire");await tileReady();
    await trigger("siteLevel",2);await tileReady();
    const upper=await luminance();
    await trigger("siteLayer","off");await tileReady();assert.ok(await luminance()<upper);
    await trigger("siteLayer","paper");await tileReady();
    const [out]=await Promise.all([p.waitForEvent("download"),p.click("#siteImage")]);
    const png=fs.readFileSync(await out.path());
    assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),4096);
    await click("#sitePair");await tileReady();
    assert.equal(await p.textContent("#matchDifference"),"0.000 m");
    await click("#matchBack");await tileReady();
    assert.equal(await p.getAttribute("#siteWire","aria-pressed"),"true");
    for(const width of [320,393,511,615,805,811,980,1050,1250,1251,1432]){
      await p.setViewportSize({width,height:842});await delay();
      const fit=await p.evaluate(()=>[".site-source","#siteSheetTools","#dialogBody"].every(
        s=>{const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+2;}));
      assert.ok(fit,"Overlay controls at "+width);
      assert.ok((await p.locator("#siteFade").boundingBox()).width>=80);
    }
    await click("#dismiss");await valid();
    const project=await download("project");
    assert.equal(JSON.parse(project).references.length,3);
    await importFile("sheets.blueprint.json",project);await valid();
    assert.deepEqual((await state()).levels,initial.levels);
    await click("#open");await click("#placedPDF");await p.waitForSelector("#siteLayer",{timeout:60000});
    await tileReady();await click("#dismiss");await valid();
    await click("#undo");assert.deepEqual((await state()).levels,initial.levels);
  }

  async function controlCheck(){
    await p.goto(base+"?site=match");await tileReady();await delay();
    const get=async id=>+await p.inputValue("#"+id);
    const diff=async()=>parseFloat(await p.textContent("#matchDifference"));
    const b=await get("matchBLAT");
    assert.equal(await diff(),0);
    assert.match(await p.textContent("#matchPlanM"),/46.648 m/);
    assert.match(await p.textContent("#matchBearing"),/^270\.000/);
    const original=await state();
    await trigger("matchBLAT",b+.00005);
    assert.ok(Math.abs(await diff()-3.089)<.002);
    await trigger("matchBLAT",100);
    assert.ok(await p.isDisabled("#matchUse"));
    await trigger("matchBLAT",b);
    assert.equal(await diff(),0);
    await click("#matchReset");
    assert.ok(await p.isDisabled("#matchUse"));
    await click("#matchSnap");assert.equal(await p.getAttribute("#matchSnap","aria-pressed"),"false");
    await click("#matchSnap");
    // Exercise both canvases and correct a geographic mark by dragging.
    const plan=await p.locator("#matchPlan").boundingBox(),map=await p.locator("#siteMap").boundingBox();
    const pick=async(r,x,y)=>{await p.mouse.click(r.x+r.width*x,r.y+r.height*y);await delay();};
    await pick(plan,.27,.8);await pick(map,.77,.6);
    assert.equal(await p.getAttribute("#pickB","aria-pressed"),"true");
    await pick(plan,.71,.23);await pick(map,.21,.32);
    assert.ok(await p.isEnabled("#matchUse"));
    const before=await get("matchBLON");
    await p.mouse.move(map.x+map.width*.21,map.y+map.height*.32);await p.mouse.down();
    await p.mouse.move(map.x+map.width*.24,map.y+map.height*.31,{steps:4});await p.mouse.up();await delay();
    assert.ok(await get("matchBLON")>before);
    await click("#matchBack");await tileReady();
    assert.equal(await get("siteAngle"),270);
    await click("#sitePair");await tileReady();assert.equal(await diff(),0);
    for(const width of [320,393,450,610,805,812,960,1150,1151,1280,1540]){
      await p.setViewportSize({width,height:width<1200?828:960});await delay();
      if(width<=1150){
        await click("#pickMap");
        assert.ok(await p.isVisible("#siteMap")&&!await p.isVisible("#matchPlan"));
        await click("#pickPlan");assert.ok(await p.isVisible("#matchPlan"));
      }else assert.ok(await p.isVisible("#siteMap")&&await p.isVisible("#matchPlan"));
      const overflow=await p.evaluate(()=>[...document.querySelectorAll("#dialog,#dialogBody,.site-source,.match-panel,.match-mark,.match-data,#matchCaption,.site-head,.match-mark .pair")]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className));
      assert.deepEqual(overflow,[],"Two points at "+width);
    }
    await click("#matchUse");await tileReady();
    await trigger("siteH",21.35);await click("#siteApply");await valid();
    const projected=await state();
    assert.equal(projected.site.height,21.35);
    assert.equal(projected.site.second.x,24);assert.equal(projected.site.second.y,40);
    assert.ok(projected.site.sample);
    assert.deepEqual(projected.levels,original.levels);
    const doc=await download("project");assert.deepEqual(JSON.parse(doc).site,projected.site);
    await importFile("paired.blueprint.json",doc);await valid();
    assert.deepEqual((await state()).site,projected.site);
    await click("#site");await tileReady();
    await click("#sitePair");await tileReady();
    assert.equal(await get("matchBX"),24);
    await click("#matchBack");
    await trigger("siteAngle",50);await click("#siteApply");await valid();
    assert.equal((await state()).site.second,undefined);
    await click("#undo");assert.deepEqual((await state()).site,projected.site);
  }

  async function siteCheck(){
    const ready=async()=>{
      await delay();
      await tileReady();
      await delay();
    };
    const read=async id=>{
      const [item]=await Promise.all([p.waitForEvent("download"),p.click("#"+id)]);
      return JSON.parse(fs.readFileSync(await item.path(),"utf8"));
    };
    const openMap=async source=>{
      const [q]=await Promise.all([p.context().waitForEvent("page"),p.click("#siteAtlas")]);
      q.on("pageerror",e=>errors.push(e.message));
      try{
        await q.waitForFunction(()=>{
          const a=window.__bloodmagic?.snapshot().atlas;
          return a?.ready&&a.plan?.kind==="area"&&!a.pending;
        },null,{timeout:30000});
        const a=await q.evaluate(()=>window.__bloodmagic.snapshot().atlas);
        assert.equal(a.source,source);assert.equal(a.plan.basis,"WGS 84 tangent plane");
        assert.equal(a.plan.points.length,4);
        assert.ok(Math.abs(a.plan.area-960)<.01&&Math.abs(a.plan.metres-128)<.001);
        assert.equal(new URL(q.url()).hash,"");assert.match(q.url(),/\?mode=[78]$/);
        assert.equal(a.errors,0);
      }finally{await q.close();}
    };
    await click("#site");await ready();
    assert.equal(await p.textContent("#siteMode"),"Example site");
    assert.ok(await p.isDisabled("#site3d"));
    await trigger("siteLevel",0);await ready();
    const bearing=await p.inputValue("#siteAngle");
    await click("#siteWire");await ready();
    assert.equal(await p.getAttribute("#siteWire","aria-pressed"),"true");
    const box=await p.locator("#siteMap").boundingBox();
    const angles=()=>p.textContent("#siteAngles");
    const initial=await angles();
    await p.mouse.move(box.x+112,box.y+160);await p.mouse.down();
    await p.mouse.move(box.x+228,box.y+130,{steps:6});await p.mouse.up();
    await ready();assert.notEqual(await angles(),initial);
    const after=await angles();
    await p.focus("#siteMap");await p.keyboard.press("ArrowLeft");await ready();
    assert.notEqual(await angles(),after);
    const turned=await angles();
    await click("#sitePlay");
    await p.waitForFunction(a=>document.querySelector("#siteAngles").textContent!==a,turned);
    await click("#sitePlay");await ready();
    assert.equal(await p.getAttribute("#sitePlay","aria-pressed"),"false");
    assert.equal(await p.inputValue("#siteAngle"),bearing);
    const [out]=await Promise.all([p.waitForEvent("download"),p.click("#siteImage")]);
    const png=fs.readFileSync(await out.path());
    assert.equal(png.toString("ascii",1,4),"PNG");
    assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),4096);
    await click("#sitePlan");await ready();
    assert.equal(await p.getAttribute("#sitePlan","aria-pressed"),"true");
    await p.focus("#siteMap");await p.keyboard.press("ArrowRight");await ready();
    const feature=await read("site2d");
    assert.equal(feature.geometry.type,"Polygon");assert.equal(feature.properties.plan_area_m2,960);
    assert.equal(feature.geometry.coordinates[0][0].length,2);
    await openMap("seattle");
    await trigger("siteH",0);const stack=await read("site3d");
    assert.equal(stack.features.length,4);
    assert.equal(stack.features.reduce((n,f)=>n+f.geometry.coordinates.length,0),1009);
    await trigger("siteLat",89);
    assert.ok(await p.isDisabled("#siteApply")&&await p.isDisabled("#siteAtlas"));
    await trigger("siteLat",39.7504);await trigger("siteLon",-104.994);await trigger("siteAngle",285);
    await ready();await openMap("world");
    await click("#siteApply");await valid();
    assert.equal((await state()).site.sample,false);
    const bytes=await download("project");
    assert.deepEqual(JSON.parse(bytes).site,(await state()).site);
    await click("#undo");assert.equal((await state()).site,null);
    await click("#redo");assert.equal((await state()).site.bearing,285);
    await click("#export");await click("#outSite");await ready();
    const archive=require("node:path").resolve(__dirname,"../docs/web_map_studio/data/visible.pmtiles");
    await p.setInputFiles("#siteFile",archive);
    await p.waitForFunction(()=>document.getElementById("siteSource").value==="local");
    await ready();
    assert.match(await p.textContent("#siteStatus"),/^Z /);
    await trigger("siteLevel",0);await trigger("siteLat",46.193);await trigger("siteLon",-122.19);
    await ready();await openMap("local");
    await trigger("siteSource","grid");await ready();
    await click("#siteWire");await ready();
    for(const width of [320,393,451,610,805,811,840,960,1081,1120,1211,1280]){
      await p.setViewportSize({width,height:813});await delay();
      const overflow=await p.evaluate(()=>[...document.querySelectorAll("#dialog,#dialogBody,.site-source,.site-caption,.site-views,.site-panel,.site-head,.site-commit,.site-panel .row")]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className));
      assert.deepEqual(overflow,[],"Site dialog at "+width);
    }
    await click("#siteClear");await valid();assert.equal((await state()).site,null);
    await p.setViewportSize({width:1540,height:960});await delay();
  }

  await controlCheck();
  await p.goto(base+"?site=3d");
  await p.waitForFunction(()=>document.getElementById("siteWire")?.getAttribute("aria-pressed")==="true");
  await tileReady();
  assert.match(await p.textContent("#siteMode"),/Example site/);
  await open();await siteCheck();
  await open();
  const first=await state();
  assert.equal(first.route,"split");assert.equal(first.active,1);
  assert.equal(first.levels.reduce((n,l)=>n+l.edges,0),1009);
  await tool("measure");await mark(6,0);await mark(18,0);
  assert.equal((await state()).measurement,12);
  await tool("scale");await mark(6,0);await mark(18,0);await p.fill("#known","24");
  await click("#dialogBody button.primary");await valid();
  assert.equal((await state()).levels[1].registration.scale,2);
  await click("#undo");await click("#redo");
  assert.equal((await state()).levels[1].registration.scale,2);
  await click("#undo");assert.equal((await state()).levels[1].registration.scale,1);
  await click("[data-level='3']");await view("wire");
  const b=await p.locator("#wire").boundingBox();
  await p.mouse.move(b.x+90,b.y+130);await p.mouse.down();
  await p.mouse.move(b.x+304,b.y+206,{steps:5});await p.mouse.up();
  assert.notEqual((await state()).camera.az,first.camera.az);
  const az=(await state()).camera.az;
  await click("#spin");
  await p.waitForFunction(a=>window.__bloodmagic.snapshot().camera.az>a+.01,az);
  await click("#spin");
  assert.equal((await state()).camera.spinning,false);
  await trigger("angle","front");assert.ok(Math.abs((await state()).camera.el)<1e-9);
  await trigger("gap",80);
  const obj=await download("obj"),dxf=await download("dxf");
  assert.equal(obj.toString().match(/^l /gm).length,1009);
  assert.equal(dxf.toString().match(/^LINE$/gm).length,1009);
  assert.match((await download("wireSVG")).toString(),/L04 Roof truss/);
  await trigger("gap",0);
  assert.ok(obj.equals(await download("obj")));
  assert.ok(dxf.equals(await download("dxf")));
  await click("#solo");
  assert.equal((await download("obj")).toString().match(/^l /gm).length,193);
  await click("#solo");await view("split");await click("[data-level='1']");
  await click("[data-visible='2']");assert.equal((await state()).levels[2].visible,false);
  await click("#undo");
  for(const id of ["planPNG","wirePNG"]){
    const png=await download(id);
    assert.equal(png.readUInt32BE(0),0x89504e47);
    assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),2048);
  }
  const svg=await download("planSVG"),json=await download("project");
  await importFile("registered.svg",svg);await click("#import");await valid();
  const restored=(await state()).levels[0];
  assert.equal(restored.edges,first.levels[1].edges);
  assert.equal(restored.paths,first.levels[1].paths);
  await importFile("drawing.json",json);await valid();await click("[data-level='3']");
  const roof=await download("planSVG");
  await importFile("roof.svg",roof);await click("#import");await valid();
  assert.equal((await state()).levels[0].edges,first.levels[3].edges,"Vertical truss members survive SVG export");
  const source=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="6m" viewBox="0 0 600 200">'+
    '<defs><path id="wall" d="M0 0H100V50Z"/></defs><g id="Structure" transform="translate(5 20) scale(2)">'+
    '<use href="#wall"/><use href="#wall" transform="translate(120 0)"/></g>'+
    '<script>window.badDrawing=true</script><image href="https://example.invalid/source.png"/></svg>');
  await importFile("external.svg",source);
  await p.fill("#factor","0.01");await click("#import");await valid();
  const imported=(await state()).levels[0];
  assert.equal(imported.paths,2);assert.equal(imported.edges,18);
  assert.ok(Math.abs(imported.bounds[2]-4.45)<1e-7);
  assert.equal(await p.evaluate(()=>window.badDrawing),undefined);
  await click("#layers");await p.selectOption("#layerList select","guide");await click("#applyLayers");
  assert.equal((await state()).levels[0].edges,0);assert.ok(await p.isVisible("#empty"));
  await click("#undo");assert.equal((await state()).levels[0].edges,18);
  await importFile("drawing.json",json);await valid();
  assert.deepEqual((await state()).levels,first.levels);
  for(const [file,data] of [["bad.svg","<svg>"],["bad.dxf","xx"],["bad.json","{}"],["bad.png","bad file"]]){
    await importFile(file,Buffer.from(data));
    await p.waitForSelector("#error");assert.deepEqual((await state()).levels,first.levels);
    await click("#dismiss");
  }

  await click("#open");await click("#sampleDXF");await p.waitForSelector("#factor");
  assert.equal(await p.inputValue("#factor"),"0.001");
  assert.match(await p.textContent("#fileNotes"),/fit-point/);
  await click("#import");await valid();
  assert.equal((await state()).levels[0].paths,32);
  assert.ok(!requests.some(u=>u.includes("/vendor/pdfjs/")),"PDF reader stays lazy");

  await click("#open");await click("#samplePDF");await p.waitForSelector("#importPage:enabled");
  await trigger("page",2);await p.waitForSelector("#importPage:enabled");
  await click("#importPage");await valid();
  assert.ok(requests.some(u=>u.endsWith("pdf.worker.min.mjs")));
  const page=await state();
  assert.equal(page.tool,"scale");
  assert.deepEqual(page.levels[0].image,[3277,4096]);
  assert.match(page.levels[0].source,/PDF .*2/);
  assert.ok(await p.isVisible("#empty"));
  await click("#site");await p.waitForSelector("#sitePair");
  assert.ok(await p.isDisabled("#sitePair"));
  await click("#dismiss");await valid();
  await click("#paper");assert.equal(await p.isChecked("#ink"),false);
  await click("#ink");
  await mark(5,5);await mark(17,5);await p.fill("#known","20");await click("#dialogBody button.primary");
  await valid();assert.equal((await state()).levels[0].calibrated,true);
  await tool("align");await mark(8,10);await mark(8,30);
  const axis=(await state()).levels[0].registration.axis;
  assert.ok(Math.abs(axis[0])<.005&&Math.abs(axis[1]-1)<.005);
  await tool("trace");await trigger("role","frame");
  for(const xy of [[0,0],[10,0],[10,8],[0,8]])await mark(...xy);
  assert.ok(await p.isVisible("#draftTag"));assert.equal(await p.isVisible("#empty"),false);
  assert.equal((await state()).levels[0].edges,0);
  await view("wire");
  assert.equal((await state()).points,4);
  assert.ok(await p.isVisible("#draftTag"));
  await tool("trace");assert.equal((await state()).route,"split");
  await view("plan");await view("split");
  assert.equal((await state()).points,4);
  assert.equal((await state()).levels[0].edges,0);
  await click("#closePath");assert.equal(await p.isVisible("#draftTag"),false);
  const traced=await state();assert.equal(traced.selected,0);assert.equal(traced.levels[0].edges,12);
  const a=await screen(10,8),q=await screen(14,11);
  await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...q,{steps:5});await p.mouse.up();await delay();
  assert.equal((await state()).undo,traced.undo+1);
  await click("#undo");await click("#copy");await trigger("height",5.5);
  assert.equal((await state()).levels.length,2);
  await trigger("units","mm");assert.equal(await p.inputValue("#height"),"5500");
  await trigger("units","m");
  const copy=await download("project"),saved=await state();
  assert.equal(JSON.parse(copy).references.length,1);
  await click("#remove");assert.equal((await state()).levels.length,1);
  await importFile("saved.json",copy);await valid();
  assert.deepEqual((await state()).levels,saved.levels);
  const img=await download("planPNG");
  await importFile("scan.png",img,"add","image/png");await valid();
  assert.equal((await state()).levels.length,3);assert.equal((await state()).tool,"scale");
  await click("#cancel");await tool("trace");await mark(4,5);await mark(10,9);await click("#finish");
  await click("#export");await p.waitForSelector("#dxf");
  assert.equal(await p.isDisabled("#dxf"),true);await click("#dismiss");

  await open(1);assert.equal((await state()).route,"plan");
  await checkWidths();await view("split");await checkWidths();
  await p.setViewportSize({width:393,height:820});await delay();
  await p.touchscreen.tap(...await screen(6,0));await delay();
  assert.ok((await state()).selected>=0);
  await trigger("quickLevel",2);assert.equal((await state()).active,2);
  await tool("trace");await p.selectOption("#quickRole","deck");
  assert.equal((await state()).profile,"deck");
  await click("#cancel");
  await click("#help");await p.keyboard.press("Escape");
  assert.equal(await p.isVisible("#dialog"),false);
  await sheetCheck();
  assert.deepEqual(errors,[]);
  console.log("Blueprint Studio passed ("+(usingWK?"WebKit":"Chrome")+"). Local imports, tracing, matched control, registered PDF overlays, 3D site placement, Map Atlas handoff, history, ten exports and responsive views.");
}

(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
