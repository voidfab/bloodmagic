import {calendarAt,dateAt} from "./flight.js";
import {irisDiameter} from "./iris.js";
import {pad} from "./draft.js";

const $=id=>document.getElementById(id);
const set=(id,v)=>{ if ($(id).textContent!==v) $(id).textContent=v; };
const km=x=>Math.round(x).toLocaleString("en-US")+" km";
const clock=t=>pad(Math.floor(Math.abs(Math.round(t))/60))+":"+pad(Math.abs(Math.round(t))%60);
const relative=t=>Math.abs(t)<.5?"Crossing":t<0?"Before":"After";
const offset=t=>clock(t)+" "+relative(t).toLowerCase();
const offScale=()=>"—";
const diameter=d=>"Diameter "+d.toFixed(1)+" mm";
const orbit={min:-3600,max:3600,step:1,origin:0,page:60,format:offset};
const iris={min:4,max:40,step:.1,origin:4,page:1,format:diameter};
const stop=n=>40*2**(-n/2);

export function instruments({query,change,pass,redraw,ready,notify}) {
  const panel=$("console"),button=$("instruments"),quiet=$("quiet");
  const dial=$("dial"),trace=$("trace"),rail=$("pass-rail");
  const buttons=[];
  let show=query.has("instruments")?query.get("instruments")==="1":matchMedia("(min-width:1200px) and (min-height:710px)").matches;
  let loaded,enabled=false,subject,last,installed=false;
  let flat=query.has("quiet")?query.get("quiet")==="1":StudioUI.reduced;
  const syncFlat=()=>{
    quiet.setAttribute("aria-pressed",flat);
    dial.toggleAttribute("quiet",flat);
  };
  quiet.onclick=()=>{flat=!flat;syncFlat();};
  window.addEventListener("studio-motion",()=>{if (StudioUI.reduced) {flat=true;syncFlat();}});
  function updatePanel() {
    button.hidden=!enabled;
    button.setAttribute("aria-pressed",enabled && show);
    panel.hidden=!enabled || !show || !installed;
    if (show && enabled && !loaded) {
      loaded=import("../components/light/controls.js")
        .then(m=>m.loadControls()).then(()=>{
          installed=true;syncFlat();updatePanel();redraw();
        }).catch(()=>{
          show=false;loaded=null;updatePanel();
          notify("Instruments could not load. The timeline is still available.");
        });
    }
  }
  button.onclick=()=>{if (ready()){show=!show;updatePanel();redraw();}};
  function setValue(v,moving) {
    if (!ready() || panel.hidden) return;
    change(subject==="orbit"?"approach":"aperture",subject==="orbit"?.5+v/7200:(v-4)/36,moving);
  }
  for (const control of [trace,dial]) {
    control.addEventListener("input",()=>setValue(control.value,true));
    control.addEventListener("change",()=>redraw());
  }
  rail.addEventListener("input",()=>{if (ready() && !panel.hidden && subject==="orbit") pass(rail.value);});
  $("step-down").onclick=()=>dial.increment(-1);
  $("step-up").onclick=()=>dial.increment(1);
  $("reference").onclick=()=>setValue(subject==="orbit"?0:40,false);
  for (let i=6;i>=0;i--) {
    const b=document.createElement("button");
    b.textContent=i?"−"+i:"0";
    b.title="Ø "+stop(i).toFixed(2)+" mm";
    b.setAttribute("aria-label",i?i+" stops below full aperture":"Full aperture");
    b.onclick=()=>setValue(stop(i),false);
    panel.querySelector(".stops").append(b);
    buttons.push(b);
  }
  function setup(s) {
    const isOrbit=!!s.mission;
    subject=s.subject.id;last=null;
    const scale=isOrbit?orbit:iris;
    dial.title=isOrbit?"Time from the crossing. The opening is widest at zero.":"Set the clear diameter of the iris.";
    trace.title=isOrbit?"Scrub two hours of speed readings around the pass.":"Scrub to set the iris diameter by open area.";
    dial.configure({...scale,label:isOrbit?"Time from ring crossing":"Iris diameter"});
    dial.reading=isOrbit?clock:d=>d.toFixed(1);
    trace.configure({...scale,label:isOrbit?"Speed over two hours, scrub time":"Open area by diameter, set diameter"});
    set("console-name",isOrbit?"Ring crossing":"Aperture");
    set("metric-a",isOrbit?"Speed":"Open area");
    set("metric-b",isOrbit?"Radius":"Blade angle");
    set("reference",isOrbit?"Center":"Full aperture");
    $("step-down").title=isOrbit?"Back one second":"Narrow by 0.1 mm";
    $("step-up").title=isOrbit?"Forward one second":"Widen by 0.1 mm";
    set("trace-low",isOrbit?"−60 min":"4 mm");
    set("trace-mid",isOrbit?"Speed":"Open area");
    set("trace-high",isOrbit?"+60 min":"40 mm");
    if (isOrbit) {
      const events=s.mission.crossings, r=events.map(e=>e.radius);
      const lo=Math.min(...r),hi=Math.max(...r);
      rail.configure({min:0,max:events.length-1,step:1,page:1,
        format:i=>"Pass "+(i+1)+", "+dateAt(events[i].time)+", "+km(r[i])});
      rail.weights=r.map(n=>(n-lo)/(hi-lo||1));
      rail.title="Select a pass. Bars span "+km(lo)+" to "+km(hi)+" from Saturn’s center.";
    } else {
      trace.samples=Float32Array.from({length:361},(_,i)=>((4+i/10)/40)**2);
      set("channel-id","12 blades");
      set("channel-context","Ø 4 – 40 mm");
    }
  }
  function update(s,board) {
    if (panel.hidden) return;
    if (s.subject.id!==subject) setup(s);
    let value,unit,outside=false;
    if (s.mission) {
      const i=board.active,event=s.mission.crossings[i];
      if (last!==i) {
        last=i;rail.value=i;
        trace.samples=Float32Array.from({length:601},(_,j)=>s.mission.at(event.time-3600+j*12).speed);
        set("channel-id","Pass "+pad(i+1));
        set("pass-radius",km(event.radius));
      }
      const fix=s.mission.at(s.time);
      const calendar=calendarAt(s.time).toISOString().slice(11,19);
      set("channel-context",dateAt(s.time,true).slice(0,6)+"  "+calendar+" TDB");
      set("reading-a",fix.speed.toFixed(3)+" km/s");
      set("reading-b",km(fix.radius));
      value=s.time-event.time;
      outside=Math.abs(value)>3600.0001;
      unit=relative(value);
      dial.aperture=Math.max(0,1-Math.abs(value)/3600);
    } else {
      value=irisDiameter(s.time);unit="mm";
      dial.aperture=(value-4)/36;
      const area=(value/40)**2,ev=Math.log2(area);
      set("reading-a",(area*100).toFixed(2)+" %");
      set("reading-b",(Math.asin(value/64)*180/Math.PI).toFixed(2)+"°");
      set("ev",ev.toFixed(2)+" stops");
      buttons.forEach((b,i)=>b.setAttribute("aria-pressed",Math.abs(ev+6-i)<.001));
    }
    for (const el of [trace,dial]) {
      el.disabledText="Outside the two-hour crossing window";
      el.toggleAttribute("disabled",outside);
      el.value=value;
    }
    if (outside) {
      dial.reading=offScale;
      unit="Off scale";
    } else if (s.mission) dial.reading=clock;
    if (dial.unit!==unit) {dial.unit=unit;dial.invalidate();}
    $("step-down").disabled=outside || value<=dial.min;
    $("step-up").disabled=outside || value>=dial.max;
    set("hint",outside?"Center to inspect the nearest pass":"Drag to set · Arrow keys to fine-tune");
  }
  return {
    update,
    select(mode) { enabled=mode===2 || mode===3;updatePanel(); },
    link(url) {
      if (!enabled || !url) return url;
      const u=new URL(url);
      u.searchParams.set("instruments",+show);
      if (show) u.searchParams.set("quiet",+flat);
      return u.href;
    },
  };
}
