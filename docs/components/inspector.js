import {loadControls} from "./light/controls.js";
import "./light/signal-window.js";

const $=id=>document.getElementById(id);
const cursor=$("cursor"),strip=$("strip"),selection=$("selection"),overview=$("overview");
const number=v=>String(+v.toPrecision(5));
const count=v=>v.toLocaleString("en-US");
const format=i=>"Sample "+count(i+1);
const hint=$("status").textContent;
let samples;

function inspect(i) {
  cursor.value=strip.value=overview.value=i;
  $("value").textContent=number(samples[i]);
  $("value").title=format(i)+" · "+samples[i];
}

function measure() {
  const {start,end}=selection;
  // Keep the original indices. A pixel of the overview may span many samples.
  let low=start,high=start;
  for (let i=start+1;i<=end;i++) {
    if (samples[i]<samples[low]) low=i;
    if (samples[i]>samples[high]) high=i;
  }
  $("count").textContent=count(1+end-start);
  for (const [button,i] of [[$("low"),low],[$("high"),high]]) {
    button.textContent=number(samples[i]);
    button.title="Jump to "+format(i);
    button.setAttribute("aria-label",button.textContent+" · "+button.title);
    button.onclick=()=>inspect(i);
  }
  $("zoom").disabled=start===strip.min && end===strip.max;
}

// Only the visible slice is reduced to pixels. The dial and the handles
// keep absolute sample numbers, even after several rounds of zooming.
function view(min,max,at,start=min,end=max) {
  const value=Math.max(min,Math.min(at,max));
  const scale={min,max,step:1,value,format};
  cursor.configure(scale);
  strip.configure(scale);
  strip.samples=samples.subarray(min,max+1);
  selection.configure({...scale,labels:["First sample","Last sample"]});
  selection.setRange(start,end);
  overview.hidden=$("full").disabled=min===0 && max===overview.max;
  overview.selection=[min/overview.max,max/overview.max];
  overview.invalidate();
  $("bounds").textContent=count(min+1)+" – "+count(max+1);
  inspect(value);
  measure();
}

// Pass a uniformly spaced Float32Array and a short name here.
function bind(data,name) {
  if (data.length<2 || data.length>1_000_000 || !data.every(Number.isFinite)) {
    throw RangeError("Choose between 2 and 1,000,000 finite numbers.");
  }
  samples=data;
  const last=data.length-1;
  overview.configure({max:last,step:1,format});
  overview.samples=data;
  cursor.reading=i=>String(i+1);
  cursor.unit="of "+count(data.length);
  $("source").textContent=name;
  $("status").textContent=hint;
  view(0,last,Math.round(last*.62),Math.floor(last*.27),Math.ceil(last*.76));
}

$("zoom").onclick=()=>view(selection.start,selection.end,cursor.value);
$("full").onclick=()=>view(0,overview.max,cursor.value,strip.min,strip.max);
overview.oninput=()=>{
  const span=strip.max-strip.min;
  const first=Math.max(0,Math.min(overview.max-span,overview.value-Math.floor(span/2)));
  view(first,first+span,overview.value);
};
cursor.oninput=()=>inspect(cursor.value);
strip.oninput=()=>inspect(strip.value);
selection.addEventListener("rangeinput",({detail})=>{
  inspect(detail[detail.side]);
  measure();
});
$("quiet").checked=matchMedia("(prefers-reduced-motion: reduce)").matches;
$("quiet").oninput=()=>cursor.toggleAttribute("quiet",$("quiet").checked);
$("quiet").oninput();

const demo=Float32Array.from({length:1024},(_,i)=>{
  const t=i/1023;
  return Math.sin(t*12)*.14+Math.cos(t*91)*.05+
    Math.sin(272*t*t)*Math.exp(-90*(t-.62)**2)+.7*Math.exp(-430*(t-.26)**2);
});

$("reset").onclick=()=>bind(demo, "Synthetic sweep");
$("open").onclick=()=>{
  $("status").textContent="One numeric series. Separate samples with commas, spaces or new lines.";
  $("file").click();
};
$("file").onchange=async e=>{
  const file=e.target.files[0];
  if (!file) return;
  e.target.value="";
  $("open").disabled=$("reset").disabled=true;
  try {
    if (file.size>8*1024*1024) throw RangeError("Choose a file up to 8 MiB.");
    const text=(await file.text()).trim();
    if (!text || /(^,|,$|,\s*,)/.test(text)) throw RangeError("Missing values in the series.");
    const fields=text.split(/\s*,\s*|\s+/);
    if (fields.length>1_000_000) throw RangeError("Choose up to 1,000,000 samples.");
    if (fields.some(v=>!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v))) {
      throw RangeError("Use a single numeric series without a header.");
    }
    bind(Float32Array.from(fields,Number),file.name);
  } catch (error) { $("status").textContent=error.message; }
  finally { $("open").disabled=$("reset").disabled=false; }
};

loadControls().then(()=>{
  $("open").disabled=$("reset").disabled=false;
  $("reset").click();
}).catch(()=>{
  $("status").textContent="Run this example over HTTP with the light directory beside it.";
});
