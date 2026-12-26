// node scripts/check_schematic_browser.cjs http://127.0.0.1:8769/
// Use ATLAS_WEBKIT=1 and optionally ATLAS_WEBKIT_BIN to check WebKit.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {chromium,webkit} = require("playwright-core");
const isWebKit = process.env.ATLAS_WEBKIT==="1";
const root = new URL((process.argv[2] || "http://127.0.0.1:8769/").replace(/\/?$/,"/"));
const studio = new URL("web_schematic_studio/",root);
const read = p => p.evaluate(() => window.__bloodmagic.snapshot());
const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const click = async (p,selector) => { await p.locator(selector).click(); await frame(p); };
const select = async (p,id,value) => { await p.locator("#"+id).selectOption(String(value)); await frame(p); };
const fill = async (p,id,v) => { await p.locator("#"+id).fill(String(v)); await frame(p); };

async function ready(p,mode) {
  await p.waitForFunction(m => {
    const s = window.__bloodmagic?.snapshot();
    return s?.ready && !s.moving && s.mode===m;
  },mode);
  await frame(p);
}

async function load(p,mode,params="") {
  await p.goto(studio.href+"?mode="+mode+"&reduced=1"+params);
  await ready(p,mode);
}

async function visible(p) {
  const result = await p.evaluate(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 230; c.height = 144;
    g.drawImage(document.querySelector("#drawing"),0,0,c.width,c.height);
    const pixels = g.getImageData(0,0,c.width,c.height).data;
    let changes = 0;
    for (let i=0; i<pixels.length; i+=4) {
      if (Math.abs(pixels[i]-pixels[0])+Math.abs(pixels[i+1]-pixels[1])+Math.abs(pixels[i+2]-pixels[2])>62) changes++;
    }
    return {changes,note:document.querySelector("#note").textContent,
      overflow:document.body.scrollWidth-innerWidth,vertical:document.body.scrollHeight-innerHeight};
  });
  assert.equal(result.note,"");
  assert(result.changes>130,"blank drawing "+JSON.stringify(result));
  assert.equal(result.overflow,0,"horizontal overflow");
  assert.equal(result.vertical,0,"vertical overflow");
}

async function download(p,button,expected) {
  await click(p,"#export");
  const [file] = await Promise.all([p.waitForEvent("download"),p.locator("#"+button).click()]);
  assert.equal(await file.failure(),null);
  assert.equal(file.suggestedFilename(),expected);
  const bytes = readFileSync(await file.path());
  await file.delete();
  await p.locator("#save").waitFor({state:"hidden"});
  return bytes;
}

async function rover(p) {
  await load(p,0);
  const start = await read(p);
  assert.equal(start.triangles,199521);
  assert.equal(start.parts,24);
  assert.equal(start.views,3);
  assert.equal(start.running,false);
  await visible(p);
  await click(p,"#play");
  await p.waitForFunction(t => window.__bloodmagic.snapshot().time>t+.08,start.time);
  await click(p,"#play");
  assert.equal((await read(p)).running,false);
  await select(p,"motion","separate");
  await fill(p,"time",.4);
  assert.equal((await read(p)).separation,.4);
  await select(p,"parts",12);
  await click(p,"#isolate");
  assert.equal((await read(p)).isolated,true);
  assert(await p.locator("#separate").isDisabled());
  await click(p,"#isolate");
  await click(p,"#section");
  await click(p,'[data-axis="2"]');
  await fill(p,"cut",450);
  const s = await read(p);
  assert.equal(s.axis,2);
  assert.equal(s.position,.45);
  await click(p,"#projections button:nth-child(2)");
  assert.equal((await read(p)).camera.az,90);
  await click(p,"#labels");
  assert.equal((await read(p)).labels,false);
  await click(p,"#views");
  assert.equal((await read(p)).views,0);
  await click(p,"#reset");
  await ready(p,0);
  await click(p,"#measure");
  const bounds = await p.locator("#drawing").boundingBox();
  for (const [x,y] of [[.384,.496],[.318,.48]]) {
    await p.mouse.click(bounds.x+x*bounds.width,bounds.y+y*bounds.height);
    await frame(p);
  }
  const pins = await read(p);
  assert.equal(pins.pins,2);
  assert(pins.distance>0);
  await click(p,"#export");
  await click(p,"#copy");
  const link = await p.evaluate(() => window.copied);
  assert.equal(new URL(link).searchParams.getAll("pin").length,2);
  await p.goto(link);
  await ready(p,0);
  assert.equal((await read(p)).distance,pins.distance);
  await fill(p,"time",.26);
  assert.notEqual((await read(p)).distance,pins.distance);
  await click(p,"#restart");
  assert.equal((await read(p)).pins,0);
  await p.keyboard.press("Shift+ArrowUp");
  await p.keyboard.press("Enter");
  await frame(p);
  assert.equal((await read(p)).pins,1);
  await p.keyboard.press("Escape");
  await frame(p);
  assert.equal((await read(p)).measuring,false);
  console.log("rover, playback, planes, projections, ruler and copied view",start.renderer);
}

async function assemblies(p) {
  await click(p,'[data-mode="1"]'); await ready(p,1);
  assert.equal((await read(p)).triangles,25724);
  assert.equal((await read(p)).style,"xray");
  await visible(p);
  await click(p,'[data-mode="2"]'); await ready(p,2);
  await fill(p,"time",.5);
  assert.match(await p.locator("#clock").innerText(),/22\.0/);
  for (const style of ["ink","type","points","relief","xray"]) {
    await click(p,'[data-style="'+style+'"]');
    assert.equal((await read(p)).style,style);
    await visible(p);
  }
  await click(p,'[data-palette="ivory"]');
  await visible(p);
  const box = await p.locator("#drawing").boundingBox();
  await p.mouse.move(box.x+.36*box.width,box.y+.5*box.height);
  await p.mouse.down();
  await p.mouse.move(box.x+.45*box.width,box.y+.62*box.height,{steps:4});
  await p.mouse.up();
  await frame(p);
  assert.notEqual((await read(p)).camera.az,0);
  await p.mouse.wheel(0,-150);
  await p.waitForFunction(() => window.__bloodmagic.snapshot().camera.zoom>1);
  await click(p,"#fit");
  assert.equal((await read(p)).camera.zoom,1);
  await click(p,"#section");
  await click(p,'[data-axis="2"]');
  await fill(p,"cut",540);
  const svg = await download(p,"outline","iris-section.svg");
  assert.match(svg.toString(),/id="contours"/);
  assert.doesNotMatch(svg.toString(),/NaN|Infinity/);
  const png = await download(p,"poster","iris-sheet.png");
  assert.equal(png.toString("ascii",1,4),"PNG");
  assert.equal(png.readUInt32BE(16),3360);
  assert.equal(png.readUInt32BE(20),4800);
  console.log("assemblies, five styles, orbit drag, wheel, SVG and portrait sheet");
}

async function orbit(p) {
  await click(p,'[data-mode="3"]'); await ready(p,3);
  assert.equal((await read(p)).pass,12);
  assert.equal((await read(p)).views,2);
  assert(await p.locator("#measure").isHidden());
  await visible(p);
  for (const view of ["full","planet","gap"]) {
    await click(p,'[data-focus="'+view+'"]');
    assert.equal((await read(p)).camera.focus,view);
    await visible(p);
  }
  await click(p,"#next");
  assert.equal((await read(p)).pass,13);
  assert.equal((await read(p)).motion,"approach");
  const t = (await read(p)).time;
  await fill(p,"time",.25);
  assert.equal((await read(p)).time,t-1800);
  await select(p,"pass",21);
  assert(await p.locator("#next").isDisabled());
  await select(p,"pass",0);
  assert(await p.locator("#previous").isDisabled());
  const box = await p.locator("#drawing").boundingBox();
  await p.mouse.click(box.x+box.width*.48,box.y+box.height*.9);
  await frame(p);
  assert.equal((await read(p)).motion,"flight");
  await click(p,"#crossing");
  assert.equal((await read(p)).motion,"approach");
  const csv = await download(p,"table","cassini-crossings-tdb.csv");
  assert.equal(csv.toString().trim().split("\n").length,23);
  const png = await download(p,"capture","orbit-view.png");
  assert.equal(png.readUInt32BE(16),3840);
  console.log("orbital views, chart scrub, crossing limits, CSV and 4K PNG");
}

async function local(p) {
  const imported = `mtllib ignored.mtl
o Body & base
v 0 0 0
v 60 0 0
v 0 40 0
v 0 0 30
f 1 3 2
f 1 2 4
g Bracket
f 1 4 3
f 2 3 4`;
  const requests = [];
  const record = r => { if (r.method()!=="GET" || /\.mtl|wedge\.obj/.test(r.url())) requests.push(r.url()); };
  p.on("request",record);
  const file = (name,data) => p.locator("#file").setInputFiles({name,mimeType:"application/octet-stream",buffer:Buffer.from(data)});
  await click(p,"#local");
  await file("bad.obj","v NaN 0 0");
  await p.locator("#file-error").waitFor({state:"visible"});
  assert.match(await p.locator("#file-error").innerText(),/finite/);
  assert.equal((await read(p)).mode,3);
  await select(p,"unit","cm");
  await select(p,"up","z");
  await file("wedge.obj",imported);
  await ready(p,4);
  assert.equal((await read(p)).parts,2);
  assert.equal((await read(p)).triangles,4);
  await visible(p);
  await click(p,"#section");
  assert.match(await p.locator("#distance").innerText(),/cm/);
  await click(p,"#export");
  assert(await p.locator("#copy").isHidden());
  await p.keyboard.press("Escape");
  const outline = await download(p,"outline","local-section.svg");
  assert.match(outline.toString(),/Body &amp; base/);
  await click(p,'[data-mode="2"]'); await ready(p,2);
  await click(p,"#local");
  await click(p,"#resume"); await ready(p,4);
  assert.equal((await read(p)).parts,2);
  await click(p,"#local");
  const stl = Buffer.alloc(134);
  stl.write("solid source"); stl.writeUInt32LE(1,80); stl.writeFloatLE(10,108); stl.writeFloatLE(20,124);
  await select(p,"up","y");
  await file("triangle.stl",stl);
  await p.waitForFunction(() => window.__bloodmagic.snapshot().triangles===1);
  assert(await p.locator("#separate").isDisabled());
  await click(p,'[data-style="relief"]');
  await visible(p);
  p.off("request",record);
  assert.deepEqual(requests,[]);
  console.log("invalid local input, two OBJ groups, binary STL, resume and local-only export");
}

async function smallScreens(p) {
  for (const [width,height,mode] of [[320,668,2],[390,844,3],[667,375,0],[812,360,3],[768,1024,1]]) {
    await p.setViewportSize({width,height});
    await load(p,mode);
    await visible(p);
    if (mode!==3) {
      await click(p,"#measure");
      await visible(p);
    }
    await click(p,"#export");
    assert(await p.evaluate(() => {
      const save = document.querySelector("#save");
      return save.scrollWidth <= save.clientWidth+1 && save.getBoundingClientRect().right<=innerWidth;
    }));
    await p.keyboard.press("Escape");
  }
  await p.setViewportSize({width:1420,height:912});
  console.log("phone, landscape and tablet layouts");
}

async function fallback(p) {
  await p.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      if (type==="webgl2") { window.webglAttempts = (window.webglAttempts || 0)+1; return null; }
      return original.call(this,type,...args);
    };
  });
  await load(p,3);
  await visible(p);
  assert.equal(await p.evaluate(() => window.webglAttempts),undefined);
  await click(p,'[data-mode="2"]'); await ready(p,2);
  assert.equal((await read(p)).renderer,"software");
  await visible(p);
  await click(p,"#section");
  await click(p,'[data-style="points"]');
  await visible(p);
  await click(p,'[data-mode="0"]'); await ready(p,0);
  assert.equal((await read(p)).renderer,"software");
  await visible(p);
  console.log("rendering without WebGL 2");
}

async function documentation(p) {
  await p.goto(root.href);
  const card = p.locator("article[data-showcase=schematic_studio]");
  await card.scrollIntoViewIfNeeded();
  await card.locator(".btn-mount-frame").click();
  const drawing = card.frameLocator("iframe").locator("#drawing");
  await drawing.waitFor({state:"visible"});
  await p.goto(new URL("storybook/?story=bm_schematic",root).href);
  await p.waitForFunction(() => document.querySelector(".meter")?.textContent.includes("24 mm"));
  await fill(p,"iris-0",34);
  await fill(p,"iris-2",63);
  await click(p,"[data-live]");
  const host = p.locator("#studio-iframe");
  const live = await (await host.elementHandle()).contentFrame();
  await ready(live,2);
  const s = await read(live);
  assert.equal(s.separation,.63);
  assert.equal(s.style,"xray");
  assert(Math.abs(s.time-30/4.5)<.0001);
  await click(p,"#tab-preview");
  assert.equal(await p.locator("#iris-2").inputValue(),"63");
  await p.goto(new URL("guides/?read=schematic",root).href);
  const link = p.locator('a[href*="pin="]').first();
  await link.waitFor({state:"visible"});
  await p.goto(await link.evaluate(a => a.href));
  await ready(p,0);
  assert.equal((await read(p)).pins,2);
  await p.goto(new URL("api/bm_schematic.html",root).href);
  const page = await p.locator("body").innerText();
  for (const name of ["Raster","section","Anchor","interpolate"]) assert(page.includes(name));
  console.log("gallery, Storybook preview and live state, guide link and API");
}

async function motionClip(p) {
  await load(p,2,"&style=xray&part=3&az=-26&el=22");
  const initial = await read(p);
  await click(p,"#export");
  if (await p.locator("#clip").isDisabled()) {
    assert.match(await p.locator("#clip-type").innerText(),/WebCodecs/);
    await p.keyboard.press("Escape");
    return;
  }
  await click(p,"#clip");
  await select(p,"clip-layout","square");
  await select(p,"clip-seconds",4);
  await p.locator("#render-film").click();
  await p.waitForFunction(() => document.querySelector("#film-bar").value>0 || document.querySelector("#save-note").textContent);
  assert.equal(await p.locator("#save-note").innerText(),"");
  await p.locator("#cancel-film").click();
  await ready(p,2);
  assert(await p.locator("#render-film").isVisible());
  assert.equal((await read(p)).time,initial.time);
  await select(p,"clip-motion","turn");
  const [d] = await Promise.all([p.waitForEvent("download",{timeout:120000}),p.locator("#render-film").click()]);
  assert.equal(d.suggestedFilename(),"iris-turn.mp4");
  assert.equal(await d.failure(),null);
  const info = await p.evaluate(url => new Promise((resolve,reject) => {
    const video = document.createElement("video");
    video.muted = true; video.playsInline = true;
    const timer = setTimeout(() => reject(Error("Video seek timed out.")),12000);
    video.onerror = () => reject(Error(video.error.message || "Video could not be decoded."));
    video.onloadedmetadata = () => { video.currentTime = 2.5; };
    video.onseeked = () => {
      clearTimeout(timer);
      resolve([video.videoWidth,video.videoHeight,video.duration]);
      video.removeAttribute("src"); video.load();
    };
    video.src = url;
  }),d.url());
  assert.deepEqual(info,[1080,1080,4]);
  await d.delete();
  await ready(p,2);
  assert.deepEqual((await read(p)).camera,initial.camera);
  assert.equal((await read(p)).separation,initial.separation);
  console.log("MP4 cancellation, frame timing, seeking and camera restoration");
}

async function instruments(p) {
  await load(p,3,"&instruments=1");
  const dial=p.locator("#dial"), trace=p.locator("#trace");
  await dial.waitFor({state:"visible"});
  await frame(p);
  const start=await read(p);
  assert(start.instruments);
  assert.equal(await dial.getAttribute("data-render"),"vector");
  assert.equal(await dial.getAttribute("aria-valuenow"),"0");
  await dial.press("PageDown"); await frame(p);
  assert.equal((await read(p)).time,start.time-60);
  await dial.press("ArrowUp"); await frame(p);
  assert.equal((await read(p)).time,start.time-59);
  assert.equal((await read(p)).camera.az,start.camera.az);
  await click(p,"#reference");
  const box=await trace.boundingBox();
  await p.mouse.click(box.x+.25*box.width,box.y+.4*box.height);
  await frame(p);
  assert(Math.abs((await read(p)).time-start.time+1800)<32);
  await p.locator("#pass-rail").press("End"); await frame(p);
  assert.equal((await read(p)).pass,22);
  assert.equal(await dial.getAttribute("aria-valuenow"),"0");
  await select(p,"motion","flight");
  await fill(p,"time",0);
  assert.equal(await dial.getAttribute("aria-disabled"),"true");
  await click(p,"#reference");
  assert.equal(await dial.getAttribute("aria-disabled"),"false");
  await click(p,"#quiet");
  assert(["light","vector"].includes(await dial.getAttribute("data-render")));
  await click(p,'[data-mode="2"]'); await ready(p,2);
  await click(p,".stops button:nth-child(5)");
  assert.equal((await read(p)).motion,"aperture");
  assert(Math.abs((await read(p)).time-16/4.5)<.0001);
  assert.equal(await p.locator("#reading-a").textContent(),"25.00 %");
  await dial.press("End");await frame(p);
  assert.equal((await read(p)).time,8);
  await dial.press("Home");await frame(p);
  assert.equal((await read(p)).time,0);
  const r=await dial.boundingBox();
  await p.mouse.click(r.x+r.width/2,r.y+r.height*.065);
  await frame(p);
  assert(Math.abs((await read(p)).time-4)<.05);
  await click(p,"#export");
  await click(p,"#copy");
  assert.equal(new URL(await p.evaluate(()=>window.copied)).searchParams.get("instruments"),"1");
  await p.keyboard.press("Escape");
  await click(p,"#instruments");
  assert(!(await read(p)).instruments);
  await click(p,'[data-mode="1"]'); await ready(p,1);
  assert(await p.locator("#instruments").isHidden());
  await p.setViewportSize({width:390,height:844});
  await load(p,3,"&instruments=1");
  await dial.waitFor({state:"visible"});
  await visible(p);
  await p.setViewportSize({width:1500,height:922});
  console.log("light and quiet modes, exit and reentry, precise dial, event rail and linked trace");
}

async function run() {
  const browser = await (isWebKit ? webkit.launch({executablePath:process.env.ATLAS_WEBKIT_BIN}) :
    chromium.launch({channel:"chrome"}));
  try {
    const p = await browser.newPage({viewport:{width:1500,height:922},acceptDownloads:true,reducedMotion:"reduce"});
    p.setDefaultTimeout(24000);
    const problems = [];
    p.on("pageerror",e => problems.push(e.message));
    p.on("response",r => { if (r.status()>=400 && r.url().startsWith(root.href)) problems.push(r.status()+" "+r.url()); });
    // Never change the host clipboard during the browser test.
    await p.addInitScript(() => Object.defineProperty(navigator,"clipboard",{
      configurable:true, value:{async writeText(text) { window.copied = text; }},
    }));
    await rover(p);
    await assemblies(p);
    await orbit(p);
    await instruments(p);
    await local(p);
    await smallScreens(p);
    await motionClip(p);
    await documentation(p);
    await fallback(p);
    assert.deepEqual(problems,[]);
    console.log((isWebKit ? "WebKit" : "Chrome")+" Schematic Studio OK");
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
