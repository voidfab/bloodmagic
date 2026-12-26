import {loadControls} from "../components/light/controls.js";
import {irisSample} from "../web_schematic_studio/sample.js";
import {geometry} from "../web_schematic_studio/kernel.js";
import {grandFinale} from "../web_schematic_studio/orbit.js";

const clock=t=>[Math.floor(Math.abs(t)/60),Math.abs(t)%60].map(v=>String(v).padStart(2,"0")).join(":");
const fixed=v=>(v<0?"−":v>0?"+":"")+Math.abs(v).toFixed(1);
const relative=v=>v<0?"Before":v>0?"After":"Crossing";
const orbit={min:-3600,max:3600,step:1,page:60,origin:0,value:-880,
  format:v=>clock(v)+" "+relative(v).toLowerCase()};

export function mount(stage,{tok,reduced},open,initial,setLaunch) {
  stage.innerHTML=`
    <div class="instrument light-bench">
      <div class="signal-head">
        <div><div class="channel">01 — 03 &nbsp; / &nbsp; LIGHT CONTROLS</div><h2>One dial, three scales</h2></div>
        <div class="modes">
          <button data-quiet>Quiet</button>
          <button data-reset>Reset</button>
        </div>
      </div>
      <div class="light-rack">
        <section>
          <h3>Output gain</h3>
          <bm-light-dial aria-label="Output gain"></bm-light-dial>
          <div class="dial-actions"><button data-note disabled>Play note</button><output>Preparing…</output></div>
          <bm-signal-strip waveform aria-label="Note position"></bm-signal-strip>
          <button class="ghost-btn" data-live>Open Umbra</button>
        </section>
        <section>
          <h3>Iris diameter</h3>
          <bm-light-dial aria-label="Iris diameter"></bm-light-dial>
          <div class="dial-actions"><span>Area</span><output>Preparing…</output></div>
          <canvas role="img" aria-label="Twelve linked blades"></canvas>
          <a class="ghost-btn" data-iris>Open iris ↗</a>
        </section>
        <section>
          <h3>Ring crossing</h3>
          <bm-light-dial aria-label="Time from crossing"></bm-light-dial>
          <div class="dial-actions"><span>Pass 12</span><output>Preparing…</output></div>
          <bm-signal-strip aria-label="Speed along the pass"></bm-signal-strip>
          <a class="ghost-btn" data-flight>Open orbit ↗</a>
        </section>
      </div>
      <div class="measurements"><span role="status">Drag a dial or use the arrow keys</span>
        <a data-measure>Measure river flow ↗</a>
        <a href="../components/starter.html">Inspect a series ↗</a>
        <a href="../guides/?read=light-controls">Usage guide ↗</a>
        <button data-kit type="button">Download starter ↓</button></div>
    </div>`;
  const root=stage.firstElementChild;
  const find=s=>root.querySelector(s);
  const [gain,iris,timer]=root.querySelectorAll("bm-light-dial");
  const [wave,speed]=root.querySelectorAll("bm-signal-strip");
  const [db,area,rating]=root.querySelectorAll("output");
  const note=find("[data-note]"),quiet=find("[data-quiet]"),canvas=find("canvas");
  let flat=reduced || initial?.quiet===1,disposed=false,frame,irisFrame,controls;
  let audio,source,volume,noteBuffer,sound,started;
  let drawing,mission,kernel;
  let peak=0;
  const observer=new ResizeObserver(()=>updateIris());
  const status=text=>{ find("[role=status]").textContent=text; };
  function updateGain() {
    const ratio=10**(gain.value/20);
    if (volume) volume.gain.setTargetAtTime(ratio,audio.currentTime,.01);
    db.textContent=(20*Math.log10(peak*ratio)).toFixed(1)+" dBFS";
    wave.domain=[-.22/ratio,.22/ratio];
    wave.invalidate();
    setLaunch({gain:+gain.value.toFixed(1),quiet:+flat,panel:1});
  }
  function updateIris() {
    const d=iris.value;
    const f=(d/40)**2;
    area.textContent=(100*f).toFixed(2)+" %";
    canvas.setAttribute("aria-label","Iris open to "+d.toFixed(1)+" mm");
    find("[data-iris]").href="../web_schematic_studio/?mode=2&instruments=1&style=xray&az=24&el=19&part=3&time="+
      ((d-4)/4.5).toFixed(6)+"&quiet="+Number(flat);
    if (!drawing || irisFrame || disposed) return;
    irisFrame=requestAnimationFrame(()=>{
      irisFrame=0;
      drawing.paint(iris.value,24,0);
    });
  }
  function updateTime() {
    const t=timer.value;
    timer.unit=relative(t);
    timer.aperture=1-Math.abs(t)/3600;
    speed.value=t;
    if (!mission) return;
    const time=mission.crossings[11].time+t;
    const value=mission.at(time).speed.toFixed(3)+" km/s";
    rating.textContent=value;
    speed.format=v=>orbit.format(v)+", "+value;
    find("[data-flight]").href="../web_schematic_studio/?mode=3&pass=12&instruments=1&action=approach&time="+
      time.toFixed(5)+"&quiet="+Number(flat);
  }
  function sync() {
    quiet.setAttribute("aria-pressed",flat);
    find("[data-measure]").href="../web_signals_studio/?view=interval&range=ray-peak&quiet="+Number(flat);
    for (const el of [gain,iris,timer]) el.toggleAttribute("quiet",flat);
    updateGain();
    updateIris();
    updateTime();
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (source) {
      source.onended=null;
      source.stop();
      source.disconnect();
      source=null;
    }
    note.textContent="Play note";
  }
  function play() {
    stop();
    if (wave.value>=4) wave.value=0;
    source=audio.createBufferSource();
    source.buffer=noteBuffer;
    source.connect(volume);
    source.onended=()=>{stop();wave.value=0;};
    started=audio.currentTime-wave.value;
    source.start(0,wave.value);
    note.textContent="Stop";
    function tick() {
      if (!source) return;
      wave.value=audio.currentTime-started;
      frame=requestAnimationFrame(tick);
    }
    tick();
  }
  async function listen() {
    if (source) {stop();wave.value=0;return;}
    try {
      if (!audio) {
        audio=new AudioContext();
        volume=audio.createGain();
        volume.gain.value=10**(gain.value/20);
        volume.connect(audio.destination);
        noteBuffer=audio.createBuffer(2,48000*4,48000);
        for (let c=0;c<2;c++) {
          const pcm=noteBuffer.getChannelData(c);
          for (let i=0;i<pcm.length;i++) pcm[i]=sound[2*i+c];
        }
      }
      await audio.resume();
      if (!disposed) play();
    } catch {
      status("Audio playback is unavailable.");
    }
  }
  const kit=find("[data-kit]");
  kit.onclick=async()=>{
    kit.disabled=true;
    try {
      const {downloadStarter}=await import("../components/starter.js");
      await downloadStarter();
      status("Starter saved. See README.txt to run it locally.");
    } catch {status("Could not prepare the starter. Try again or use the guide.");}
    finally {kit.disabled=false;}
  };
  async function bind() {
    controls=await loadControls();
    if (disposed) return;
    sound=controls.strike(1.8,2,0).slice();
    for (const v of sound) peak=Math.max(peak,Math.abs(v));
    gain.configure({min:-36,max:6,step:.1,origin:0,value:initial?.gain??-6,page:10,format:v=>fixed(v)+" dB"});
    gain.reading=fixed;
    gain.unit="dB";
    gain.oninput=updateGain;
    wave.configure({min:0,max:4,step:.01,format:v=>v.toFixed(2)+" seconds"});
    wave.samples=sound;
    wave.oninput=()=>{if (source) play();};
    note.disabled=false;
    note.onclick=listen;
    iris.configure({min:4,max:40,step:.1,origin:4,value:18,page:10,format:v=>v.toFixed(1)+" mm"});
    iris.reading=v=>v.toFixed(1);
    iris.unit="mm";
    iris.oninput=updateIris;
    timer.configure(orbit);
    timer.reading=clock;
    timer.oninput=updateTime;
    speed.configure(orbit);
    speed.oninput=()=>{timer.value=speed.value;updateTime();};
    quiet.onclick=()=>{flat=!flat;sync();};
    find("[data-live]").onclick=open;
    find("[data-reset]").onclick=()=>{
      stop();wave.value=0;
      gain.value=-6;iris.value=18;timer.value=orbit.value;
      sync();
    };
    sync();
    irisSample(canvas,tok).then(result=>{
      if (disposed) return result.dispose();
      drawing=result;
      observer.observe(canvas);
      updateIris();
    }).catch(()=>status("The iris drawing is unavailable."));
    geometry().then(async g=>{
      if (disposed) return g.dispose();
      let data;
      try { data=await grandFinale(g); } catch (e) { g.dispose(); throw e; }
      if (disposed) return g.dispose();
      kernel=g;
      mission=data;
      const point=mission.crossings[11];
      speed.samples=Float32Array.from({length:601},(_,j)=>data.at(point.time-3600+j*12).speed);
      updateTime();
    }).catch(()=>{rating.textContent="Unavailable";});
  }
  bind().catch(()=>status("The instrument module could not load."));
  return ()=>{
    disposed=true;
    stop();
    audio?.close();
    observer.disconnect();
    cancelAnimationFrame(irisFrame);
    drawing?.dispose();
    kernel?.dispose();
  };
}
