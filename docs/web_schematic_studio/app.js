import {instruments} from "./instruments.js";
import {geometry} from "./kernel.js";
import {bundledModel, pose} from "./mesh.js";
import {iris} from "./iris.js";
import {defaultState, sheet, SUBJECTS} from "./sheet.js";
import {software} from "./software.js";
import {renderer} from "./renderer.js";
import {AXES,clamp,inside} from "./camera.js";
import {interact,wrap,zoom} from "./input.js";
import {INKS} from "./inks.js";
import {measure,pad} from "./draft.js";
import {IDS,applyLink,viewLink,seek,valueAt,timeLabel,motions} from "./session.js";

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const query = new URLSearchParams(location.search);
const canvas = $("drawing"), ctx = canvas.getContext("2d",{alpha:false});
const stage = $("stage"), models = new Map();
let consolePanel, kernel, gpu, state, board, motion, local, mission;
let ticket = 0, pending = 0, playing = false, busy = true;
let previous = 0, direction = 1, turn, settle, width, height;
const ready = () => !!state && !busy;
const currentMode = () => IDS.indexOf(state?.subject.id);

function message(note = "", dismiss = true) {
  $("note").textContent = note;
  $("message").hidden = !note;
  $("dismiss").hidden = !dismiss;
}
function fail(error) {
  pause();
  console.error(error);
  message(error.message,!!state);
}
function graphics() {
  if (query.get("renderer")==="software") return software(kernel);
  try {
    return renderer(kernel,() => {
      pause(); gpu = software(kernel); redraw();
    },() => {
      gpu = graphics(); redraw();
    });
  } catch {
    return software(kernel);
  }
}
function setRange(id, n) {
  const range = $(id);
  const value = String(n);
  if (range.value !== value) range.value = value;
  range.style.setProperty("--at",100*Number(range.value)/Number(range.max)+"%");
}
function pressed(selector, name, value) {
  for (const b of all(selector)) b.setAttribute("aria-pressed",String(b.dataset[name] === value));
}
function options(select, pairs) {
  select.replaceChildren(...pairs.map(([value,label]) => new Option(label,value)));
}
function projections() {
  const host = $("projections");
  if (host.childElementCount !== board.views.length) {
    host.replaceChildren(...board.views.map((r,i) => {
      const b = document.createElement("button");
      const name = state.mission ? state.mission.projections[i] : AXES[i].title;
      b.title = "Show "+name.toLowerCase()+" view";
      b.setAttribute("aria-label",b.title);
      b.addEventListener("click",() => orient((state.mission?.angles || AXES)[i]));
      return b;
    }));
  }
  board.views.forEach(({x,y,w,h},i) => {
    const button = host.children[i];
    Object.assign(button.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});
  });
}
function sync() {
  const s = state;
  const mode = currentMode();
  consolePanel.select(mode);
  for (const b of all("[data-mode]")) b.setAttribute("aria-current",String(+b.dataset.mode===mode));
  $("local").setAttribute("aria-current",String(mode===4));
  document.body.dataset.orbit = String(!!s.mission);
  pressed("[data-style]","style",s.style);
  pressed("[data-palette]","palette",s.palette);
  $("labels").setAttribute("aria-pressed",s.labels);
  $("views").setAttribute("aria-pressed",!s.solo);
  $("motion").value = motion;
  $("copy").hidden = mode===4;
  document.body.dataset.measure = String(s.measuring);
  $("measure").hidden = !!s.mission;
  canvas.setAttribute("aria-label",(s.mission ? "Cassini orbit. Select a pass or scrub the flight chart."
    : s.measuring ? "Ruler. Use arrows and Enter to place a point." : "Engineering drawing. Select a part with the part menu.")+
    " Drag to turn, Shift-drag to pan, scroll to zoom.");
  $("measure").setAttribute("aria-pressed",s.measuring);
  $("pins").hidden = !s.measuring;
  if (s.isolated) s.pins = s.pins.filter(p => p.part === s.selected);
  $("resume").hidden = !local;
  $("plane").hidden = !!s.mission || s.axis < 0;
  $("projections").replaceChildren();
  if (!s.mesh) {
    pressed("[data-focus]","focus",s.view.focus);
    return;
  }
  $("parts").value = String(s.selected);
  $("isolate").disabled = s.selected < 0 || s.mesh.parts.length < 2;
  $("isolate").setAttribute("aria-pressed",s.isolated);
  $("isolate").querySelector("span").textContent = s.isolated ? "Show all" : "Isolate";
  $("isolate").title = s.isolated ? "Show all parts (I)" : "Isolate selection (I)";
  $("separate").disabled = s.isolated || s.mesh.parts.length < 2;
  $("section").setAttribute("aria-pressed",s.axis >= 0);
  pressed("[data-axis]","axis",String(s.axis));
}
function controls() {
  const s = state;
  consolePanel.update(s,board);
  setRange("time",valueAt(s,motion));
  $("clock").textContent = timeLabel(s,motion,width <= 730);
  $("time").setAttribute("aria-valuetext",$("clock").textContent);
  $("fit").firstElementChild.textContent = Math.round(100*s.view.zoom)+"%";
  if (s.mission) {
    $("pass").value = String(board.active);
    $("previous").disabled = !board.active;
    $("next").disabled = board.active === 21;
  } else {
    if (s.measuring) {
      const {delta,label} = board.reading;
      const hint = "Pick point "+(s.pins.length===1?"B":"A");
      const value = label ? (s.separate>0 && !s.isolated ? "Separated · " : "")+label : hint;
      if ($("length").textContent !== value) $("length").textContent = value;
      $("restart").disabled = !s.pins.length;
      $("delta").textContent = delta ? delta.map((n,i) => "Δ"+"XYZ"[i]+" "+measure(n,s.subject.unit)).join("    ") :
        "Click on a surface or use arrows and Enter";
    }
    setRange("separate",s.separate*100);
    $("gap").textContent = Math.round(s.separate*100)+"%";
    if (board.cut) {
      setRange("cut",s.position*1000);
      $("distance").textContent = measure(board.cut.cut,s.subject.unit);
      $("cut").setAttribute("aria-valuetext",$("distance").textContent);
    }
  }
}
function draw(target, w, h, s, moving, ratio, drawing = false) {
  return s.mission ? s.mission.draw(target,w,h,s,kernel,{moving,drawing,ratio,scrub})
    : sheet(target,w,h,s,gpu,kernel,{moving,drawing,ratio});
}
function render(moving) {
  width = stage.clientWidth; height = stage.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1,2,Math.sqrt(12e6/(width*height)));
  const w = Math.round(width*dpr), h = Math.round(height*dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(w/width,0,0,h/height,0,0);
  if (state.mesh) pose(state.mesh,state.time,state.separate);
  board = draw(ctx,width,height,state,moving,moving ? 1.35 : Math.max(2,dpr*1.4));
  projections();
  controls();
  if (!moving) {
    const {subject:s,selected,mesh} = state;
    $("readout").textContent = state.mission ? state.mission.readout(state.time) :
      s.name+" · "+(selected === -1 ? mesh.parts.length+" parts" : mesh.parts[selected].title)+
      " · "+state.style+" · "+(board.cut ? "section "+$("distance").textContent : "whole model");
  }
}

let interacting = false;
function redraw(moving = false) {
  interacting = moving;
  if (!pending) pending = requestAnimationFrame(tick);
}
function tick(now) {
  pending = 0;
  if (!ready()) return;
  const delta = previous ? clamp((now-previous)/1000,0,.12) : 0;
  previous = now;
  if (turn) {
    const u = clamp((now-turn.start)/320,0,1), t = u*u*(3-2*u);
    state.view.az = wrap(turn.from.az + wrap(turn.to.az-turn.from.az)*t);
    state.view.el = turn.from.el + (turn.to.el-turn.from.el)*t;
    if (u === 1) turn = null;
  }
  if (playing) {
    const duration = {turn:26, separate:5, slice:8, flight:110, approach:18}[motion] || state.mesh.duration;
    let f = valueAt(state,motion) + direction*delta/duration;
    if (motion==="turn") f %= 1;
    else if (f > 1 || f < 0) {
      if (motion==="flight" || motion==="approach" || motion==="deploy") { f = 1; pause(); }
      else { direction *= -1; f = clamp(f,0,1); }
    }
    seek(state,motion,f);
  }
  try {
    render(playing || !!turn || interacting);
    if (playing || turn) redraw();
  } catch (error) { fail(error); }
}
function pause() {
  turn = null; playing = false;
  $("play").querySelector("use").setAttribute("href","#i-play");
  $("play").setAttribute("aria-label","Play"); $("play").title = "Play (Space)";
}
function play() {
  if (playing) { pause(); redraw(); return; }
  if (motion === "slice" && state.axis < 0) state.axis = 0;
  if (motion === "separate") state.isolated = false;
  turn = null; previous = 0; direction = 1;
  if (valueAt(state,motion) >= .9999) seek(state,motion,0);
  playing = true;
  $("play").querySelector("use").setAttribute("href","#i-pause");
  $("play").setAttribute("aria-label","Pause"); $("play").title = "Pause (Space)";
  sync(); redraw();
}
function scrub(f) {
  pause();
  motion = "flight"; $("motion").value = motion;
  seek(state,motion,f); state.pass = state.mission.nearest(state.time);
  redraw(true);
}
function fit(clear = false) {
  pause();
  Object.assign(state.view,{zoom:1,dx:0,dy:0});
  if (clear) Object.assign(state.view,{az:state.subject.az,el:state.subject.el});
  redraw();
}
function orient(to) {
  if (!ready()) return;
  fit();
  if (to.focus) { state.view.focus = to.focus; sync(); }
  if (StudioUI.reduced) Object.assign(state.view,{az:to.az,el:to.el});
  else turn = {from:{...state.view},to,start:performance.now()};
  redraw();
}
function select(id) {
  pause();
  if (state.isolated && id < 0) fit();
  state.selected = id;
  if (id < 0) state.isolated = false;
  sync(); redraw();
}
function toggleRuler(active) {
  pause();
  state.measuring = active;
  state.pins = [];
  state.cursor = null;
  canvas.focus({preventScroll:true});
  sync(); redraw();
}
function pin(x,y) {
  const {main,hero,cut} = board;
  if (!inside(main,x,y)) return;
  const anchor = kernel.pick(state.mesh,hero.ray(x,y),hero.isolate,cut?.plane);
  if (!anchor) {
    $("length").textContent = "Choose a visible surface";
    return;
  }
  if (state.pins.length===2) state.pins = [];
  state.pins.push(anchor);
  state.cursor = null;
  redraw();
}
function pick({x,y}) {
  if (state.measuring) { pin(x,y); return; }
  if (state.mission) { board.pick(x,y); redraw(); return; }
  const id = board.pick(x,y);
  select(id === state.selected ? -1 : id);
}
function isolate() {
  if (state.selected < 0 || state.mesh.parts.length < 2) return;
  state.isolated = !state.isolated;
  if (state.isolated && motion === "separate") motion = "turn";
  fit(); sync(); redraw();
}
function section() {
  pause();
  state.axis = state.axis < 0 ? 0 : -1;
  if (state.axis < 0 && motion === "slice") motion = motions(state)[0][0];
  sync(); redraw();
}

function crossing(index) {
  pause();
  state.pass = clamp(index,0,state.mission.crossings.length-1);
  state.time = state.mission.crossings[state.pass].time;
  motion = "approach";
  sync(); redraw();
}
function entered(s, initial) {
  const initialMotion = motions(s);
  if (initial) {
    const preset = query.get("focus");
    if (s.mission && Object.hasOwn(s.mission.presets,preset)) Object.assign(s.view,s.mission.presets[preset]);
    applyLink(s,query);
  }
  const action = initial && query.get("action");
  motion = initialMotion.find(([key]) => key === action)?.[0] ?? initialMotion[0][0];
  if (s.mission) {
    options($("pass"),s.mission.crossings.map((p,i) => [i,"Pass "+pad(i+1)+"  ·  "+s.mission.label(p.time,true).slice(0,6)]));
    if (motion==="approach" && Math.abs(s.mission.crossings[s.pass].time-s.time)>3600) motion = "flight";
  }
  options($("motion"),initialMotion);
  if (s.mesh) {
    options($("parts"),[[-1,"All parts ("+s.mesh.parts.length+")"],...s.mesh.parts.map((p,i) => [i,pad(i+1)+"   "+p.title])]);
  }
  state = s;
  sync();
  stage.setAttribute("aria-busy","false");
  busy = false;
  message();
  render(false);
}

async function open(mode, initial = false) {
  if (!IDS[mode]) return;
  if (mode === 4 && !local) { show("files"); return; }
  const id = IDS[mode], token = ++ticket;
  pause(); busy = true;
  stage.setAttribute("aria-busy","true");
  message("Preparing the drawing…",false);
  try {
    let next;
    if (mode === 3) {
      mission ??= await (await import("./orbit.js")).grandFinale(kernel);
      next = {...defaultState(mission.subject,null),mission,pass:11};
      next.view.focus = "planet";
    } else {
      gpu ??= graphics();
      if (mode < 3 && !models.has(id)) {
        const model = mode === 2 ? iris() : await bundledModel(id);
        models.set(id,model);
      }
      next = mode === 4 ? defaultState(local.subject,local.mesh) : defaultState(SUBJECTS[id],models.get(id));
      if (mode === 1) { next.palette = "cobalt"; next.style = "xray"; }
      if (mode === 2) { next.selected = 2; next.time = 3.8; }
    }
    if (token !== ticket) return;
    entered(next,initial);
  } catch (error) {
    if (token !== ticket) return;
    if (!state && mode !== 0) {
      await open(0);
      message("Could not load that drawing. Showing Perseverance.");
    } else {
      busy = false;
      stage.setAttribute("aria-busy","false");
      fail(error);
      if (state) redraw();
    }
  }
}

function show(id) {
  pause(); redraw();
  if (id==="about") {
    const s = state.subject;
    $("origin").textContent = s.name.toUpperCase();
    $("source").textContent = {
      perseverance:"NASA / Jet Propulsion Laboratory. Model animation times follow the source file. They are illustrative, independent of actual mission timing.",
      cassini:"NASA / Brian E. Kumanchik. This assembly includes Huygens. The Orbit drawing shows Cassini alone during its final months.",
      iris:"An original optical design study with twelve moving blades. The aperture reads across the opening’s opposite flats.",
      orbit:"NASA / JPL Horizons. Saturn-centered geometric states every ten minutes, interpolated between samples. All times are TDB.",
      local:"Local geometry. Dimensions use the units and up axis chosen when opening the file.",
    }[s.id];
    $("accuracy").hidden = !!state.mission;
  }
  if (id==="files") $("file-error").hidden = true;
  if (id==="save") {
    filmMode(false);
    const enabled = !!window.VideoEncoder && !!window.VideoFrame;
    $("clip").disabled = !enabled;
    $("clip-type").textContent = enabled ? "MP4 · 30 fps" : "Needs WebCodecs";
    $("outline").hidden = !!state.mission;
    $("table").hidden = !state.mission;
    $("outline").disabled = !board.cut;
    $("outline-type").textContent = board.cut ? "SVG" : "Turn on Section";
  }
  $(id).showModal();
}

async function openFile() {
  const file = $("file").files[0];
  if (!file) return;
  $("file").disabled = true;
  $("file-error").hidden = true;
  try {
    const {readModel} = await import("./import.js");
    const model = await readModel(file,$("unit").value,$("up").value);
    if (!$("files").open) return;
    local = model;
    $("files").close();
    await open(4);
  } catch (error) {
    $("file-error").textContent = error.message;
    $("file-error").hidden = false;
  } finally {
    $("file").value = ""; $("file").disabled = false;
  }
}
async function save(kind) {
  $("save-note").textContent = "Rendering…";
  const choices = all("#save section button:enabled");
  for (const button of choices) button.disabled = true;
  try {
    const {download,downloadData} = await import("./export.js");
    if (kind==="table" || kind==="outline") await downloadData(state,kernel,board.cut);
    else await download(state,kind==="poster",width,height,draw,gpu);
    $("save").close();
  } catch (error) {
    $("save-note").textContent = error.message;
  } finally {
    for (const button of choices) button.disabled = false;
    redraw();
  }
}
let recording;
function filmMode(active) {
  $("film").hidden = !active;
  $("save-list").hidden = active;
  $("save-title").textContent = active ? "MOTION CLIP" : "EXPORT DRAWING";
  $("save-note").textContent = "";
}
function filmHint() {
  $("film-hint").textContent = ({
    study:state.mission ? "Follow the selected ring crossing as the camera turns around Saturn." :
      "Loop a full turn with a gentle change in elevation. Assembled parts separate and return.",
    deploy:"Play the rover’s complete model animation once.",
    turn:"Turn 360° from the current camera angle in a seamless loop.",
    aperture:"Open the iris and close it again.",
    separate:"Separate the assembly and bring the parts back together.",
    slice:"Sweep the section plane across the model and back.",
    approach:"Follow two hours around the nearest crossing.",
    flight:"Trace all the passes from April to September 2017.",
  })[$("clip-motion").value];
}
async function configureFilm() {
  try {
    const {clipMotions} = await import("./film.js");
    if (!$("save").open) return;
    options($("clip-motion"),clipMotions(state));
    filmMode(true);
    filmHint();
    $("clip-motion").focus();
  } catch (error) { $("save-note").textContent = error.message; }
}
function recordingMode(active) {
  $("film-settings").hidden = $("render-film").hidden = active;
  $("film-progress").hidden = !active;
  $("cancel-film").textContent = active ? "Cancel export" : "Back";
}
async function recordClip() {
  if (recording) return;
  const settings = {
    action:$("clip-motion").value, format:$("clip-layout").value, duration:+$("clip-seconds").value,
  };
  recording = new AbortController();
  const {signal} = recording;
  const preview = $("film-preview"), g = preview.getContext("2d");
  $("save-note").textContent = "";
  $("film-count").textContent = "Preparing video…";
  $("film-bar").value = 0;
  preview.width = 1;
  function progress(canvas,n,total) {
    if (preview.width===1) {
      preview.width = Math.round(canvas.width/3);
      preview.height = Math.round(canvas.height/3);
    }
    g.drawImage(canvas,0,0,preview.width,preview.height);
    $("film-bar").value = n/total;
    $("film-count").textContent = "FRAME  "+n+" / "+total+"   ·   "+Math.floor(100*n/total)+"%";
  }
  busy = true;
  recordingMode(true);
  $("cancel-film").focus();
  try {
    const [{film},{saveBlob}] = await Promise.all([import("./film.js"),import("./export.js")]);
    const blob = await film(state,settings,draw,progress,signal);
    if (!signal.aborted) {
      saveBlob(blob,state.subject.id+"-"+settings.action+".mp4");
      $("save").close();
    }
  } catch (error) {
    if (!signal.aborted) $("save-note").textContent = error.message;
  } finally {
    recording = null;
    busy = false;
    recordingMode(false);
    redraw();
  }
}

async function copy() {
  const url = consolePanel.link(viewLink(location.href,state,motion));
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    $("save-note").textContent = "View link copied.";
  } catch {
    const input = document.createElement("input");
    input.value = url; input.readOnly = true;
    $("save-note").replaceChildren(input); input.select();
  }
}

function bind() {
  consolePanel = instruments({
    query,ready,pass:crossing,redraw,notify:message,
    change(action,f,moving) {
      pause();
      if (state.mission) state.pass = board.active;
      motion = action; $("motion").value = action;
      seek(state,action,f); redraw(moving);
    },
  });
  const run = fn => e => { if (ready()) fn(e); };
  for (const b of all("[data-mode]")) b.onclick = () => open(+b.dataset.mode);
  for (const b of all("[data-palette]")) {
    const colors = INKS[b.dataset.palette];
    b.style.setProperty("--paper",colors.paper);
    b.style.setProperty("--pen",colors.pen);
    b.onclick = run(() => { state.palette = b.dataset.palette; sync(); redraw(); });
  }
  for (const b of all("[data-style]")) b.onclick = run(() => {
    state.style = b.dataset.style; sync(); redraw();
  });
  for (const b of all("[data-axis]")) b.onclick = run(() => {
    pause(); state.axis = Number(b.dataset.axis); sync(); redraw();
  });
  for (const btn of all("[data-focus]")) btn.onclick = run(() => orient(mission.presets[btn.dataset.focus]));
  $("pass").onchange = run(() => crossing(+$("pass").value));
  $("previous").onclick = run(() => crossing(board.active-1));
  $("next").onclick = run(() => crossing(board.active+1));
  $("crossing").onclick = run(() => crossing(board.active));
  $("measure").onclick = run(() => toggleRuler(!state.measuring));
  $("end-measure").onclick = run(() => toggleRuler(false));
  $("restart").onclick = run(() => toggleRuler(true));
  $("isolate").onclick = run(isolate);
  $("parts").onchange = run(() => select(+$("parts").value));
  $("section").onclick = $("whole").onclick = run(section);
  $("labels").onclick = run(() => { state.labels = !state.labels; sync(); redraw(); });
  $("views").onclick = run(() => { state.solo = !state.solo; sync(); redraw(); });
  $("play").onclick = run(play);
  $("reset").onclick = run(() => open(currentMode()));
  $("fit").onclick = run(() => fit());
  $("minus").onclick = run(() => { pause(); zoom(state.view,board.main,.8); redraw(); });
  $("plus").onclick = run(() => { pause(); zoom(state.view,board.main,1.25); redraw(); });
  $("motion").onchange = run(() => {
    pause(); motion = $("motion").value;
    if (motion==="approach") return crossing(board.active);
    if (motion==="slice" && state.axis < 0) state.axis = 0;
    if (motion==="separate") state.isolated = false;
    sync(); redraw();
  });
  for (const id of ["time","separate","cut"]) {
    $(id).oninput = run(() => {
      pause();
      const f = Number($(id).value)/Number($(id).max);
      if (id==="time") seek(state,motion,f);
      if (id==="separate") state.separate = f;
      if (id==="cut") state.position = f;
      redraw(true);
    });
    $(id).onchange = run(() => { sync(); redraw(); });
  }
  $("dismiss").onclick = () => message();
  $("info").onclick = run(() => show("about"));
  $("local").onclick = run(() => show("files"));
  $("file").onchange = openFile;
  $("resume").onclick = () => { $("files").close(); open(4); };
  $("export").onclick = run(() => show("save"));
  for (const id of ["capture","poster","outline","table"]) $(id).onclick = () => save(id);
  $("copy").onclick = copy;
  $("clip").onclick = configureFilm;
  $("clip-motion").onchange = filmHint;
  $("render-film").onclick = recordClip;
  $("cancel-film").onclick = () => {
    if (recording) recording.abort();
    else { filmMode(false); $("clip").focus(); }
  };
  $("save").addEventListener("close",() => recording?.abort());

  interact(canvas,{
    ready,view:() => state.view, board:() => board, pause, update:redraw, pick,
    wheel() { redraw(true); clearTimeout(settle); settle = setTimeout(() => redraw(),145); },
  });
  window.addEventListener("keydown",run(e => {
    if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector("dialog[open]") ||
        e.target.matches("input,select,textarea,a") || (e.code==="Space" && e.target.matches("button"))) return;
    const key = e.key.toLowerCase();
    const v = state.view;
    const step = e.shiftKey ? 15 : 5;
    const commands = {
      " ":play,d:() => $("instruments").hidden || $("instruments").click(),f:() => fit(),r:() => open(currentMode()),
      h:() => $("labels").click(),v:() => $("views").click(),
      o:() => show("files"),p:() => show("save"),"?":() => show("about"),
      "+":() => $("plus").click(),"=":() => $("plus").click(),"-":() => $("minus").click(),
      arrowleft:() => { pause(); v.az = wrap(v.az-step); },
      arrowright:() => { pause(); v.az = wrap(v.az+step); },
      arrowup:() => { pause(); v.el = clamp(v.el+step,-90,90); },
      arrowdown:() => { pause(); v.el = clamp(v.el-step,-90,90); },
    };
    if (state.mesh) Object.assign(commands,{
      i:isolate,c:section,m:() => toggleRuler(!state.measuring),
      escape:() => state.measuring ? toggleRuler(false) : select(-1),
    });
    if (state.measuring && e.target===canvas && (key.startsWith("arrow") || key==="enter")) {
      e.preventDefault(); pause();
      const r = board.main;
      const cur = state.cursor ??= [.5,.5];
      const px = e.shiftKey ? 25 : 4;
      if (key==="enter") { pin(r.x+r.w*cur[0],r.y+r.h*cur[1]); return; }
      const dx = key==="arrowleft" ? -px : key==="arrowright" ? px : 0;
      const dy = key==="arrowdown" ? px : key==="arrowup" ? -px : 0;
      cur[0] = clamp(cur[0]+dx/r.w,0,1);
      cur[1] = clamp(cur[1]+dy/r.h,0,1);
      redraw(); return;
    }
    if (/^[1-4]$/.test(key)) commands[key] = () => open(+key-1);
    if (!Object.hasOwn(commands,key)) return;
    e.preventDefault(); commands[key](); redraw();
  }));
  new ResizeObserver(() => redraw()).observe(stage);
  window.addEventListener("studio-motion",() => { if (StudioUI.reduced) { pause(); redraw(); } });
  document.addEventListener("visibilitychange",() => { if (document.hidden) pause(); else redraw(); });
}

function snapshot() {
  if (!state) return {ready:false};
  const s = state;
  return {
    ready:ready() && !!board, mode:currentMode(), scene:s.subject.id, camera:{...s.view},
    instruments:!$("console").hidden, style:s.style, palette:s.palette, time:s.time, motion, running:playing, moving:!!turn,
    pass:s.mission ? board?.active+1 : undefined,
    labels:s.labels, views:board?.views.length, parts:s.mesh?.parts.length, selected:s.selected,
    isolated:s.isolated, separation:s.separate, axis:s.axis, position:s.position,
    pins:s.pins.length, distance:board?.reading?.distance, measuring:s.measuring,
    triangles:s.mesh?.indices.length/3, cut:board?.cut?.cut, renderer:s.mesh ? gpu.name : "canvas",
  };
}
window.__bloodmagic = {
  snapshot,
  click(id) {
    const b = $(id) || document.querySelector(id);
    if (!b || b.disabled || b.hidden) return {ok:false};
    b.click(); return {ok:true};
  },
  navigate(n) {
    const b = all("[data-mode]").find(el => el.dataset.mode === String(n));
    b?.click(); return {ok:!!b};
  },
  assertState(name,expected) {
    const actual = snapshot()[name];
    return {ok:actual===expected,expected,actual};
  },
  mcpTools:() => ({app:"schematic_studio",tools:["snapshot","click","navigate","assertState"]}),
};

async function start() {
  [kernel] = await Promise.all([geometry(),StudioUI.loadFonts()]);
  bind();
  await open(StudioUI.initialMode(4),true);
}
start().catch(fail);
