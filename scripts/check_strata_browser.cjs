// node scripts/check_strata_browser.cjs http://localhost:8000/
// Uses playwright-core. Set ATLAS_WEBKIT=1 for a Playwright WebKit build.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit}=require("playwright-core");
const webkitRun=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8000/").replace(/\/?$/,"/"));
const studio=new URL("web_strata_studio/",base);
const read=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const view=async(p,name)=>{
  await p.click('button[data-view="'+name+'"]');
  await p.waitForFunction(key=>{
    const state=window.__bloodmagic.snapshot();
    return state.ready&&!state.moving&&state.view===key;
  },name);
};

async function load(p,params=""){
  await p.goto(studio.href+"?"+params);
  await p.waitForSelector("body[data-ready]");
  await frame(p);
}
async function plate(p,mode){
  await p.click('[data-mode="'+mode+'"]');
  await p.waitForFunction(i=>{
    const state=window.__bloodmagic.snapshot();
    return state.mode===i&&state.ready&&!state.moving;
  },mode);
}
async function visible(p){
  await frame(p);
  const image=await p.evaluate(()=>{
    const state=window.__bloodmagic.snapshot();
    const c=document.createElement("canvas");
    c.width=192;c.height=108;
    const ctx=c.getContext("2d");
    const model=document.getElementById("model");
    ctx.drawImage(model,0,0,192,108);
    ctx.drawImage(document.getElementById("ink"),0,0,192,108);
    const pixels=ctx.getImageData(0,0,192,108).data;
    let count=0;
    for(let i=0;i<pixels.length;i+=4){
      if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>=28)count++;
    }
    return {name:state.scene+" "+state.view,count,error:model.getContext("webgl2")?.getError()||0};
  });
  assert.equal(image.error,0,image.name+" GL error");
  assert.ok(image.count>75,JSON.stringify(image));
}
async function controls(p){
  const clipped=await p.evaluate(()=>{
    const bad=[];
    for(const el of document.querySelectorAll("header,footer,header button,footer button,header a,footer a,footer select")){
      const r=el.getBoundingClientRect();
      if(r.width&&(r.left<-.25||r.right>innerWidth+.25||r.bottom>innerHeight+.25||el.scrollWidth>el.clientWidth+1))
        bad.push(el.id||el.textContent.trim());
    }
    return bad;
  });
  assert.deepEqual(clipped,[],JSON.stringify(p.viewportSize()));
}
async function download(p,selector){
  const [file]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
  const path=await file.path();
  assert.ok(path,await file.failure());
  const bytes=readFileSync(path);
  await file.delete();
  return bytes;
}
async function drawing(p){
  await load(p);
  const start=await read(p);
  assert.equal(start.scene,"blackpine");
  assert.equal(start.palette,"blue");
  assert.ok(Math.abs(start.height-147.5)<.1);
  await visible(p);
  const canvas=p.locator("#ink"),r=await canvas.boundingBox();
  const x=r.x+r.width/2,y=r.y+r.height/2;
  await p.mouse.click(x,y);
  const probe=await read(p);
  assert.notEqual(probe.u,start.u);
  await canvas.press("ArrowRight");
  assert.ok((await read(p)).u>probe.u);
  await canvas.press("Shift+ArrowDown");
  assert.ok(Math.abs((await read(p)).v-probe.v-10/384)<.00001);
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+72,y+40,{steps:3});await p.mouse.up();
  assert.notEqual((await read(p)).camera.yaw,start.camera.yaw);
  await p.keyboard.down("Shift");await p.mouse.down();await p.mouse.move(x,y);await p.mouse.up();await p.keyboard.up("Shift");
  assert.notEqual((await read(p)).camera.dx,0);
  await p.mouse.wheel(0,-110);
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().camera.mag>1);
  await canvas.press("f");await p.waitForFunction(()=>!window.__bloodmagic.snapshot().moving);
  assert.equal((await read(p)).camera.dx,0);
  await canvas.press("Space");
  assert.ok((await read(p)).running);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.waitForFunction(()=>!window.__bloodmagic.snapshot().running);
  assert.ok(await p.isDisabled("#turn"));
  await p.click('[data-key="gold"]');
  await canvas.press("h");assert.equal((await read(p)).labels,false);
  await canvas.press("h");assert.equal((await read(p)).labels,true);
  await view(p,"layers");await visible(p);
  await view(p,"plan");
  await p.mouse.click(r.x+r.width-40,r.y+r.height-57);
  assert.ok((await read(p)).u>.82);
  await view(p,"matrix");await visible(p);
  const height=(await read(p)).height;
  assert.equal(await p.inputValue("#cells"),"96");
  await p.selectOption("#cells","128");await p.click("#spectrum");await visible(p);
  assert.equal((await read(p)).height,height);
  assert.equal((await read(p)).cells,128);
  assert.equal((await read(p)).spectral,true);
  assert.equal(new URL(p.url()).searchParams.get("screen"),"spectrum");
  const png=await download(p,"#export");
  assert.equal(png.subarray(1,4).toString(),"PNG");
  assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),3840);
  assert.ok(png.length>100000);
  await visible(p);
  await canvas.press("p");
  await p.waitForFunction(()=>[...document.querySelectorAll("#proofs img")].every(im=>im.naturalWidth>0));
  const dark=await download(p,"#graphite"),light=await download(p,"#ivory");
  assert.match(dark.toString(),/BLACKPINE/);
  assert.match(light.toString(),/#f5f2e9/);
  assert.notDeepEqual(dark,light);
  await p.keyboard.press("Escape");
  if(!webkitRun&&start.renderer==="webgl2"){
    const lost=await p.evaluate(()=>{
      const ext=document.getElementById("model").getContext("webgl2").getExtension("WEBGL_lose_context");
      if(!ext)return false;
      window.restoreStrata=()=>ext.restoreContext();
      ext.loseContext();return true;
    });
    if(lost){
      await p.waitForFunction(()=>!window.__bloodmagic.snapshot().ready);
      await p.evaluate(()=>window.restoreStrata());
      await p.waitForFunction(()=>window.__bloodmagic.snapshot().ready);
      await visible(p);
    }
  }
  await plate(p,1);await view(p,"relief");
  assert.ok((await read(p)).height>400);
  await visible(p);
  await view(p,"layers");await view(p,"plan");await view(p,"matrix");
  console.log("Camera, measurement, projection, 4K and SVG exports passed with",start.renderer);
}

async function facility(p){
  await plate(p,2);
  const start=await read(p);
  assert.equal(start.view,"layers");
  assert.equal(start.devices,256);
  assert.equal(start.tag,"CAM-202");
  await visible(p);
  await view(p,"relief");await view(p,"matrix");await view(p,"flow");
  await visible(p);
  for(const [width,height] of [[320,640],[390,844],[568,320],[741,760],[1024,768],[1440,900]]){
    await p.setViewportSize({width,height});
    await controls(p);
  }
  await p.click("#next");
  const tag=(await read(p)).tag;
  assert.equal(tag,"PTZ-201");
  const url=await p.locator("#open").getAttribute("href");
  assert.equal(new URL(url).searchParams.get("tag"),tag);
  await p.locator("#ink").press("Enter");
  assert.equal((await read(p)).view,"plan");
  await p.goto(url);
  await p.waitForFunction(name=>window.__bloodmagic?.snapshot().facility?.focus===name,tag);
  const back=p.locator("#fac-flow");
  assert.ok(await back.isVisible());
  await p.goto(await back.getAttribute("href"));
  await p.waitForSelector("body[data-ready]");
  assert.equal((await read(p)).view,"flow");
  assert.equal((await read(p)).tag,tag);
  console.log("Equipment links round-tripped through Blueprint Studio");
}

async function earth(p){
  await plate(p,3);
  assert.ok(Math.abs((await read(p)).height-2292.5)<.1);
  await p.click("#about");
  assert.match(await p.textContent("#stats"),/111,554/);
  assert.match(await p.locator("#source").getAttribute("href"),/web_map_studio/);
  await p.keyboard.press("Escape");
  for(const name of ["relief","layers","plan","matrix"]){await view(p,name);await visible(p);}
  await plate(p,4);await view(p,"layers");
  assert.equal((await read(p)).from,"London");
  assert.equal((await read(p)).to,"New York");
  await p.click("#connect");await p.selectOption("#origin","Sydney");await p.selectOption("#dest","Vancouver");
  await p.click("#swap");
  assert.equal(await p.inputValue("#origin"),"Vancouver");
  await p.click("#plot");
  const state=await read(p);
  assert.equal(state.to,"Sydney");
  assert.ok(state.metres>12000000);
  await p.setViewportSize({width:390,height:844});
  await p.reload();await p.waitForSelector("body[data-ready]");
  assert.equal((await read(p)).to,"Sydney");
  assert.equal((await read(p)).from,"Vancouver");
  await controls(p);
  await view(p,"plan");await visible(p);
  await p.locator("#ink").press("ArrowRight");
  assert.notEqual((await read(p)).to,"Sydney");
  await view(p,"matrix");await visible(p);
  await view(p,"relief");
  console.log("Survey, route picker, globe and date line passed");
}

async function localFile(p){
  await load(p,"mode=5&reduced=1");
  const field=p.locator("#field");
  assert.ok(await field.isVisible());
  await p.waitForLoadState("networkidle");
  // Playwright's WebKit offline emulation fails even File.slice reads.
  // Refuse HTTP(S) explicitly so file input and Blob URLs still work.
  const http=/^https?:/;
  if(webkitRun)await p.route(http,r=>r.abort());
  else await p.context().setOffline(true);
  const requests=[];
  const observe=r=>{
    // Changing the active tab can make Chrome revalidate the favicon.
    if(r.url()===new URL("mark.svg",base).href&&r.method()==="GET"&&!r.postData())return;
    if(r.url().startsWith("http"))requests.push(r.url());
  };
  p.on("request",observe);
  const data=readFileSync(join(__dirname,"../docs/web_map_studio/data/rim-elevation.tif"));
  const file=buffer=>p.setInputFiles("#elevation",{name:"private-grid-384.tif",mimeType:"image/tiff",buffer});
  await file(data.subarray(0,100));
  await p.waitForSelector("#file-note.error");
  assert.ok(!await p.isVisible("#framing"));
  await file(data);
  await p.waitForSelector("#framing:not([hidden]), #file-note.error");
  assert.ok(await p.isVisible("#framing"),await p.textContent("#file-note"));
  assert.ok(await p.isDisabled("#compose"));
  await p.selectOption("#unit","9001");
  await p.fill("#field-name","Window & study");
  await p.fill("#side","257");
  await p.fill("#column","105");await p.fill("#row","309");
  await p.click("#compose");
  await p.waitForSelector("#local.active");
  const local=await read(p);
  assert.equal(local.scene,"field");
  assert.ok(local.height>2000&&local.height<3000);
  await visible(p);
  assert.ok(!p.url().includes("384")&&!p.url().includes("Window"));
  await p.click("#print");
  const svg=(await download(p,"#graphite")).toString();
  assert.match(svg,/WINDOW &amp; STUDY/);
  assert.doesNotMatch(svg,/private-grid-384/);
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>!document.querySelector("#graphite").hasAttribute("href"));
  assert.equal(await p.getAttribute("#ivory img","src"),null);
  assert.equal(await p.textContent("#print-info"),"");
  await p.click("#local");
  await file(data.subarray(0,100));
  await p.waitForSelector("#file-note.error");
  assert.match(await p.textContent("#file-note"),/retained/);
  assert.ok(await p.isVisible("#framing"));
  assert.ok(await p.isEnabled("#compose"));
  for(const [id,expected] of [["field-name","Window & study"],["side","257"],["column","105"],["row","309"]])
    assert.equal(await p.inputValue("#"+id),expected);
  await p.click("#compose");
  await p.waitForSelector("#field",{state:"hidden"});
  assert.equal((await read(p)).height,local.height);
  p.off("request",observe);
  if(webkitRun)await p.unroute(http);
  else await p.context().setOffline(false);
  assert.deepEqual(requests,[]);
  await p.click("#local");await p.click("#forget");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().mode===0);
  await p.click("#local");
  assert.ok(!await p.isVisible("#framing"));
  assert.equal(await p.inputValue("#field-name"),"Field study");
  assert.equal(await p.textContent("#source-grid"),"");
  await p.keyboard.press("Escape");
  await controls(p);
  await p.setViewportSize({width:1440,height:900});
  console.log("Local imports handled truncated data, placement, file privacy and vector output");
}

async function recovery(p){
  const route="**/data/rim-elevation.tif";
  await p.route(route,r=>r.abort());
  await load(p,"mode=3&renderer=canvas");
  assert.equal((await read(p)).mode,0);
  assert.equal((await read(p)).renderer,"canvas");
  assert.match(await p.textContent("#note"),/retry/i);
  await p.click("#dismiss");
  await p.unroute(route);
  let release;
  const stalled=new Promise(resolve=>release=resolve);
  await p.route(route,async r=>{await stalled;await r.abort().catch(()=>{});});
  const asked=p.waitForRequest(route);
  await p.click('[data-mode="3"]');
  await asked;
  await plate(p,1);
  release();await p.unroute(route);await frame(p);
  assert.equal((await read(p)).mode,1);
  assert.ok(!await p.isVisible("#message"));
  for(const mode of [1,2,3,4,0]){
    if(mode!==1)await plate(p,mode);
    await visible(p);
  }
  await view(p,"matrix");await p.click("#spectrum");await visible(p);
  await p.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==="webgl2"?null:original.call(this,type,...args);
    };
  });
  await load(p,"mode=2&view=flow&tag=CAM-202");
  assert.equal((await read(p)).renderer,"canvas");
  await visible(p);
  console.log("Missing survey, cancellation and automatic software fallback passed");
}
async function catalog(p){
  await p.goto(new URL("storybook/?story=bm_strata",base).href);
  await p.waitForFunction(()=>document.querySelector(".meter")?.textContent.includes("Section high"));
  assert.equal(await p.textContent("#tab-preview"),"Design preview");
  const original=await p.textContent(".meter");
  await p.fill("#terrain-2","530");
  assert.notEqual(await p.textContent(".meter"),original);
  await p.click("[data-live]");
  const frame=p.frameLocator("#studio-iframe");
  await frame.locator("body[data-ready]").waitFor();
  assert.ok(await frame.locator("#ink").isVisible());
  await p.goto(new URL("guides/?read=strata",base).href);
  await p.waitForSelector(".guide-content h1");
  assert.equal(await p.locator(".guide-content .badge-open").count(),0);
  console.log("Interactive Storybook specimen, embedded studio and guide passed");
}

async function run(browser){
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,reducedMotion:"no-preference"});
  p.setDefaultTimeout(base.protocol==="https:"?60000:24000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{
    const u=new URL(r.url());
    if(u.protocol.startsWith("http")&&(u.origin!==base.origin||r.method()!=="GET"))errors.push(r.url());
  });
  p.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  await drawing(p);
  await facility(p);
  await earth(p);
  await localFile(p);
  await catalog(p);
  await recovery(p);
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await (webkitRun?webkit:chromium).launch(webkitRun?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
  console.log("Strata passed on "+(webkitRun?"WebKit":"Chrome"));
})().catch(e=>{console.error(e);process.exitCode=1;});
