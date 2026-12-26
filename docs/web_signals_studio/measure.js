import {loadControls,SampleScale} from "../components/light/controls.js";
import "../components/light/signal-window.js";
import {$,date,iso,number} from "./drawing.js";
import {toCSV} from "./observations.js";
import {comparison,clockRange,exactReading,parseTimeLimit,rayToPeak} from "./interval.js";
import {palette,trace,traceInset} from "./trace.js";

const show=v=>Number.isFinite(v)?number(v):"—";
const signed=v=>(v>0?"+":"")+show(v);
const stamp=t=>iso(t).slice(0,t%1000?23:19).replace("T"," ");
const time=t=>iso(t).slice(11,t%1000?23:t%60000?19:16);
const flags=r=>r?[Number.isFinite(r.value)?r.quality||"Unrated":"Missing",r.qualifier].filter(Boolean).join(" · "):"No record";
const elapsed=ms=>{
  const values=[];
  for (const [size,unit] of [[86400000,"d"],[3600000,"h"],[60000,"min"],[1000,"s"],[1,"ms"]]) {
    const n=Math.floor(ms/size);
    if (n) values.push(n+" "+unit);
    ms%=size;
  }
  return values.join(" ");
};

export async function measurePanel(kernel) {
  await loadControls();
  const dialog=$("interval"),range=$("intervalRange"),plot=$("comparePlot");
  const picker=$("compareChannel"),dialA=$("startDial"),dialB=$("endDial");
  let site,clock,axis,source,ray,apply,rows,full,pair,channel,active,next;
  const indices=[];
  const tip=$("compareTip").textContent;
  const index=t=>axis.index(t);
  const choices=dialog.querySelectorAll("[data-columns]");
  for (const button of choices) button.onclick=()=>{
    $("intervalTable").dataset.view=button.dataset.columns;
    for (const b of choices) b.setAttribute("aria-pressed",String(b===button));
  };
  const draw=trace(plot,kernel,(ch,i)=>{
    const t=Number(ch.times[i]);
    const side=Math.abs(t-range.start)<Math.abs(t-range.end)?"start":"end";
    move(side,t);
  },{exact:true});

  const editor=$("limitEditor"),field=$("limitTime"),save=$("setLimit");
  let editing;
  function preview() {
    if (!editing) return;
    let t,error;
    try { t=parseTimeLimit(field.value,range[editing]); }
    catch { error="Use HH:MM, HH:MM:SS.sss or a full UTC date and time."; }
    if (!error && (t<axis.min || t>axis.max)) error="That time is outside this recording.";
    const value=axis.nearest(t);
    if (!error && editing==="start" && value>=range.end) error="Choose a reading before the end.";
    if (!error && editing==="end" && value<=range.start) error="Choose a reading after the start.";
    save.disabled=!!error;
    save.textContent=error || t===value?"Set time":"Use nearest";
    field.setAttribute("aria-invalid",String(!!error));
    if (error) $("limitHint").textContent=error;
    else {
      const [day,hour]=stamp(value).split(" ");
      const date=document.createElement("span"),time=document.createElement("span");
      date.textContent=day;time.textContent=hour+" UTC";
      $("limitHint").replaceChildren(t===value?"Exact · ":"Nearest · ",date," ",time);
    }
    return error?null:value;
  }
  function closeEdit(focus=false) {
    if (!editing) return;
    const button=$(editing+"Stamp");
    editing=null;
    editor.hidden=true;
    $("intervalSave").disabled=$("intervalUse").disabled=false;
    $("compareLimits").hidden=false;
    if (focus) button.focus({preventScroll:true});
  }
  for (const side of ["start","end"]) $(side+"Stamp").onclick=()=>{
    editing=side;
    $("limitLabel").textContent=side==="start"?"A / Start UTC":"B / End UTC";
    field.value=stamp(range[side]);
    editor.hidden=false;
    $("intervalSave").disabled=$("intervalUse").disabled=true;
    $("compareLimits").hidden=true;
    preview();
    field.focus();
    field.select();
  };
  field.oninput=preview;
  editor.onsubmit=e=>{
    e.preventDefault();
    const t=preview(),side=editing;
    if (t==null) return;
    closeEdit(true);
    move(side,t);
  };
  $("cancelLimit").onclick=()=>closeEdit(true);
  dialog.addEventListener("cancel",e=>{
    if (editing) { e.preventDefault();closeEdit(true); }
  });

  function quiet(on) {
    $("dimDials").setAttribute("aria-pressed",String(on));
    for (const dial of [dialA,dialB]) dial.toggleAttribute("quiet",on);
  }
  quiet(StudioUI.reduced || new URLSearchParams(location.search).get("quiet")==="1");
  addEventListener("studio-motion",()=>{if (StudioUI.reduced) quiet(true);});
  $("dimDials").onclick=()=>quiet(!dialA.hasAttribute("quiet"));

  function setup(ch,i) {
    const row=$("compareRows").insertRow();
    const name=document.createElement("button"),label=document.createElement("span"),unit=document.createElement("small");
    label.textContent=ch.label;unit.textContent=ch.unit;
    name.append(label,unit);
    name.title=ch.label+" "+ch.unit;
    name.onclick=()=>select(i);
    row.insertCell().append(name);
    const cells=Array.from({length:8},()=>row.insertCell());
    return {row,name,cells};
  }
  function select(i) {
    closeEdit();
    channel=i;
    picker.value=String(i);
    dialog.style.setProperty("--trace",palette[i%palette.length]);
    rows.forEach(({row,name},j)=>{
      row.classList.toggle("active",j===i);
      name.setAttribute("aria-pressed",String(j===i));
    });
    pair=rayToPeak(site.channels[i],ray,full[i].high);
    $("intervalPeak").hidden=!pair;
    $("compareTip").textContent=pair?"Radar ray "+stamp(ray)+" UTC · Nearest reading "+time(pair[0]===full[i].high.t?pair[1]:pair[0])+" UTC":tip;
    $("intervalPeak").title=pair?"Nearest reading to "+iso(ray)+" and the highest reading in the full record":"";
    bindDials();
    paint();
  }

  function endpoint(dial,t,r,lo,hi) {
    const available=hi>lo;
    const min=available?clock[lo]:site.start,max=available?clock[hi]:site.end;
    if (dial.min!==min || dial.max!==max || dial.stops!==axis) {
      dial.configure({stops:axis,min,max,origin:dial===dialA?min:max,value:t,format:iso});
      dial.reading=time;
    } else dial.value=t;
    dial.unit=date(t);
    dial.toggleAttribute("data-ms",!!(t%1000));
    dial.reference=dial===dialA?range.end:range.start;
    dial.toggleAttribute("disabled",!available);
    dial.disabledText=iso(t)+" · adjacent limit";
    const {low,high}=full[channel];
    dial.aperture=!Number.isFinite(r?.value)?0:high.value===low.value ? .5 : (r.value-low.value)/(high.value-low.value);
    const panel=dial.parentElement;
    panel.querySelector("output").textContent=show(r?.value);
    const status=panel.querySelector(".reading-state");
    status.textContent=flags(r);
    status.title=iso(t)+(r?.seq?" · sequence "+r.seq:"");
  }
  // Set the aperture and opposite mark before either dial's next paint.
  // Keep the heavier table and trace update to one per animation frame.
  function bindDials() {
    const ch=site.channels[channel],{start,end}=range;
    endpoint(dialA,start,exactReading(ch,start),0,index(end)-1);
    endpoint(dialB,end,exactReading(ch,end),index(start)+1,clock.length-1);
  }
  function updateRow(i,result) {
    const {a,b,change,low,high,count,missing,gaps}=result;
    const cells=rows[i].cells;
    const values=[show(a?.value),show(b?.value),signed(change),show(low?.value),show(high?.value),
      number(count),number(missing),number(gaps)];
    cells.forEach((cell,j)=>{if (cell.textContent!==values[j]) cell.textContent=values[j];});
    for (const [col,r] of [[0,a],[1,b],[3,low],[4,high]]) {
      cells[col].title=r?iso(r.t)+" · "+flags(r):"No record";
    }
    return count+missing;
  }

  function figure() {
    if (!dialog.open) return;
    const w=$("compareFigure").clientWidth;
    range.style.setProperty("--left",traceInset(w)+"px");
    draw(site.channels[channel],site.start,site.end,range[active],ray,palette[channel%palette.length]);
  }
  function paint() {
    cancelAnimationFrame(next);
    next=0;
    const {start,end}=range;
    const results=site.channels.map((c,i)=>comparison(kernel,c,start,end,indices[i]));
    const ch=site.channels[channel],r=results[channel];
    for (const [side,letter,t] of [["start","A",start],["end","B",end]]) {
      const button=$(side+"Stamp"),text=stamp(t);
      button.textContent=letter+"　"+text;
      button.setAttribute("aria-label","Edit "+side+" time, "+text+" UTC");
    }
    $("difference").textContent=signed(r.change);
    $("measureUnit").textContent=ch.unit;
    $("elapsed").textContent=elapsed(end-start);
    $("intervalReset").disabled=start===site.start && end===site.end;
    const count=results.reduce((sum,row,i)=>sum+updateRow(i,row),0);
    $("intervalCount").textContent=number(count)+" rows · "+site.channels.length+
      (site.channels.length===1?" channel":" channels");
    figure();
  }
  function schedule(side) {
    closeEdit();
    active=side;
    bindDials();
    if (!next) next=requestAnimationFrame(paint);
  }
  function move(side,t) {
    if (side==="start") range.setRange(Math.min(t,clock[index(range.end)-1]),range.end);
    else range.setRange(range.start,Math.max(t,clock[index(range.start)+1]));
    schedule(side);
  }
  function set(a,b) {
    closeEdit();
    range.setRange(a,b);
    active="end";
    bindDials();
    paint();
  }

  range.addEventListener("rangeinput",e=>schedule(e.detail.side));
  dialA.oninput=()=>move("start",dialA.value);
  dialB.oninput=()=>move("end",dialB.value);
  picker.onchange=()=>select(+picker.value);
  $("intervalReset").onclick=()=>set(site.start,site.end);
  $("intervalPeak").onclick=()=>{if (pair) set(...pair);};
  $("closeInterval").onclick=()=>dialog.close();
  $("intervalUse").onclick=()=>{
    apply(range.start,range.end,channel);
    dialog.close();
  };
  $("intervalSave").onclick=()=>{
    const data=toCSV(site,range.start,range.end);
    const link=document.createElement("a");
    const url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));
    link.href=url;link.download="field-signals-"+range.start+"-"+range.end+".csv";
    link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  const resize=new ResizeObserver(figure);
  function clear() {
    closeEdit();
    while (indices.length) indices.pop().release();
    resize.disconnect();
    cancelAnimationFrame(next);next=0;
    draw.clear();
    range.configure();
    for (const dial of [dialA,dialB]) dial.configure({});
    site=clock=axis=apply=full=rows=pair=null;
    $("compareRows").replaceChildren();
  }
  dialog.addEventListener("close",()=>{if (!dialog.open) clear();});
  function present(options) {
    ({site,source,ray,apply}=options);
    clock=site.clock;axis=new SampleScale(clock);active="end";
    const label=$("stationName").textContent;
    $("compareStation").textContent=[label===site.id.toUpperCase()?null:label,site.id,source,"UTC"].filter(Boolean).join("　/　");
    picker.replaceChildren(...site.channels.map((c,i)=>new Option(c.label,i)));
    rows=site.channels.map(setup);
    // A cached older field module can still compute a direct envelope.
    if (kernel.index) for (const ch of site.channels) indices.push(kernel.index(ch));
    full=site.channels.map((c,i)=>comparison(kernel,c,site.start,site.end,indices[i]));
    range.configure({stops:axis,format:iso,labels:["Start time","End time"]});
    range.setRange(...clockRange(clock,options.from,options.until));
    dialog.showModal();
    dialog.scrollTop=0;
    select(options.channel);
    if (options.rise && pair) set(...pair);
    resize.observe($("compareFigure"));
  }
  return options=>{
    if (dialog.open) return;
    if (site) clear();
    try { present(options); }
    catch (error) {
      if (dialog.open) dialog.close();
      clear();
      throw error;
    }
  };
}
