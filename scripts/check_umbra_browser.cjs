// node scripts/check_umbra_browser.cjs http://127.0.0.1:8769/
// Set ATLAS_WEBKIT=1 and ATLAS_WEBKIT_BIN to use local WebKit.
const assert=require("node:assert/strict");
const {chromium,webkit}=require("playwright-core");
const {readFileSync}=require("node:fs");
const wk=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8769/").replace(/\/?$/,"/"));
const target=new URL("web_umbra_studio/",base);
const snap=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const click=async(p,selector)=>{await p.locator(selector).click();await frame(p);};
const wait=p=>p.waitForFunction(()=>{const s=window.__bloodmagic?.snapshot();return s?.ready && !s.loading && s.peak;});
async function shot(p,selector) {
  const count=await p.locator(selector).evaluate(el=>{
    const src=el.shadowRoot?.querySelector("canvas")??el;
    const c=document.createElement("canvas");
    c.width=180;c.height=104;
    const g=c.getContext("2d");g.drawImage(src,0,0,c.width,c.height);
    const data=g.getImageData(0,0,c.width,c.height).data;
    let n=0;
    for (let i=0;i<data.length;i+=4) if (data[i]+data[i+1]+data[i+2]>130) n++;
    return n;
  });
  assert(count>45,"Blank view "+selector+" "+count);
}
async function checkLayout(p) {
  const metrics=await p.evaluate(()=>[document.body.scrollWidth-innerWidth,document.body.scrollHeight-innerHeight]);
  assert.deepEqual(metrics,[0,0]);
}
async function download(p,button) {
  await click(p,"#save");
  const [d]=await Promise.all([p.waitForEvent("download"),p.locator(button).click()]);
  assert.equal(await d.failure(),null);
  const bytes=readFileSync(await d.path());
  await d.delete();
  return bytes;
}
function tone() {
  const bytes=Buffer.alloc(44+48000*4);
  bytes.write("RIFF");bytes.writeUInt32LE(bytes.length-8,4);
  bytes.write("WAVEfmt ",8);bytes.writeUInt32LE(16,16);
  bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);
  bytes.writeUInt32LE(48000,24);bytes.writeUInt32LE(192000,28);
  bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);
  bytes.write("data",36);bytes.writeUInt32LE(bytes.length-44,40);
  for (let i=0;i<48000;i++) {
    const x=Math.round(16384*Math.sin(2*Math.PI*937.5*i/48000));
    bytes.writeInt16LE(x,44+i*4);bytes.writeInt16LE(-x,46+i*4);
  }
  return {name:"Counterphase.wav",mimeType:"audio/wav",buffer:bytes};
}
async function checkWindow(p) {
  const el=p.locator("#trim");
  const box=await el.boundingBox();
  const drag=async(from,to,y,shift=false)=>{
    const x=k=>box.x+box.width*k,h=box.y+box.height*y;
    await p.mouse.move(x(from),h);
    if (shift) await p.keyboard.down("Shift");
    await p.mouse.down();
    await p.mouse.move(x(to),h,{steps:7});
    await p.mouse.up();
    if (shift) await p.keyboard.up("Shift");
    await frame(p);
  };
  await el.evaluate(x=>{
    window.edits=[];
    x.addEventListener("rangechange",e=>window.edits.push(e.detail));
  });
  await drag(.65,.25,.45,true);
  const a=await snap(p);
  assert(Math.abs(a.start-24)<.25 && Math.abs(a.end-62.4)<.25 && !a.running,JSON.stringify(a));
  await drag(a.start/96,.36,.19);
  const b=await snap(p);
  assert(Math.abs(b.start-34.56)<.25 && b.end===a.end,JSON.stringify(b));
  await drag(b.end/96,.47,.81);
  const c=await snap(p);
  assert(Math.abs(c.end-45.12)<.25 && c.start===b.start,JSON.stringify(c));
  assert.equal((await p.evaluate(()=>window.edits)).length,3);
  const start=el.getByRole("slider",{name:"Loop start"}),end=el.getByRole("slider",{name:"Loop end"});
  await start.press("ArrowRight");await frame(p);
  assert(Math.abs((await snap(p)).start-c.start-.01)<1e-6);
  await end.press("Home");await frame(p);
  const d=await snap(p);
  assert(Math.abs(d.end-d.start-.1)<1e-6);
  await end.press("End");
  await start.press("Home");await frame(p);
  const full=await snap(p);
  assert.equal(full.start,0);
  assert.equal(full.end,96);
  assert(await p.locator("#clear").isDisabled());
  await p.mouse.move(2,2);
  console.log("reverse range creation, both trim handles, active limit, Home and End");
}

async function checkOriginal(p) {
  await p.goto(target+"?mode=2&reduced=1");
  await wait(p);await frame(p);
  const s=await snap(p);
  assert.equal(s.running,false);assert.equal(s.sound,false);assert.equal(s.mode,2);assert(s.quiet);
  assert(s.peak>.65 && s.peak<1);
  assert.equal(s.duration,96);await shot(p,"#field");
  await click(p,"#quiet");
  await shot(p,"#gain");
  if (!wk && s.renderer==="WebGL 2") assert.equal(await p.locator("#gain").getAttribute("data-render"),"light");
  await click(p,"#unity");
  await p.locator("#gain").press("Shift+ArrowDown");await frame(p);
  assert.equal((await snap(p)).gain,-1);
  await click(p,"#up");assert.equal((await snap(p)).gain,0);
  await checkWindow(p);
  await click(p,"#peak");
  assert((await snap(p)).time>60);
  await click(p,"#mark-in");
  await p.locator("#timeline").press("PageUp");await frame(p);
  await click(p,"#mark-out");
  const loop=await snap(p);
  assert(Math.abs(loop.end-loop.start-1)<.02);
  const wav=await download(p,"#wav");
  assert.equal(wav.toString("ascii",0,4),"RIFF");
  assert(Math.abs(wav.readUInt32LE(40)/192000-1)<.02);
  await click(p,"#clear");assert.equal((await snap(p)).start,0);
  for(const n of [1,3,0,2]) {
    await click(p,'[data-mode="'+n+'"]');
    assert.equal((await snap(p)).mode,n);await shot(p,"#field");
  }
  await click(p,'[data-color="Ice"]');
  await p.locator("#zoom").fill("132");await frame(p);
  assert.equal((await snap(p)).zoom,1.32);
  await click(p,"#default-fx");
  assert.equal((await snap(p)).color,"Auto");assert.equal((await snap(p)).zoom,1);
  await click(p,'[data-view="split"]');await shot(p,"#scope");
  await click(p,"#sound");
  await p.waitForFunction(()=>!document.getElementById("sound").disabled);
  assert.equal((await snap(p)).sound,true,await p.locator("#notice").textContent());
  await click(p,"#play");
  await p.waitForFunction(t=>window.__bloodmagic.snapshot().time>t+.06,(await snap(p)).time);
  const r=await p.locator("#field").boundingBox();
  await p.mouse.move(r.x+r.width*.45,r.y+r.height*.54);await p.mouse.down();
  await p.mouse.move(r.x+r.width*.71,r.y+r.height*.66,{steps:3});await p.mouse.up();
  await click(p,"#play");await click(p,"#sound");
  assert(!(await snap(p)).sound);
  await click(p,"#clean");assert(await p.locator("header").isHidden());
  await p.keyboard.press("Escape");assert(await p.locator("header").isVisible());
  await click(p,'[data-view="field"]');
  const png=await download(p,"#still");
  assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),3840);
  console.log("score, muted startup, seek, loop, WAV and 4K, movements, gestures, gain and stereo",s.renderer);
}
async function checkTracks(p) {
  await p.locator("#material").selectOption("cassini");await wait(p);await frame(p);
  const s=await snap(p);
  assert.equal(s.material,"cassini");assert.equal(s.view,"spectrum");
  assert(Math.abs(s.duration-40.49)<.02);
  await shot(p,"#spectrum");await click(p,'[data-projection="map"]');await shot(p,"#spectrum");
  await p.locator("#limit").selectOption("6000");
  await p.locator("#floor").fill("-66");await frame(p);
  const box=await p.locator("#spectrum").boundingBox();
  await p.mouse.click(box.x+box.width*.63,box.y+box.height*.42);
  await frame(p);assert((await snap(p)).time>22 && (await snap(p)).time<27);
  assert.match(await p.locator("#reading").textContent(),/Hz.*dBFS/);
  const png=await download(p,"#still");
  assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),3840);
  assert(png.includes("NASA and The University of Iowa"));
  await p.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
  },"data:image/png;base64,"+png.toString("base64"));
  const credited=await download(p,"#wav");
  assert(credited.includes("CC BY 3.0") && credited.includes("The University of Iowa"));
  const requests=[];
  const request=r=>{
    if (r.url()===new URL("score-worker.js",target).href && r.method()==="GET" && !r.postData()) return;
    requests.push(r.url());
  };
  p.on("request",request);
  await p.locator("#file").setInputFiles(tone());await wait(p);await frame(p);
  const input=await snap(p);
  assert.equal(input.material,"local");assert.equal(input.duration,1);assert(Math.abs(input.peak-.5)<1e-4);
  const sample=await p.locator("#spectrum").evaluate(el=>el.sample(.5,937.5));
  assert(Math.abs(sample.value-.5)<.001);
  await click(p,'[data-view="scope"]');
  // Exact counterphase collapses to a thin horizontal line. Downsampling
  // the plot to a thumbnail can erase it, so verify the original pixels.
  const line=await p.locator("#scope").evaluate(c=>{
    const {width:w,height:h}=c;
    const data=c.getContext("2d").getImageData(0,0,w,h).data;
    let x0=w,x1=0,hits=0;
    for (let y=Math.floor(h/2)-3;y<=Math.floor(h/2)+3;y++) {
      for (let x=0;x<w;x++) {
        const i=(y*w+x)*4;
        if (data[i]>100) {hits++;x0=Math.min(x,x0);x1=Math.max(x,x1);}
      }
    }
    return {span:(x1-x0)/Math.min(w,h),hits};
  });
  assert(line.span>.55 && line.hits>240,JSON.stringify(line));
  await click(p,"#unity");
  const wave=await download(p,"#wav");
  assert.equal(wave.readUInt32LE(40),192000);assert.equal(wave.readInt16LE(48),-wave.readInt16LE(50));
  await p.locator("#file").setInputFiles({name:"broken.wav",mimeType:"audio/wav",buffer:Buffer.from("invalid")});
  await wait(p);
  assert.match(await p.locator("#notice").textContent(),/could not decode/);
  assert.equal((await snap(p)).duration,1);
  p.off("request",request);
  assert.deepEqual(requests.filter(x=>!x.startsWith("blob:")),[]);
  console.log("Cassini, linked frequency cursor, local counterphase, invalid input, no local upload");
}
async function screens(p) {
  await p.goto(target+"?source=cassini&still=1&time=19&plot=map");
  await wait(p);
  for (const [width,height] of [[320,668],[390,844],[667,375],[812,360],[768,1024],[1100,790]]) {
    await p.setViewportSize({width,height});await frame(p);await checkLayout(p);
    await shot(p,"#spectrum");
  }
  await p.goto(target+"?source=cassini&mode=1&view=field&renderer=software&still=1");
  await wait(p);await frame(p);
  assert.equal((await snap(p)).renderer,"Contours");await shot(p,"#field");
  await p.goto(new URL("web_schematic_studio/?mode=3&instruments=1&pass=1",base).href);
  await p.waitForFunction(()=>window.__bloodmagic?.snapshot()?.instruments);
  assert.equal((await snap(p)).pass,1);
  console.log("mobile, landscape, tablet, software rendering and mission link");
}

async function checkComponents(p) {
  // Serve just the guide example, without any studio scripts or styles.
  const guide=readFileSync("docs/guides/light-controls.md","utf8");
  const html=guide.split("```html\n")[1].split("\n```")[0];
  const snippet=guide.split("```js\n").slice(1).map(part=>part.split("\n```")[0]).join("\n");
  const demo=new URL("components/sample.html",base).href;
  await p.route(demo,route=>route.fulfill({contentType:"text/html",body:html.replace("</script>",snippet+"\n</script>")}));
  await p.goto(demo);
  await p.waitForSelector("bm-signal-strip[aria-valuenow]");
  const dial=p.locator("bm-light-dial");
  await dial.press("ArrowRight");await frame(p);
  assert.equal(await dial.getAttribute("aria-valuetext"),"-5.9 decibels");
  assert.equal(await p.locator("input[type=range]").inputValue(),"-5.9");
  assert.equal(await p.locator("bm-signal-strip").getAttribute("aria-valuenow"),"-5.9");
  await dial.press("Enter");await frame(p);
  assert.equal(await p.locator("output").textContent(),"Amplitude × 1.000");
  await p.locator("input[type=checkbox]").check();await frame(p);
  assert.equal(await dial.getAttribute("data-render"),"vector");
  const handle=p.getByRole("slider",{name:"Start",exact:true});
  await handle.press("ArrowRight");await frame(p);
  assert(Math.abs(Number(await handle.getAttribute("aria-valuenow"))+17.9)<1e-6);
  await p.locator("bm-signal-strip").press("End");await frame(p);
  assert.equal(await dial.getAttribute("aria-valuenow"),"6");
  const valid=await p.evaluate(async()=>{
    const {loadControls}=await import("./light/controls.js");
    const a=await loadControls();
    const n=a.adjust({min:0,max:.07,step:.01,value:.07},3,-1);
    const el=document.querySelector("bm-light-dial");
    const broken=[{min:2,max:1},{step:Infinity},{origin:-3},{value:NaN}];
    return Math.abs(n-.06)<1e-9 && broken.every(opts=>{
      try { el.configure(opts); return false; } catch (error) {return error instanceof RangeError;}
    });
  });
  assert(valid);
  console.log("standalone guide example, keyboard, bidirectional bindings and decimal steps");
}

async function irregular(p) {
  await p.setViewportSize({width:1490,height:926});
  await p.goto(new URL("components/starter.html",base).href);
  await p.waitForSelector("#cursor[aria-valuenow]");
  // Run the separate sampled-control module exactly as published.
  const guide=readFileSync("docs/guides/light-controls.md","utf8");
  const example=guide.split("```javascript\n")[1].split("\n```")[0];
  await p.evaluate(code=>{
    document.body.replaceChildren();
    const el=document.createElement("script");
    el.type="module";el.textContent=code;
    document.body.append(el);
  },example);
  const sample=p.getByRole("slider",{name:"Elapsed time",exact:true});
  await sample.waitFor();
  await sample.press("ArrowRight");await frame(p);
  assert.equal(await sample.getAttribute("aria-valuetext"),"320 ms");
  await p.getByRole("slider",{name:"End",exact:true}).press("ArrowLeft");await frame(p);
  assert.equal(await sample.evaluate(el=>el.reference),320);
  assert.equal(await sample.evaluate(el=>el.value),10);
  // Put a standalone range over an irregular clock, in milliseconds.
  const t=1694501000000;
  const checks=await p.evaluate(async t=>{
    const {SampleScale}=await import("./light/controls.js");
    document.body.replaceChildren();
    const el=document.createElement("bm-signal-window");
    el.id="window";
    el.style.cssText="width:800px;height:108px";
    document.body.append(el);
    const values=new Float64Array([t,t+10,t+320,t+900,t+1000]);
    const stops=new SampleScale(values);
    el.configure({stops,page:2});
    values.fill(0);
    el.setRange(t+10,t+900);
    const rejects=fn=>{try{fn();return false;}catch(e){return e instanceof RangeError;}};
    const dial=document.createElement("bm-light-dial");
    dial.id="dial";
    dial.style.width="200px";
    document.body.append(dial);
    dial.configure({stops,min:t+10,max:t+900,origin:t+320,page:2});
    dial.reference=t+1000;
    dial.value=t+135;
    const snapped=dial.value===t+10;
    dial.seekFraction(.91);
    const limit=dial.value===t+900 && dial.fraction===.9;
    dial.reset();
    return [stops.length===5,stops.gap===10,stops.valueAt(2)===t+320,stops.index(t+165)===1,
      stops.index(t+165.1)===2,stops.at(.35)===t+320,stops.at(.91)===t+900,stops.at(Infinity)===t,
      stops.moveBy(t+900,-1)===t+320,stops.moveBy(t+10,-99)===t,
      new SampleScale([-1e16,0,1]).at(1)===1,el.stops===dial.stops,snapped,limit,
      dial.fraction===.32,dial.reference===t+1000,
      rejects(()=>dial.configure({stops,origin:t+20})),rejects(()=>dial.configure({stops,step:2})),
      rejects(()=>el.setRange(t,t+5)),rejects(()=>el.setRange(t,t)),
      ...[[t],[3,3],[4,1],[0,NaN],[0,Infinity],[-1e308,1e308]].map(stops=>rejects(()=>el.configure({stops}))),
      rejects(()=>el.configure({stops:[1,2],step:1}))];
  },t);
  assert(checks.every(Boolean));
  await frame(p);
  const a=p.getByRole("slider",{name:"Start",exact:true}),b=p.getByRole("slider",{name:"End",exact:true});
  const limits=()=>p.locator("#window").evaluate(el=>[el.start,el.end]);
  assert.deepEqual(await limits(),[t+10,t+900]);
  assert.equal(await a.getAttribute("aria-valuemax"),String(t+320));
  assert.equal(await b.getAttribute("aria-valuemin"),String(t+320));
  await a.press("ArrowRight");
  await b.press("ArrowLeft");
  assert.deepEqual(await limits(),[t+320,t+900]);
  await a.press("PageDown");await b.press("End");
  assert.deepEqual(await limits(),[t,t+1000]);
  const r=await p.locator("#window").boundingBox();
  await p.keyboard.down("Shift");
  await p.mouse.move(r.x+r.width*.91,r.y+42);
  await p.mouse.down();
  await p.mouse.move(r.x+r.width*.35,r.y+42,{steps:9});
  await p.mouse.up();await p.keyboard.up("Shift");
  assert.deepEqual(await limits(),[t+320,t+900]);
  const dial=p.locator("#dial");
  await dial.press("Shift+ArrowRight");
  assert.equal(await dial.evaluate(el=>el.value),t+900);
  await dial.press("PageDown");
  assert.equal(await dial.evaluate(el=>el.value),t+10);
  await dial.press("Enter");
  assert.equal(await dial.evaluate(el=>el.value),t+320);
  await dial.evaluate((el,t)=>el.configure({stops:[t,t+1,t+900]}).increment(),t);
  await frame(p);
  assert.equal(await dial.getAttribute("aria-valuenow"),String(t+1));
  assert.equal(await dial.getAttribute("aria-valuetext"),String(t+1));
  await dial.evaluate(el=>el.configure({min:0,max:5,step:.5}).increment());
  assert.equal(await dial.evaluate(el=>el.value),.5);
  console.log("sampled dials and intervals, physical placement, reverse selection, 1 ms keyboard and ARIA bounds");
}

async function checkStarter(p) {
  await p.goto(new URL("components/starter.html",base).href);
  await p.waitForSelector("#cursor[aria-valuenow]");
  const file=p.locator("#file");
  const load=async text=>{
    await file.setInputFiles({name:"Series.csv",mimeType:"text/csv",buffer:Buffer.from(text)});
    await p.waitForFunction(()=>!document.getElementById("open").disabled);
    await frame(p);
  };
  const stats=()=>p.locator("dd").allTextContents();
  const sample=()=>p.locator("#value").textContent();
  const sent=[];
  const track=r=>{if (r.method()!=="GET") sent.push(r.url());};
  p.on("request",track);
  await load("2, 3\n-6,8,1");
  assert.equal(await p.locator("#source").textContent(),"Series.csv");
  assert.deepEqual(await stats(),["4","-6","8"]);
  assert.equal(await sample(),"-6");
  await p.locator("#cursor").press("ArrowLeft");
  assert.equal(await sample(),"3");
  await p.locator("#strip").press("End");
  assert.equal(await sample(),"1");
  await p.getByRole("slider",{name:"Last sample",exact:true}).press("PageDown");
  assert.equal(await sample(),"8");
  assert.deepEqual(await stats(),["3","-6","8"]);
  await load("2, ,3");
  assert.match(await p.locator("#status").textContent(),/Missing/);
  await load("x,y\n3,4");
  assert.match(await p.locator("#status").textContent(),/header/);
  await load("1e99,2");
  assert.match(await p.locator("#status").textContent(),/finite/);
  assert.equal(await sample(),"8");
  assert.deepEqual(await stats(),["3","-6","8"]);
  await click(p,"#low");
  assert.equal(await sample(),"-6");
  await click(p,"#zoom");
  assert.equal(await p.locator("#bounds").textContent(),"2 – 4");
  assert(await p.locator("#zoom").isDisabled());
  await p.locator("#cursor").press("Home");
  assert.equal(await sample(),"3");
  await p.locator("#overview").press("End");await frame(p);
  assert.equal(await p.locator("#bounds").textContent(),"3 – 5");
  assert.equal(await sample(),"1");
  await click(p,"#full");
  assert.equal(await p.locator("#bounds").textContent(),"1 – 5");
  assert.deepEqual(await stats(),["3","-6","8"]);
  await click(p,"#high");
  assert.equal(await sample(),"8");

  // A single negative excursion shares a column with positive samples.
  // The marker must land on the selected raw sample, even before zooming.
  const dense=Array(8193).fill(1);
  dense[4096]=-1;
  await load(dense.join(","));
  await click(p,"#low");
  assert.equal(await sample(),"-1");
  assert.equal(await p.locator("#cursor").getAttribute("aria-valuenow"),"4096");
  const onLow=await p.locator("#strip").evaluate(el=>{
    const c=el.shadowRoot.querySelector("canvas");
    const g=c.getContext("2d"),x=Math.floor(c.width/2)+2,y=Math.floor(.9*c.height);
    const [r,green,b,alpha]=g.getImageData(x,y,1,1).data;
    return r>green+60 && r>b+80 && alpha>200;
  });
  assert(onLow,"Cursor marker must match the actual minimum");
  await click(p,"#zoom");
  await p.getByRole("slider",{name:"First sample",exact:true}).press("PageUp");
  await click(p,"#zoom");
  await click(p,"#low");
  assert.equal(await p.locator("#cursor").getAttribute("aria-valuenow"),"4096");
  await load("-2.5e-2 +.5");
  assert.deepEqual(await stats(),["2","-0.025","0.5"]);
  assert(await p.locator("#zoom").isDisabled());
  await click(p,"#reset");
  assert.equal(await p.locator("#source").textContent(),"Synthetic sweep");
  await p.setViewportSize({width:360,height:800});await frame(p);
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await shot(p,"#strip");
  await p.setViewportSize({width:1490,height:926});
  p.off("request",track);
  assert.deepEqual(sent,[]);
  console.log("starter download, local file, range statistics, raw peak, zoom, overview, failed import recovery and phone");
}

async function checkCatalog(p) {
  await p.setViewportSize({width:1490,height:926});
  await p.goto(base.href);
  const card=p.locator("article[data-showcase=umbra_studio]");
  await card.scrollIntoViewIfNeeded();
  // The card DOM precedes the asynchronous playground WASM boot. Wait
  // for the first opaque canvas paint even on an uncached hosted page.
  await p.waitForFunction(()=>{
    const canvas=document.getElementById("preview-umbra_studio");
    return canvas?.getContext("2d")?.getImageData(0,0,1,1).data[3]===255;
  });
  await frame(p);
  await shot(p,"#preview-umbra_studio");
  await card.locator(".btn-mount-frame").click();
  await card.frameLocator("iframe").locator("#field").waitFor({state:"visible"});
  await p.goto(new URL("storybook/?story=bm_light_controls",base).href);
  await p.waitForSelector(".light-rack [data-flight][href]");
  const [kit]=await Promise.all([p.waitForEvent("download"),p.locator("[data-kit]").click()]);
  assert.equal(await kit.failure(),null);
  assert.equal(kit.suggestedFilename(),"bloodmagic-light-controls.zip");
  const bytes=readFileSync(await kit.path());
  await kit.delete();
  assert.equal(bytes.readUInt32LE(0),0x04034b50);
  assert(bytes.includes("light/controls.d.ts") && bytes.includes("light/umbra.wasm"));
  const d=p.locator(".light-rack bm-light-dial");
  assert.equal(await d.count(),3);
  await click(p,".light-rack [data-note]");
  await p.waitForFunction(()=>document.querySelector(".light-rack bm-signal-strip").value>0);
  await click(p,".light-rack [data-note]");
  await d.nth(0).press("PageDown");
  await d.nth(1).press("ArrowRight");
  await d.nth(2).press("Enter");
  await frame(p);
  assert.equal(await d.nth(0).getAttribute("aria-valuenow"),"-7");
  assert.equal(await d.nth(1).getAttribute("aria-valuenow"),"18.1");
  assert.equal(await d.nth(2).getAttribute("aria-valuenow"),"0");
  assert.match(await p.locator(".light-rack output").last().textContent(),/33\.68\d km\/s/);
  const iris=await p.locator("[data-iris]").evaluate(a=>a.href);
  const flight=await p.locator("[data-flight]").evaluate(a=>a.href);
  await click(p,"[data-live]");
  const embed=await (await p.locator("#studio-iframe").elementHandle()).contentFrame();
  await wait(embed);
  assert.equal((await snap(embed)).gain,-7);
  await click(p,"#tab-preview");
  await p.waitForSelector(".light-rack [data-flight][href]");
  assert.equal(await d.nth(0).getAttribute("aria-valuenow"),"-7");
  const river=p.locator(".light-bench [data-measure]");
  assert.equal(new URL(await river.evaluate(a=>a.href)).searchParams.get("quiet"),"1");
  await river.click();
  await p.waitForSelector("#interval[open] #startDial[data-render]");
  assert.equal(await p.locator("#startDial").getAttribute("data-render"),"vector");
  assert.equal(await p.locator("#difference").textContent(),"+6,800");
  await p.goto(iris);
  await p.waitForFunction(()=>window.__bloodmagic?.snapshot().instruments);
  assert(Math.abs((await snap(p)).time-(18.1-4)/4.5)<1e-5);
  await p.goto(flight);
  await p.waitForFunction(()=>window.__bloodmagic?.snapshot().instruments);
  assert.equal((await snap(p)).pass,12);
  assert(Math.abs(await p.locator("#dial").evaluate(el=>el.value))<.001);
  await p.goto(new URL("guides/?read=light-controls",base).href);
  await p.locator('article a[href*="web_umbra_studio"]').first().waitFor();
  const body=await p.locator("body").innerText();
  assert(body.includes("Cassini attribution") && body.includes("loadControls"));
  await p.goto(new URL("api/bm_light_controls.html",base).href);
  const api=await p.locator("body").innerText();
  for(const symbol of ["Scale","SampleScale","Dial","envelope","Relief","waveform"]) assert(api.includes(symbol));
  console.log("playground mount, three live Storybook bindings, linked studios, guide and API");
}

async function run() {
  const browser=wk?await webkit.launch({executablePath:process.env.ATLAS_WEBKIT_BIN}):
    await chromium.launch({channel:"chrome",args:["--mute-audio"]});
  try {
    const p=await browser.newPage({viewport:{width:1490,height:926},reducedMotion:"reduce",acceptDownloads:true});
    p.setDefaultTimeout(50000);
    const failures=[];
    p.on("pageerror",e=>failures.push(e.message));
    p.on("response",r=>{if (r.status()>=400 && r.url().startsWith(base.href)) failures.push(r.status()+" "+r.url());});
    // Run the actual clock and graph with a silent sink.
    await p.addInitScript(()=>{
      if (!window.AudioContext) return;
      const original=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(node,...args) {
        if (node===this.context.destination && this.context instanceof AudioContext) {
          const mute=this.context.createGain();mute.gain.value=0;
          original.call(mute,node);
          return original.call(this,mute,...args);
        }
        return original.call(this,node,...args);
      };
    });
    await checkComponents(p);await checkCatalog(p);await checkStarter(p);await irregular(p);
    await checkOriginal(p);await checkTracks(p);await screens(p);
    assert.deepEqual(failures,[]);
    console.log((wk?"WebKit":"Chrome")+" Umbra Studio OK");
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
