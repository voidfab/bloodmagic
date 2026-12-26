import "../components/light/spectral-map.js";
import "../components/light/signal-window.js";
import {loadControls} from "../components/light/controls.js";
import {defaults} from "../components/light/field.js";
import {Transport,prepare,decode,strongest,reading} from "./player.js";
import {decibels,clock,drawScope,showMeter} from "./meters.js";
import {save,wave,still} from "./export.js";

const $=id=>document.getElementById(id);
const all=selector=>[...document.querySelectorAll(selector)];
const query=new URLSearchParams(location.search);
const player=new Transport();
const field=$("field"),scope=$("scope"),timeline=$("timeline"),dial=$("gain");
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const opts=defaults();
const spectrum=$("spectrum"),trim=$("trim");
let material="score";
let projection=query.get("plot")==="map"?"map":"relief";
function displaySpectrum() {
  shell("[data-projection]","projection",projection);
  const floor=Number($("floor").value),limit=Number($("limit").value);
  $("low").textContent=floor+" dBFS";
  $("floor").style.setProperty("--at",100*(floor+120)/78+"%");
  document.querySelector("output[for=floor]").textContent=floor;
  spectrum.show({projection,floor,limit});
  $("probe-help").textContent=(projection==="map"?"Drag horizontally for time. Move up for higher frequencies.":
    "Drag vertically for time. Point across the orange trace for frequency.")+" Readings are before output gain.";
}
let controls,ready=false,loading=false,controller,peak,view="field",mode=-1,frame=0,previous=0;
let travelling,release,messageTimer,finalDraw,hideTimer,lastVoice=0,locked=false;
let budget=.92,interval=0,frameCount=0;
const movement=[1.8,35,51,81];
const phase=t=>96*Math.min(.99999999,t/player.duration);

function notice(text="",timeout=4100) {
  clearTimeout(messageTimer);
  $("notice").textContent=text;
  $("notice").hidden=!text;
  if (timeout && text) messageTimer=setTimeout(()=>notice(),timeout);
}
function icon(button,name) { $(button).querySelector("use").setAttribute("href","#i-"+name); }
function pressed(id,yes) { $(id).setAttribute("aria-pressed",yes); }
function shell(group,key,arg) {
  for (const button of all(group)) button.setAttribute("aria-pressed",button.dataset[key]===arg);
}
function movementAt(t) {
  const n=Math.floor(phase(t)/24);
  if (mode===n) return;
  mode=n;
  for (const b of all("[data-mode]")) b.setAttribute("aria-current",Number(b.dataset.mode)===mode);
}
function schedule() {
  if (ready && !frame && !document.hidden && !locked) frame=requestAnimationFrame(tick);
}
function painted(t) {
  $("current").textContent=clock(t);
  timeline.value=t;
  if (view==="spectrum") spectrum.value=t;
  movementAt(t);
  const meter=reading(player.track,t);
  showMeter($("left"),meter.l*player.gain);
  showMeter($("right"),meter.r*player.gain);
}
function surface(t,scale=null) {
  const live=scale===null && (player.active || travelling || release);
  const meter=reading(player.track,t);
  if (view==="spectrum") {
    $("detail").textContent="2,048 FFT · 23.44 Hz / bin";
    return;
  }
  if (view!=="scope") {
    const preset=$("quality").value;
    const pixels=field.clientWidth*field.clientHeight;
    const ratio=scale??(preset==="low"?.7:preset==="high"?1.4:live?Math.sqrt(budget):1.45);
    const zoom=Math.min(ratio,Math.sqrt((scale?16e6:live?2.35e6:4e6)/Math.max(1,pixels)));
    const width=Math.round(field.clientWidth*zoom),height=Math.round(field.clientHeight*zoom);
    const full=scale!==null || !live;
    const samples=Math.round(scale?8500000:!full?clamp(width*height*1.27,220000,2450000):clamp(width*height*1.88,660000,4400000));
    const shape={...opts};
    if (player.track) shape.signal={...meter,gain:player.gain,amount:Number($("amount").value)/100};
    field.draw(phase(t),shape,{width,height,samples,cols:full?512:256,rows:full?192:96});
    $("detail").textContent=field.backend==="Contours"?"Contours":(samples/1e6).toFixed(2)+" M samples";
  } else $("detail").textContent="100 ms";
  if (view!=="field") {
    const k=scale??Math.min(devicePixelRatio,2);
    const w=Math.round(scope.clientWidth*k),h=Math.round(scope.clientHeight*k);
    if (w!==scope.width || h!==scope.height) {scope.width=w;scope.height=h;}
    drawScope(scope,player.track,t,meter.phase);
  }
}
function tick(now) {
  frame=0;
  if (locked || document.hidden) return;
  if (release) {
    const f=clamp((now-release.time)/950,0,1);
    opts.wave=[release.x,release.y,f*1.65,(1-f)**2*.95];
    if (f===1) release=null;
  }
  const t=player.now();
  try {
    surface(t);
    painted(t);
  } catch(e) {
    player.pause();release=null;refreshPlay();
    notice(e.message,0);return;
  }
  // Choose among discrete sizes. Avoid reallocating the optical stack
  // in response to a single slow frame or a tab switching in and out.
  if (player.active && previous && now-previous<250 && $("quality").value==="auto") {
    interval+=now-previous;
    if (++frameCount===36) {
      if (interval/36>34) budget=Math.max(.22,budget*.67);
      if (interval/36<20) budget=Math.min(1.34,budget*1.16);
      interval=0;frameCount=0;
    }
  }
  previous=now;
  if (player.active || release) schedule();
}
function refreshPlay() {
  const text=player.active?"Pause":"Play";
  icon("play",text.toLowerCase());
  $("play").title=text+" (Space)";
  $("play").setAttribute("aria-label",text);
}
function pause() { player.pause();refreshPlay();schedule(); }
function play() {
  if (!ready || locked) return;
  if (player.active) {pause();return;}
  player.play();refreshPlay();previous=0;schedule();
}
function seek(t) { pause();player.seek(t);painted(t);schedule(); }
function region(start,end,side=null) {
  const t=side==="start"?start:side==="end"?end:player.now();
  if (end-start<.1-1e-9) {notice("Leave at least 100 ms between the loop points.");return;}
  if (side) pause();
  else trim.setRange(start,end);
  player.start=start;player.end=end;
  player.seek(t);
  const whole=start===0 && end===player.duration;
  $("clear").disabled=whole;
  $("region").textContent=whole?"Full track":clock(start)+" – "+clock(end);
  $("region").title=whole?"Shift-drag the waveform to set a loop":clock(end-start)+" selected";
  timeline.markers=[.25,.5,.75];
  spectrum.selection=whole?null:[start/player.duration,end/player.duration];
  spectrum.invalidate();
  timeline.invalidate();
  schedule();
}
function cue(index) {
  if (index<0 || index>=4 || !ready) return;
  const playing=player.active;
  if (!$("clear").disabled) region(0,player.duration);
  const t=movement[index]/96*player.duration;
  player.seek(t);
  movementAt(t);painted(t);
  if (!playing) pause();
  schedule();
}
function soundIcon() {
  pressed("sound",player.sound);
  icon("sound",player.sound?"sound":"silent");
  $("sound").title=(player.sound?"Mute":"Enable sound")+" (M)";
}
async function sound() {
  if ($("sound").disabled) return;
  $("sound").disabled=true;
  try {await player.setSound(!player.sound);}
  catch {notice("Audio output is unavailable in this browser.");}
  finally {$("sound").disabled=false;soundIcon();}
}
function gain() {
  player.setGain(dial.value);
  $("down").disabled=dial.value<=dial.min;
  $("up").disabled=dial.value>=dial.max;
  if (peak) {
    const output=peak.peak*player.gain;
    $("peak").textContent=decibels(output)+" dBFS ↗";
    $("peak").classList.toggle("clip",output>1);
    $("peak").title=output>1?"Output can clip. Jump to "+clock(peak.time):"Jump to "+clock(peak.time);
  }
  schedule();
}
function configureTrack() {
  $("duration").textContent=clock(player.duration);
  trim.configure({max:player.duration,step:.01,page:100,gap:.1,format:clock,labels:["Loop start","Loop end"]});
  timeline.configure({max:player.duration,step:.01,page:100,value:player.now(),format:clock});
  $("ruler").replaceChildren(...Array.from({length:9},(_,i)=>{
    const span=document.createElement("span");
    span.textContent=clock(i*player.duration/8,player.duration<10);
    return span;
  }));
  region(0,player.duration);
}
async function openTrack(file=null,initial=false) {
  controller?.abort();
  controller=new AbortController();
  const {signal}=controller;
  loading=true;
  $("loading").textContent=file?"Reading audio…":"Preparing score…";
  $("loading").hidden=false;
  if (!initial) pause();
  const kind=file==="cassini"?"cassini":file?"local":"score";
  $("material").value=kind;
  try {
    if (kind==="cassini") {
      const res=await fetch(new URL("./data/rev271.wav",import.meta.url),{signal});
      if (!res.ok) throw Error("The Cassini recording could not be loaded.");
      file=await res.blob();
    }
    const channels=file?await decode(file):null;
    if (signal.aborted) return;
    const track=await prepare(controls.module,channels,signal);
    if (signal.aborted) return;
    if (!initial) pause();
    const custom=kind!=="score";
    const target=phase(player.now());
    player.setTrack(track,!initial || custom);
    material=kind;
    $("material").querySelector('[value=local]').hidden=kind!=="local";
    $("material").value=kind;
    if (initial && custom) {
      player.seek(query.has("time")?Number(query.get("time"))||0:player.duration*target/96);
    }
    peak=strongest(track);
    timeline.samples=track.waveform;
    if (!initial) dial.value=-6;
    if (!initial || custom) configureTrack();
    const credit=kind==="cassini";
    const source=$("source");
    source.textContent=credit?"Cassini RPWS · NASA / U. Iowa · CC BY 3.0":file?file.name:"Umbra · Original score";
    source.title=credit?"The Big Empty · April 26, 2017 · Sources and license":
      file?file.name:"A 96-second stereo cycle synthesized in Blood";
    source.classList.toggle("credit",credit);
    if (credit) source.href="https://space.physics.uiowa.edu/space-audio/cassini/rev271rpx/";
    else source.removeAttribute("href");
    $("original").hidden=true;
    spectrum.setData({...track,duration:player.duration,format:clock,axisFormat:t=>clock(t,player.duration<10)});
    $("limit").value=credit?"12000":custom?"24000":"3000";
    $("floor").value=credit?"-84":"-90";
    displaySpectrum();
    if (credit && (!initial || !query.has("view"))) setView("spectrum");
    gain();
    if (kind==="local") notice("Loaded locally · "+clock(player.duration)+" · 48 kHz");
  } catch(e) {
    if (!signal.aborted) {
      $("material").value=material;
      notice(e.message);
      if (!player.track) $("original").hidden=false;
    }
  } finally {
    if (!signal.aborted) {
      loading=false;
      $("loading").hidden=true;
      $("wav").disabled=!player.track;
      schedule();
    }
  }
}
function inspector(open) {
  $("inspector").hidden=!open;
  pressed("toggle",open);
  schedule();
}
function statusLight(flat) {
  dial.toggleAttribute("quiet",flat);
  pressed("quiet",flat);
}
function setView(next) {
  if (!["field","split","scope","spectrum"].includes(next)) return;
  view=next;
  shell("[data-view]","view",view);
  const freq=view==="spectrum";
  field.hidden=view==="scope" || freq;
  scope.parentElement.hidden=view==="field" || freq;
  spectrum.hidden=!freq;
  $("reset").disabled=view==="scope" || freq;
  $("light-settings").hidden=freq;
  $("spectral-tools").hidden=!freq;
  $("keys").hidden=freq || view==="scope";
  if (freq) spectrum.value=player.now();
  schedule();
}
function wake() {
  if (!document.body.classList.contains("clean")) return;
  document.body.classList.add("wake");
  clearTimeout(hideTimer);
  hideTimer=setTimeout(()=>document.body.classList.remove("wake"),1400);
}
function clean(enable) {
  document.body.classList.toggle("clean",enable);
  $("clean").setAttribute("aria-label",enable?"Show controls":"Hide controls");
  $("clean").title=enable?"Show controls (F)":"Hide controls (F)";
  pressed("clean",enable);wake();schedule();
}
function refreshSettings() {
  for (const x of all("#light-settings .settings input")) {
    const amount=100*(+x.value-+x.min)/(+x.max-+x.min);
    x.style.setProperty("--at",amount+"%");
    const output=document.querySelector('output[for="'+x.id+'"]');
    output.textContent=x.value+(x.id==="focus"?"":"%");
    if (x.id!=="amount") opts[x.id]=Number(x.value)/100;
  }
  shell("[data-color]","color",opts.color);
  schedule();
}
function reset() {
  opts.yaw=opts.pitch=0;
  $("zoom").value=100;
  refreshSettings();
}
function strike(degree,pan) {
  if (!player.sound || performance.now()-lastVoice<70) return;
  lastVoice=performance.now();
  player.voice(controls.strike(phase(player.now()),degree,pan));
}
function pointer(e) {
  const r=field.getBoundingClientRect();
  const u=clamp((e.clientX-r.left)/r.width,0,1),v=clamp((e.clientY-r.top)/r.height,0,1);
  return {x:(2*u-1)*r.width/r.height,y:1-2*v,degree:Math.min(4,Math.floor(5*(1-v))),pan:2*u-1};
}
function gestures() {
  field.addEventListener("pointerdown",e=>{
    if (!e.isPrimary || e.button!==0 || !ready) return;
    field.focus({preventScroll:true});
    field.setPointerCapture(e.pointerId);
    travelling={id:e.pointerId,yaw:opts.yaw,pitch:opts.pitch,turn:e.shiftKey,...pointer(e)};
    if (!travelling.turn) {
      const {x,y,degree,pan}=travelling;
      opts.touch=[x,y,1,.31];
      strike(degree,pan);
    }
    schedule();
  });
  field.addEventListener("pointermove",e=>{
    if (travelling?.id!==e.pointerId) return;
    const {x,y,degree,pan}=pointer(e);
    if (travelling.turn) {
      opts.yaw=travelling.yaw+1.75*(x-travelling.x);
      opts.pitch=travelling.pitch+1.75*(y-travelling.y);
    } else {
      opts.touch=[x,y,1,.3+clamp(x-travelling.x,-.36,.36)];
      travelling.x=x;travelling.y=y;
      if (travelling.degree!==degree) strike(degree,pan);
      travelling.degree=degree;
    }
    schedule();
  });
  field.addEventListener("lostpointercapture",e=>{
    if (travelling?.id!==e.pointerId) return;
    if (!travelling.turn && !StudioUI.reduced) {
      release={x:travelling.x,y:travelling.y,time:performance.now()};
    }
    travelling=null;opts.touch=[0,0,0,0];
    schedule();
  });
  field.addEventListener("wheel",e=>{
    e.preventDefault();
    $("zoom").value=clamp(Number($("zoom").value)*Math.exp(-e.deltaY*.0015),40,240);
    refreshSettings();
  },{passive:false});
  field.addEventListener("rendererchange",schedule);
  const mouse=()=>wake();
  $("stage").addEventListener("pointermove",mouse);
  $("stage").addEventListener("pointerdown",mouse);
}
function keyboard(e) {
  if (!ready || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open]") ||
      e.target.matches("input,select,a") || (e.code==="Space" && e.target.matches("button"))) return;
  const key=e.key.toLowerCase();
  const commands={
    " ":play, f:()=>$("clean").click(),escape:()=>clean(false),i:()=>$("toggle").click(),
    o:()=>$("open").click(),"?":()=>$("about").click(),m:sound,r:reset,
    "[":()=>$("mark-in").click(),"]":()=>$("mark-out").click(),
    arrowleft:()=>seek(Math.max(0,player.now()-1)),
    arrowright:()=>seek(Math.min(player.duration,player.now()+1)),
  };
  if (e.target===field) Object.assign(commands,{
    arrowleft:()=>opts.yaw-=.1,arrowright:()=>opts.yaw+=.1,
    arrowup:()=>opts.pitch+=.1,arrowdown:()=>opts.pitch-=.1,
  });
  if (/^[1-5]$/.test(key)) commands[key]=()=>strike(Number(key)-1,0);
  if (!Object.hasOwn(commands,key)) return;
  e.preventDefault();commands[key]();schedule();
}
function bind() {
  for (const b of all("[data-mode]")) b.onclick=()=>cue(+b.dataset.mode);
  for (const b of all("[data-view]")) b.onclick=()=>setView(b.dataset.view);
  for (const b of all("[data-color]")) b.onclick=()=>{opts.color=b.dataset.color;refreshSettings();};
  for (const x of all("#light-settings .settings input")) x.oninput=refreshSettings;
  $("quality").onchange=()=>{budget=.92;schedule();};
  $("about").onclick=()=>$("help").showModal();
  $("toggle").onclick=()=>inspector($("inspector").hidden);
  $("quiet").onclick=()=>statusLight(!dial.hasAttribute("quiet"));
  $("clean").onclick=()=>clean(!document.body.classList.contains("clean"));
  $("open").onclick=()=>$("file").click();
  $("file").onchange=e=>{
    const file=e.target.files[0];
    e.target.value="";
    if (file) openTrack(file);
  };
  $("original").onclick=()=>openTrack();
  $("material").onchange=()=>{
    if ($("material").value!=="local") openTrack($("material").value==="cassini"?"cassini":null);
  };
  $("floor").oninput=displaySpectrum;
  $("limit").onchange=displaySpectrum;
  for (const b of all("[data-projection]")) b.onclick=()=>{projection=b.dataset.projection;displaySpectrum();};
  spectrum.addEventListener("input",()=>seek(spectrum.value));
  spectrum.addEventListener("probe",()=>{$("reading").textContent=spectrum.readout;});
  $("default-fx").onclick=()=>{
    Object.assign(opts,defaults());
    for (const el of all(".settings input")) el.value=el.defaultValue;
    refreshSettings();setView("field");
  };
  $("reset").onclick=reset;
  $("play").onclick=play;
  $("sound").onclick=sound;
  $("down").onclick=()=>dial.increment(-10);
  $("up").onclick=()=>dial.increment(10);
  $("unity").onclick=()=>dial.reset();
  $("peak").onclick=()=>{if (peak) seek(peak.time);};
  $("clear").onclick=()=>region(0,player.duration);
  $("mark-in").onclick=()=>region(player.now(),player.end);
  $("mark-out").onclick=()=>region(player.start,player.now());
  trim.addEventListener("rangeinput",({detail})=>region(detail.start,detail.end,detail.side));
  timeline.addEventListener("input",()=>seek(timeline.value));
  dial.addEventListener("input",gain);
  $("save").onclick=()=>{
    pause();
    $("export-note").textContent=peak?.peak*player.gain>1?
      "Above full scale. Lower the gain to avoid clipping the WAV file.":"The WAV file contains the selected track without live notes.";
    if (material==="cassini") $("export-note").textContent+=" Cassini credits are embedded in both files.";
    $("export").showModal();
  };
  $("still").onclick=async()=>{
    if (locked) return;
    locked=true;$("still").disabled=true;
    try {
      const blob=await still(field,scope,spectrum,scale=>surface(player.now(),scale),material==="cassini");
      save(blob,"umbra-"+(mode+1)+".png");$("export").close();
    } catch (e) { $("export-note").textContent=e.message; }
    finally {locked=false;$("still").disabled=false;schedule();}
  };
  $("wav").onclick=()=>{
    if (!player.track) return;
    try {
      save(wave(player.track,player.start,player.end,player.gain,material==="cassini"),"umbra-loop.wav");
      $("export").close();
    } catch (e) {$("export-note").textContent=e.message;}
  };
  window.addEventListener("keydown",keyboard);
  window.addEventListener("studio-motion",()=>{
    if (StudioUI.reduced) {pause();statusLight(true);release=null;opts.wave=[0,0,0,0];}
  });
  document.addEventListener("visibilitychange",()=>{if (document.hidden) pause();else schedule();});
  document.addEventListener("dragover",e=>{
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();document.body.classList.add("dragging");
  });
  document.addEventListener("dragleave",e=>{if (!e.relatedTarget) document.body.classList.remove("dragging");});
  document.addEventListener("drop",e=>{
    e.preventDefault();document.body.classList.remove("dragging");
    if (e.dataTransfer.files[0] && !locked) openTrack(e.dataTransfer.files[0]);
  });
  new ResizeObserver(schedule).observe($("stage"));
  gestures();
}
function snapshot() {
  return {ready,loading,mode,renderer:field.backend,view,running:player.active,time:player.now(),
    duration:player.duration,sound:player.sound,gain:dial.value,peak:peak?.peak,
    start:player.start,end:player.end,score:material==="score",material,projection,quiet:dial.hasAttribute("quiet"),
    inspector:!$("inspector").hidden,color:opts.color,zoom:opts.zoom,flow:opts.flow,focus:opts.focus};
}
window.__bloodmagic={
  snapshot,
  navigate(n) {if (!Number.isInteger(n) || n<0 || n>3) return {ok:false};cue(n);return {ok:true};},
  click(id) {const b=$(id);if (!b || b.disabled || b.hidden) return {ok:false};b.click();return {ok:true};},
  assertState(name,expected) { const actual=snapshot()[name];return {ok:actual===expected,expected,actual}; },
  mcpTools:()=>({app:"umbra_studio",tools:["snapshot","click","navigate","assertState"]}),
};
async function start() {
  if (query.get("renderer")==="software") field.setAttribute("software","");
  [controls]=await Promise.all([loadControls(),field.prepare(),StudioUI.loadFonts()]);
  bind();
  const requested=query.has("gain")?Number(query.get("gain")):-6;
  const gainDb=Number.isFinite(requested)?Math.round(clamp(requested,-36,6)*10)/10:-6;
  dial.configure({min:-36,max:6,step:.1,origin:0,value:gainDb,page:10,format:v=>v.toFixed(1)+" dB"});
  dial.reading=v=>(v<0?"−":v>0?"+":"")+Math.abs(v).toFixed(1);
  dial.unit="dB";
  statusLight(StudioUI.reduced || query.get("quiet")==="1");
  inspector(query.has("panel")?query.get("panel")==="1":innerWidth>790);
  setView(query.get("view")||"field");
  configureTrack();
  const seconds=Number(query.get("time"));
  player.seek(query.has("time") && Number.isFinite(seconds)?seconds:movement[StudioUI.initialMode(4)]);
  $("wav").disabled=true;
  refreshSettings();gain();soundIcon();notice();
  ready=true;
  if (query.get("clean")==="1") clean(true);
  if (!StudioUI.reduced && query.get("still")!=="1" && field.backend!=="Contours") player.play();
  refreshPlay();painted(player.now());schedule();
  openTrack(query.get("source")==="cassini"?"cassini":null,true);
}
start().catch(e=>notice(e.message,0));
