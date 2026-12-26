import {instrument} from "./instrument.js";
import {lightField} from "./renderer.js";

// A page shares one WASM arena and one GPU context across all controls.
// The ordinary vector faces remain usable when floating point GL is absent.
let pending, native, emitter;
export function loadControls() {
  return pending ??= instrument().then(api => native=api).catch(e => {
    pending=null;
    throw e;
  });
}
const face=document.createElement("canvas");
function illuminate(ctx,size,dial) {
  return drawLight(ctx,0,0,size,size,{dial},{cols:128,rows:40,samples:Math.min(230000,Math.max(65000,size*size))});
}
export function drawLight(ctx,x,y,w,h,view,spec) {
  if (!native || emitter===false) return false;
  try {
    if (face.width!==Math.round(w)) face.width=Math.round(w);
    if (face.height!==Math.round(h)) face.height=Math.round(h);
    emitter ??= lightField(face,native,() => { emitter=false; });
    emitter.render(0,view,spec);
    ctx.drawImage(face,x,y,w,h);
    return true;
  } catch {
    emitter=false;
    return false;
  }
}
const clamp = x => Math.max(0,Math.min(1,x));
export const validScale = (min,max,step) =>
  Number.isFinite(min) && Number.isFinite(max) && max>min && step>0 &&
  Number.isFinite(step) && min+step>min && max-step<max && (max-min)/step<=2**52;
const pointer = (el,e) => {
  const r=el.getBoundingClientRect();
  return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
};
const theme=`
:host {
  display:block; position:relative; min-width:0; height:64px; cursor:ew-resize;
  touch-action:none; user-select:none; -webkit-user-select:none;
  --hot:var(--bm-signal,#ff713d); --ink:var(--bm-ink,#f3f2eb);
}
:host([hidden]) { display:none }
:host(:focus-visible) { outline:1px solid var(--bm-focus,#ffaa72); outline-offset:2px }
:host([disabled]) { opacity:.55; cursor:default; touch-action:auto }
canvas { display:block; width:100%; height:100%; pointer-events:none }
:host(bm-light-dial) { height:auto; aspect-ratio:1; cursor:grab; container-type:inline-size }
:host(bm-light-dial:active) { cursor:grabbing }
:host(bm-light-dial[disabled]) { cursor:default }
:host(bm-light-dial) canvas {
  mix-blend-mode:screen;
  mask-image:radial-gradient(circle closest-side,#000 99%,transparent 102%);
}
.reading {
  display:grid; justify-items:center; align-content:center; position:absolute;
  inset:0; color:var(--ink); pointer-events:none; font-variant-numeric:tabular-nums;
  font:600 var(--bm-dial-size,11cqi)/1.07 var(--bm-display,"Arial Narrow",sans-serif);
  font-variant-numeric:tabular-nums;
}
.reading small {
  font:400 clamp(9px,3.45cqi,13px)/1.5 var(--bm-data,monospace);
  color:#b9c3ca; letter-spacing:.08em; margin-top:1cqi; text-transform:uppercase;
}
`;

// Irregular stops share a physical axis. Dragging follows distance along
// it, keyboard edits visit every record, and ties go to the earlier stop.
export class SampleScale {
  #values;
  constructor(values) {
    const a=Float64Array.from(values);
    if (a.length<2 || !Number.isFinite(a[0]) || !Number.isFinite(a.at(-1)-a[0])) {
      throw RangeError("Expected two or more finite stops.");
    }
    let gap=Infinity;
    for (let i=1;i<a.length;i++) {
      if (!(a[i]>a[i-1])) throw RangeError("Stops must increase strictly.");
      gap=Math.min(gap,a[i]-a[i-1]);
    }
    this.#values=a;
    this.gap=gap;
    this.length=a.length;
    this.min=a[0];
    this.max=a.at(-1);
    Object.freeze(this);
  }
  valueAt(i) {return this.#values[i];}
  index(v) {
    if (!Number.isFinite(v)) return 0;
    const a=this.#values;
    let lo=0,hi=a.length-1;
    while (lo<hi) {
      const mid=Math.floor((lo+hi)/2);
      if (a[mid]<v) lo=mid+1;
      else hi=mid;
    }
    return lo && v-a[lo-1]<=a[lo]-v ? lo-1 : lo;
  }
  nearest(v) {return this.valueAt(this.index(v));}
  fraction(v) {return Number.isFinite(v)?clamp((v-this.min)/(this.max-this.min)):0;}
  at(f) {
    if (!Number.isFinite(f) || f<=0) return this.min;
    if (f>=1) return this.max;
    return this.nearest(this.min+f*(this.max-this.min));
  }
  moveBy(v,n) {
    if (!Number.isSafeInteger(n)) throw RangeError("Expected an integer tick count.");
    return this.valueAt(Math.max(0,Math.min(this.length-1,this.index(v)+n)));
  }
}

export function keyboardValue(api,scale,e) {
  const by={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,
    PageUp:scale.pageSize,PageDown:-scale.pageSize};
  if (e.key==="Home") return scale.min;
  if (e.key==="End") return scale.max;
  if (e.key==="Enter") return scale.origin;
  if (Object.hasOwn(by,e.key)) {
    const ticks=by[e.key]*(e.shiftKey?10:1);
    return scale.stops?scale.stops.moveBy(scale.value,ticks):api.adjust(scale,3,ticks);
  }
}

export class PhysicalSlider extends HTMLElement {
  static get observedAttributes() {
    return ["value","min","max","step","origin","quiet","disabled"];
  }
  constructor() {
    super();
    this.attachShadow({mode:"open"}).innerHTML="<style>"+theme+"</style><canvas aria-hidden='true'></canvas>";
    this.canvas=this.shadowRoot.querySelector("canvas");
    this.ctx=this.canvas.getContext("2d");
    this.format=n=>this.stops?String(n):String(+n.toPrecision(10));
    this.observer=new ResizeObserver(() => this.invalidate());
    this.addEventListener("pointerdown",e => {
      if (!native || this.disabled || this.drag || e.button!==0 || !e.isPrimary) return;
      e.preventDefault();
      this.focus({preventScroll:true});
      this.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,start:this.value};
      this.seek(e);
    });
    this.addEventListener("pointermove",e => {
      if (!this.disabled && this.drag?.id===e.pointerId) this.seek(e);
    });
    this.addEventListener("lostpointercapture",e => {
      if (this.drag?.id!==e.pointerId) return;
      const {start}=this.drag;
      this.drag=null;
      if (start!==this.value) this.emit("change");
    });
    this.addEventListener("keydown",e => {
      if (!native || this.disabled || e.altKey || e.ctrlKey || e.metaKey) return;
      const n=keyboardValue(native,this,e);
      if (n===undefined) return;
      e.preventDefault(); e.stopPropagation();
      this.commit(n,true);
    });
  }
  connectedCallback() {
    this.setAttribute("role","slider");
    this.tabIndex=this.disabled?-1:0;
    this.observer.observe(this);
    this.invalidate();
    loadControls().then(() => this.invalidate()).catch(() => this.setAttribute("aria-invalid","true"));
  }
  disconnectedCallback() {
    this.observer.disconnect();
    this.drag=null;
    cancelAnimationFrame(this.next);
    this.next=0;
  }
  attributeChangedCallback(name,old,value) {
    if (name==="disabled") this.tabIndex=this.disabled?-1:0;
    if (name==="value") this._value=undefined;
    this.invalidate();
  }
  get disabled() { return this.hasAttribute("disabled"); }
  get min() { return Number(this.getAttribute("min")??0); }
  get max() { return Number(this.getAttribute("max")??1); }
  get step() { return Number(this.getAttribute("step")??.01); }
  get origin() { return Number(this.getAttribute("origin")??this.min); }
  get pageSize() { return this.page ?? Math.max(1,Math.round((this.max-this.min)/this.step/10)); }
  get value() {
    const v=this._value??Number(this.getAttribute("value")??this.origin);
    return Math.max(this.min,Math.min(this.max,v));
  }
  set value(v) {
    if (!Number.isFinite(+v)) return;
    const next=Math.max(this.min,Math.min(this.max,+v));
    if (this._value===next) return;
    this._value=next;
    this.invalidate();
  }
  get fraction() { return native.adjust(this,4,this.value); }
  configure({min=0,max=1,step=.01,origin=min,value=origin,format,page,label}) {
    if (!validScale(min,max,step) || !Number.isFinite(value) || !Number.isFinite(origin) ||
        origin<min || origin>max || (page!=null && (!Number.isSafeInteger(page) || page<1))) {
      throw RangeError("Invalid scale.");
    }
    for (const [k,v] of Object.entries({min,max,step,origin})) this.setAttribute(k,v);
    if (format) this.format=format;
    if (label) this.setAttribute("aria-label",label);
    this.page=page;
    this.value=value;
    this.invalidate();
    return this;
  }
  emit(type) { this.dispatchEvent(new Event(type,{bubbles:true,composed:true})); }
  commit(n,finished=false) {
    if (this.disabled || !native || !Number.isFinite(n)) return;
    const prev=this.value;
    this.value=n;
    if (prev===this.value) return;
    this.emit("input");
    if (finished) this.emit("change");
  }
  increment(ticks=1) { if (native) this.commit(native.adjust(this,3,ticks),true); }
  reset() { if (native) this.commit(native.adjust(this,0,this.origin),true); }
  seekFraction(f) {
    if (native && Number.isFinite(f)) this.commit(native.adjust(this,1,f));
  }
  seek(e) { this.seekFraction(pointer(this,e)[0]); }
  invalidate() {
    if (!this.isConnected || this.next) return;
    this.next=requestAnimationFrame(() => {this.next=0;this.draw();});
  }
  draw() {
    if (!native) return;
    const {min,max,value,step}=this;
    if (!validScale(min,max,step) || !Number.isFinite(value) || !Number.isFinite(this.origin) ||
        this.origin<min || this.origin>max) {
      this.setAttribute("aria-invalid","true");
      return;
    }
    this.removeAttribute("aria-invalid");
    this.setAttribute("aria-disabled",this.disabled);
    this.setAttribute("aria-valuemin",min);
    this.setAttribute("aria-valuemax",max);
    this.setAttribute("aria-valuenow",this.stops?value:+value.toPrecision(12));
    this.setAttribute("aria-valuetext",this.disabled && this.disabledText ? this.disabledText : this.format(value));
    const w=this.clientWidth,h=this.clientHeight;
    if (!w || !h) return;
    const scale=Math.min(devicePixelRatio||1,2.5,4096/w,2048/h);
    const c=this.canvas, g=this.ctx;
    const width=Math.round(w*scale), height=Math.round(h*scale);
    if (c.width!==width || c.height!==height) {c.width=width;c.height=height;}
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,width,height);
    const css=getComputedStyle(this);
    const hot=css.getPropertyValue("--hot").trim();
    const ink=css.getPropertyValue("--ink").trim();
    this.paint(g,width,height,scale,{hot,ink});
  }
}

const angle=f=>Math.PI*(1.5*f-1.25);
// Paint an unlabelled face on an existing 2D canvas, in physical pixels.
// All three positions are normalized. loadControls() enables the light pass.
export function drawDial(g,w,h,px,{cursor,origin=0,aperture=cursor,ink="#f3f2eb",hot="#ff713d",quiet=false}) {
  const d=Math.min(w,h),r=d*.5;
  g.save();g.translate((w-d)/2,(h-d)/2);
  const lit=!quiet && illuminate(g,d,{cursor,origin,aperture});
  g.translate(r,r);
  function arc(from,to,radius,color,line) {
    g.lineWidth=line*px;g.strokeStyle=color;
    g.beginPath();g.arc(0,0,radius*r,angle(from),angle(to));g.stroke();
  }
  function tick(f,a,b,color,line) {
    const dx=r*Math.cos(angle(f)),dy=r*Math.sin(angle(f));
    g.strokeStyle=color; g.lineWidth=line*px;
    g.beginPath();g.moveTo(dx*a,dy*a);g.lineTo(dx*b,dy*b);g.stroke();
  }
  const lo=Math.min(cursor,origin), hi=Math.max(cursor,origin);
  if (!lit) {
    arc(0,1,.7,"#222a30",r*.16/px);
    arc(lo,hi,.7,"#784230",r*.16/px);
    arc(0,1,.4+aperture*.18,"#657581",1);
  }
  arc(0,1,.855,"#515a63",1);
  if (lo<hi) arc(lo,hi,.855,hot,1.6);
  for (let i=0;i<=120;i++) {
    const f=i/120;
    const major=i%10===0;
    const color=(lo<=f && f<=hi)?(major?ink:hot):(major?"#b4b9b9":"#626a72");
    tick(f,.89,major?.981:i%5===0?.949:.923,color,major?1.45:1);
  }
  tick(origin,.79,.965,ink,1.5);
  tick(cursor,.69,.999,hot,3.5);
  tick(cursor,.69,.999,ink,1.7);
  g.fillStyle=ink;g.beginPath();
  g.arc(Math.cos(angle(cursor))*.855*r,Math.sin(angle(cursor))*.855*r,3.1*px,0,Math.PI*2);g.fill();
  g.restore();
  return lit?"light":"vector";
}

export class LightDial extends PhysicalSlider {
  constructor() {
    super();
    this.canvas.insertAdjacentHTML("afterend","<div class='reading' aria-hidden='true'><span></span><small></small></div>");
    this.number=this.shadowRoot.querySelector("span");
    this.caption=this.shadowRoot.querySelector("small");
  }
  configure(options) {
    const {stops,...rest}=options;
    if (stops==null) {
      super.configure(rest);
      this.stops=null;
      return this;
    }
    const axis=stops instanceof SampleScale?stops:new SampleScale(stops);
    const {min=axis.min,max=axis.max,origin=min,value=origin}=rest;
    if (rest.step!==undefined || [min,max,origin,value].some(v=>axis.nearest(v)!==v)) {
      throw RangeError("Choose limits and readings from the available stops.");
    }
    const page=rest.page??Math.max(1,Math.round((axis.index(max)-axis.index(min))/10));
    super.configure({...rest,min,max,step:max-min,origin,value,page});
    this.stops=axis;
    return this;
  }
  get value() {
    const v=super.value;
    return this.stops && Number.isFinite(v)?this.stops.nearest(v):v;
  }
  set value(v) {super.value=v;}
  get fraction() {return this.stops?this.stops.fraction(this.value):super.fraction;}
  increment(ticks=1) {
    if (this.stops) this.commit(this.stops.moveBy(this.value,ticks),true);
    else super.increment(ticks);
  }
  reset() {
    if (this.stops) this.commit(this.origin,true);
    else super.reset();
  }
  seekFraction(f) {
    if (this.stops && Number.isFinite(f)) this.commit(this.stops.at(f));
    else super.seekFraction(f);
  }
  set unit(v) { if (v!==this._unit) { this._unit=v;this.invalidate(); } }
  get unit() { return this._unit; }
  set reading(fn) { if (fn!==this._reading) { this._reading=fn;this.invalidate(); } }
  get reading() { return this._reading; }
  set reference(v) {
    if (v!=null && !Number.isFinite(v)) throw RangeError("Expected a finite reference.");
    if (v!==this._reference) {this._reference=v;this.invalidate();}
  }
  get reference() {return this._reference;}
  set aperture(v) {
    if (this._aperture===v) return;
    this._aperture=v;
    this.invalidate();
  }
  get aperture() { return this._aperture; }
  seek(e) {
    const [x,y]=pointer(this,e);
    if (Math.hypot(x-.5,y-.5)<.18) return;
    const a=Math.atan2(x-.5,.5-y);
    if (this.drag.last!=null && Math.abs(a-this.drag.last)>Math.PI) return;
    this.drag.last=a;
    if (this.stops) {
      const sweep={min:0,max:1,step:2**-44,value:this.fraction};
      this.seekFraction(native.adjust(sweep,2,a));
    } else this.commit(native.adjust(this,2,a));
  }
  paint(g,w,h,px,{ink,hot}) {
    const cursor=this.fraction;
    const ref=this.reference??this.origin;
    const origin=this.stops?this.stops.fraction(ref):native.adjust(this,4,ref);
    const aperture=clamp(this.aperture??cursor);
    this.number.textContent=(this.reading??this.format)(this.value);
    this.caption.textContent=this.unit??"";
    this.dataset.render=drawDial(g,w,h,px,{cursor,origin,aperture,ink,hot,quiet:this.hasAttribute("quiet")});
  }
}

export class SignalStrip extends PhysicalSlider {
  set samples(values) {
    this.data=values;
    this.pairs=null;
    this.invalidate();
  }
  get samples() { return this.data; }
  paint(g,w,h,px,{ink,hot}) {
    if (!this.data?.length) return;
    const bins=Math.max(2,Math.min(w,this.data.length));
    if (this.pairs?.length!==2*bins) this.pairs=native.envelope(this.data,bins);
    const pairs=this.pairs;
    let low=Infinity,high=-Infinity;
    for (let i=0;i<pairs.length;i+=2) {
      low=Math.min(low,pairs[i]);high=Math.max(high,pairs[i+1]);
    }
    if (this.domain) [low,high]=this.domain;
    if (low===high) { low-=1; high+=1; }
    const y=v=>(.9-.8*clamp((v-low)/(high-low)))*h;
    const cursor=this.fraction, cx=cursor*(w-1);
    const waveform=this.hasAttribute("waveform");
    g.lineWidth=1;
    g.strokeStyle="#30363b";g.beginPath();
    for (let i=1;i<8;i++) {const x=Math.round(i*w/8)+.5;g.moveTo(x,0);g.lineTo(x,h);}
    for (const f of [.1,.5,.9]) {const j=Math.round(h*f)+.5;g.moveTo(0,j);g.lineTo(w,j);}
    g.stroke();
    const x=i=>i*(w-1)/(bins-1);
    if (waveform) {
      for (let i=0;i<bins;i++) {
        g.fillStyle=x(i)<=cx?hot:"#8b9ba4";
        g.fillRect(x(i),y(pairs[2*i+1]),Math.ceil(w/bins),Math.max(1,y(pairs[i*2])-y(pairs[i*2+1])));
      }
    } else {
      g.beginPath();
      for (let i=0;i<bins;i++) {
        g.lineTo(x(i),y(pairs[i*2]));
        if (pairs[2*i]!==pairs[2*i+1]) g.lineTo(x(i),y(pairs[i*2+1]));
      }
      g.strokeStyle=ink;g.lineWidth=1.4*px;g.stroke();
      g.lineTo(w,h);g.lineTo(0,h);g.closePath();
      const fill=g.createLinearGradient(0,0,0,h);
      fill.addColorStop(0,"#d6e6e522");fill.addColorStop(1,"#bacfe000");g.fillStyle=fill;g.fill();
      // A column can hold both a peak and a trough. Mark the raw
      // sample nearest the cursor, independent of display resolution.
      const sample=this.data[Math.round(cursor*(this.data.length-1))];
      g.beginPath();g.arc(cx,y(sample),3.5*px,0,2*Math.PI);g.fillStyle=hot;g.fill();
    }
    if (this.selection) {
      const [a,b]=this.selection.map(clamp);
      g.fillStyle="#030607a8";
      g.fillRect(0,0,a*w,h);g.fillRect(b*w,0,w*(1-b),h);
      g.fillStyle=ink;
      for (const u of [a,b]) g.fillRect(Math.min(u*w,w-2*px),0,2*px,h);
    }
    for (const marker of this.markers??[]) {
      g.fillStyle="#f3f2eb90";g.fillRect(clamp(marker)*(w-1),0,px,h*.13);
    }
    g.fillStyle=hot;g.fillRect(Math.min(w-2*px,Math.max(0,cx-px)),0,2*px,h);
  }
}

export class EventRail extends PhysicalSlider {
  set weights(values) { this.data=values; this.invalidate(); }
  get weights() { return this.data; }
  seek(e) {
    const n=this.data?.length??0;
    if (n>1) this.seekFraction((pointer(this,e)[0]*n-.5)/(n-1));
  }
  paint(g,w,h,px,{ink,hot}) {
    if (!this.data?.length) return;
    const n=this.data.length, dx=w/n;
    const active=Math.round(this.fraction*(n-1));
    for (let i=0;i<n;i++) {
      const height=h*(.18+.76*clamp(this.data[i]));
      g.fillStyle=i===active?hot:"#384249";
      g.fillRect(i*dx+px,h-height,Math.max(1,dx-2*px),height);
      g.fillStyle=i===active?ink:"#a5b6be";
      g.fillRect(i*dx+px,h-height,Math.max(1,dx-2*px),1.4*px);
    }
  }
}

customElements.define("bm-light-dial",LightDial);
customElements.define("bm-signal-strip",SignalStrip);
customElements.define("bm-event-rail",EventRail);
