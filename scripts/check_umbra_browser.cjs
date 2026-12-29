// node scripts/check_umbra_browser.cjs http://127.0.0.1:8769/
// Set ATLAS_WEBKIT=1 and ATLAS_WEBKIT_BIN to use local WebKit.
const assert=require("node:assert/strict");
const {chromium,webkit}=require("playwright-core");
const {readFileSync}=require("node:fs");
const wk=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8769/").replace(/\/?$/,"/"));
const target=new URL("web_umbra_studio/",base);
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const click=async(p,selector)=>{await p.locator(selector).click();await frame(p);};
const wait=p=>p.locator("body[data-ready]").waitFor();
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
async function screens(p) {
  await p.goto(target+"?source=cassini&still=1&time=19&plot=map");
  await wait(p);
  for (const [width,height] of [[320,668],[390,844],[667,375],[812,360],[768,1024],[1100,790]]) {
    await p.setViewportSize({width,height});await frame(p);await checkLayout(p);
    await shot(p,"canvas[data-blood]");
  }
  await p.goto(target+"?source=cassini&mode=1&view=field&renderer=software&still=1");
  await wait(p);await frame(p);
  await shot(p,"canvas[data-blood]");
  await p.goto(new URL("web_schematic_studio/?mode=3&instruments=1&pass=1",base).href);
  await wait(p);
  await p.waitForFunction(()=>document.querySelector("[data-blood-live]")?.textContent.includes("Pass 1 of 22"));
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
  await p.waitForSelector("canvas[data-blood] + [role=status]",{state:"hidden"});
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

async function checkCatalog(p) {
  await p.setViewportSize({width:1490,height:926});
  await p.goto(new URL("playground.html",base).href);
  const card=p.locator("article[data-showcase=umbra_studio]");
  await card.scrollIntoViewIfNeeded();
  for (const name of ["umbra_studio", "schematic_studio"]) {
    const image=p.locator(`article[data-showcase="${name}"] img.preview-canvas`);
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(el=>el.decode());
    assert.equal(await image.getAttribute("src"),`./covers/${name}.webp`);
    await shot(p,`article[data-showcase="${name}"] img.preview-canvas`);
  }
  await card.locator(".btn-mount-frame").click();
  await card.frameLocator("iframe").locator("body[data-ready] canvas").waitFor({state:"visible"});
  await p.goto(new URL("storybook/?story=bm_light_controls",base).href);
  const bench=await (await p.locator(".light-preview iframe").elementHandle()).contentFrame();
  await wait(bench);await shot(bench,"canvas[data-blood]");
  const [kit]=await Promise.all([p.waitForEvent("download"),p.locator("[data-kit]").click()]);
  assert.equal(await kit.failure(),null);
  assert.equal(kit.suggestedFilename(),"bloodmagic-light-controls.zip");
  const bytes=readFileSync(await kit.path());
  await kit.delete();
  assert.equal(bytes.readUInt32LE(0),0x04034b50);
  assert(bytes.includes("libs/ui/bm_instruments/src/signal.blood") && bytes.includes("docs/components/instruments.wasm"));
  await p.goto(new URL("guides/?read=light-controls",base).href);
  await p.locator('article a[href*="web_umbra_studio"]').first().waitFor();
  const body=await p.locator("body").innerText();
  assert(body.includes("Cassini attribution") && body.includes("loadControls"));
  await p.goto(new URL("api/bm_light_controls.html",base).href);
  const api=await p.locator("body").innerText();
  for(const symbol of ["Scale","SampleScale","Dial","envelope","Relief","waveform"]) assert(api.includes(symbol));
  console.log("playground mount, Blood Storybook bench, starter, guide and API");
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
    await checkComponents(p);await checkCatalog(p);await irregular(p);
    await screens(p);
    assert.deepEqual(failures,[]);
    console.log((wk?"WebKit":"Chrome")+" Umbra Studio OK");
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
