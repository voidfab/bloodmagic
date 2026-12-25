// Exercise Blueprint Studio against localhost or the actual Pages deployment.
const {chromium,webkit}=require("playwright-core");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const base=new URL("web_blueprint_studio/",(process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const usingWK=process.env.ATLAS_WEBKIT==="1";
const sample=path.resolve(__dirname,"../docs/web_blueprint_studio/samples");
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,String(a)+" != "+b);
async function run(browser){
  const p=await browser.newPage({viewport:{width:1560,height:962},acceptDownloads:true,reducedMotion:"reduce"});
  p.setDefaultTimeout(25000);
  const errors=[],requests=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>requests.push(r.url()));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
  const facility=()=>p.evaluate(()=>window.__bloodmagic?.snapshot()?.facility);
  const state=async()=>(await facility()).survey.analysis;
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const fac=id=>p.locator("#fac-"+id),ctl=id=>fac("an-"+id);
  const click=async id=>{await ctl(id).click();await frame();};
  const ready=async(fail=false)=>{
    await p.waitForFunction(()=>{
      const a=window.__bloodmagic?.snapshot()?.facility?.survey?.analysis;
      return a?.open&&!a.busy&&(a.stats||a.error);
    },null,{timeout:60000});
    await frame();const a=await state();
    if(!fail)assert.equal(a.error,null);
    return a;
  };
  const opening=async query=>{
    await p.goto(base+"?site=campus&view=analysis"+query);
    await p.evaluate(()=>document.fonts.ready);
    return ready();
  };
  const tool=async key=>{
    await p.locator("[data-analysis="+key+"]").click();
    const a=await ready();assert.equal(a.tool,key);return a;
  };
  const edit=async(id,n)=>{await ctl(id).fill(String(n));await ctl(id).press("Tab");await frame();};
  const save=async format=>{
    await ctl("format").selectOption(format);
    const [download]=await Promise.all([p.waitForEvent("download"),click("save")]);
    assert.equal(await download.failure(),null);
    const file=fs.readFileSync(await download.path());
    return ["png","tiff"].includes(format)?file:file.toString("utf8");
  };
  const layout=async(width,height)=>{
    await p.setViewportSize({width,height});await frame();
    const items=await p.evaluate(()=>["#fac-dialog","#fac-analysis",".an-panel",".an-bar",".an-rail",".an-footer",".an-read"]
      .map(id=>{const e=document.querySelector(id);return [id,e.clientWidth,e.scrollWidth];}));
    for(const [id,w,actual] of items)assert.ok(w>0&&actual<=w+2,id+" overflows "+width+" ("+w+" → "+actual+")");
    if(width>900){
      const hidden=await p.locator(".an-footer button,.an-footer select").evaluateAll(els=>els.filter(el=>{
        const b=el.getBoundingClientRect();
        return b.bottom>innerHeight||b.top<0||!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }).map(el=>el.id));
      assert.deepEqual(hidden,[],"Hidden analysis actions at "+width+" × "+height);
    }
  };
  const first=await opening("");
  assert.equal(first.region,"Parcel 17");
  near(first.stats.area,3398);assert.ok(first.stats.net>1000);
  assert.ok(!requests.some(n=>/rim.*\.(cog\.tif|copc\.laz)/.test(n)));
  await click("balance");const balanced=await ready();
  near(balanced.stats.net,0);
  near(balanced.grade,first.grade-first.stats.mean);
  await edit("uncertainty",.25);near((await ready()).stats.range.net[1],3398*.25);
  const png=await save("png");
  assert.equal(png.readUInt32BE(16),3840);assert.equal(png.readUInt32BE(20),2160);
  const numbers=JSON.parse(await save("json"));
  near(numbers.results.net_fill_m3,0);assert.equal(numbers.grid.source.vertical,5703);
  const geo=JSON.parse(await save("geojson"));
  assert.equal(geo.features.at(-1).geometry.type,"Polygon");
  assert.match(await save("profile"),/ground_elevation_m,second_elevation_m/);
  const canvas=ctl("map"),marker=ctl("marker");
  await click("a");let box=await canvas.boundingBox();
  await canvas.click({position:{x:box.width*.46,y:box.height*.54}});
  assert.notDeepEqual((await state()).a,first.a);
  await ctl("profile").press("ArrowRight");await frame();
  assert.ok(await marker.isVisible());
  await click("draw");box=await canvas.boundingBox();
  const pick=async(x,y)=>canvas.click({position:{x:box.width*x,y:box.height*y}});
  for(const [x,y] of [[.4,.36],[.63,.64],[.4,.64],[.63,.36]])await pick(x,y);
  await click("finish");assert.match((await state()).error,/crossings/);
  await click("abort");await click("draw");
  await pick(.4,.3);await pick(.61,.3);await pick(.56,.56);await click("undo");
  await pick(.61,.67);await pick(.4,.67);await click("finish");
  const traced=await ready();assert.equal(traced.region,"Traced boundary");assert.ok(traced.stats.area>10);
  assert.equal(traced.model,true);
  await fac("dismiss").click();await frame();await fac("analyze").click();
  near((await ready()).stats.area,traced.stats.area);
  await ctl("scope").selectOption("1");near((await ready()).stats.area,3398);
  const gradient=await tool("slope");
  assert.ok(gradient.stats.covered<1&&gradient.stats.covered>.9);
  await edit("slope",55);assert.ok((await ready()).stats.steep<gradient.stats.steep);
  const nodes=await save("nodes");assert.equal(nodes.trim().split("\n").length,20770);
  assert.match(nodes,/downslope_deg_true/);
  const field=await save("tiff");
  assert.equal(field.toString("ascii",0,2),"II");
  assert.ok(field.includes("BloodMagic analysis | slope_deg"));
  await tool("change");await ctl("import").locator("summary").click();
  await ctl("file").setInputFiles(path.join(sample,"cascade-ground.tif"));
  await click("load");
  assert.match((await ready(true)).error,/NAD83/);
  await ctl("nad").check();await click("load");
  const same=await ready();assert.equal(same.comparison,"file");
  near(same.stats.net,0,.01);near(same.stats.min,0,1e-5);
  const comparison=JSON.parse(await save("json"));
  assert.equal(comparison.inputs.source.horizontal,6339);
  assert.equal(comparison.inputs.source.epoch,2010);
  await ctl("comparison").selectOption("study");assert.ok((await ready()).stats.net>0);
  const sight=await tool("viewshed");
  assert.ok(sight.ray.gap<0&&sight.stats.visible>0&&sight.stats.blocked>0);
  const report=JSON.parse(await save("json"));
  assert.ok(report.results.minimum_target_at_b_m>.15);
  await click("raise");
  const adjusted=await ready();
  assert.ok(adjusted.ray.gap>=-1e-8&&adjusted.ray.gap<=.01);
  assert.match(await ctl("sensitivity").innerText(),/A–B is within/);
  assert.equal(JSON.parse(await save("json")).results.section_within_band,true);
  assert.ok(adjusted.stats.visible>sight.stats.visible);
  assert.deepEqual(adjusted.a,sight.a);
  await edit("target",.15);await ready();
  await ctl("device").selectOption("CAM-202");const lens=await ready();
  assert.equal(lens.tag,"CAM-202");assert.ok(lens.inFrame&&lens.stats.excluded>0);
  const rays=await save("nodes");
  assert.match(rays,/ray_status/);
  for(const [key,n] of [["outside_frame",lens.stats.excluded],["blocked",lens.stats.blocked],["visible",lens.stats.visible]]){
    assert.equal(rays.split(","+key+"\r\n").length-1,n);
  }
  await ctl("cone").uncheck();assert.equal((await ready()).stats.excluded,0);
  // Leave a worker read outstanding while switching tools.
  await ctl("target").fill("25");await ctl("target").press("Tab");
  const clear=await tool("clearance");near(clear.stats.area,1880);
  await ctl("placement").selectOption("CAM-202");await frame();
  assert.match(await ctl("item").innerText(),/CAM-202.*m to ground/);
  const devices=await save("devices");
  assert.equal(devices.trim().split("\n").length,257);
  assert.match(devices,/CAM-202/);
  const placement=JSON.parse(await save("json"));
  assert.equal(placement.inputs.selected_tag,"CAM-202");
  near(placement.results.selected_mount_gap_m,5.8,.02);
  await ctl("level").selectOption("0");near((await ready()).stats.area,384);
  for(const [w,h] of [[1280,720],[1030,780],[901,760],[768,850],[390,844],[320,650]])await layout(w,h);
  await click("plan");assert.equal((await state()).model,false);
  await layout(1520,950);await fac("dismiss").click();await frame();
  assert.equal((await facility()).focus,null);
  await p.locator("[data-pane=survey]").click();await fac("window-open").click();
  const win=async()=>{
    await p.waitForFunction(()=>{
      const v=window.__bloodmagic.snapshot().facility.survey?.window;return v?.open&&!v.busy;
    },null,{timeout:60000});
  };
  await win();
  await fac("win-in").click();await win();const windowBefore=(await facility()).survey.window;
  await fac("win-analyze").click();const indexed=await ready();
  assert.equal(indexed.fromWindow,true);
  const active=(await facility()).survey;
  assert.equal(active.count,0);assert.equal(active.sources.terrain,"cascade-ground.tif");
  await click("return");await win();
  near((await facility()).survey.window.width,windowBefore.width);
  const camera=await fac("win-spot").locator("option").filter({hasText:"CAM-202"}).getAttribute("value");
  await fac("win-spot").selectOption(camera);await win();
  const spot=(await facility()).survey.window;
  assert.equal(spot.tag,"CAM-202");
  await fac("win-analyze").click();
  const device=await ready();
  assert.equal(device.tag,"CAM-202");assert.equal(device.tool,"viewshed");
  await layout(1366,768);
  const settings=ctl("settings");
  await settings.evaluate(el=>el.scrollTop=el.scrollHeight);
  assert.ok(await settings.evaluate(el=>el.scrollTop>0));
  await layout(1366,768);
  await tool("clearance");
  assert.equal(await settings.evaluate(el=>el.scrollTop),0);
  await layout(1440,900);
  await layout(1600,1000);
  await click("return");await win();
  const after=(await facility()).survey.window;
  assert.equal(after.tag,spot.tag);near(after.width,spot.width);
  await fac("dismiss").click();await frame();
  const route=await opening("&tool=viewshed&angle=plan&tag=CAM-202");
  assert.equal(route.model,false);assert.equal(route.tag,"CAM-202");
  assert.equal(route.tool,"viewshed");
  await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return kind==="webgl2"?null:get.call(this,kind,...args);
    };
  });
  const software=await opening("&tool=slope");
  assert.equal(software.rendering,"canvas");assert.ok(software.model);
  await frame();
  const count=await canvas.evaluate(el=>{
    const {width:w,height:h}=el,data=el.getContext("2d").getImageData(0,0,w,h).data;
    let n=0;
    for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i]-data[i+2]>70)n++;
    return n;
  });
  assert.ok(count>1000,"Expected coloured slope faces in the software renderer");
  assert.deepEqual(errors,[]);
  console.log("Terrain analysis passed in "+(usingWK?"WebKit":"Chrome")+
    ". Balanced volumes, tracings, section picking, camera visibility, clearance, DEM comparison, seven exports, preview isolation and software rendering.");
}
(async()=>{
  const browser=await (usingWK?webkit:chromium).launch(usingWK?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
