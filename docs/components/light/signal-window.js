import {loadControls,validScale,keyboardValue,SampleScale} from "./controls.js";

const style=`
  :host {
    display:block; position:relative; min-width:0; touch-action:none;
    user-select:none; -webkit-user-select:none; color:var(--bm-ink,#f3f2eb);
    --hot:var(--bm-signal,#ff813b);
  }
  :host([hidden]),[hidden] {display:none}
  .veil,.edge {position:absolute;pointer-events:none;top:0;bottom:0}
  .veil {background:var(--bm-shade,#030607a6)}
  .before {left:0;width:var(--start)}
  .after {left:var(--end);right:0}
  .edge {width:2px;background:currentColor;transform:translateX(-1px)}
  .start {left:var(--start)}
  .end {left:var(--end)}
  .full .edge {background:transparent;color:var(--bm-muted,#aab6bd)}
  .handle {
    position:absolute; width:24px; height:55%; min-height:16px;
    pointer-events:auto; touch-action:none; cursor:ew-resize;
  }
  .start .handle {top:0;left:-6px}
  .end .handle {bottom:0;right:-6px}
  .handle::after {
    content:"";position:absolute;width:12px;height:11px;
    background:currentColor;clip-path:polygon(0 0,100% 0,100% 55%,0 100%);
  }
  .start .handle::after {top:0;left:6px}
  .end .handle::after {bottom:0;right:6px;transform:rotate(180deg)}
  @media (pointer:coarse) {
    .handle {width:36px;height:50%}
    .start .handle {left:-12px}
    .end .handle {right:-12px}
    .start .handle::after {left:12px}
    .end .handle::after {right:12px}
  }
  .handle:focus-visible {outline:1px solid var(--hot);outline-offset:1px}
  .edge:focus-within,.edge:hover,.edge.drag {color:var(--hot)}
  .hint {
    display:none;position:absolute;bottom:calc(100% + 7px);transform:translateX(-50%);
    color:var(--bm-ink,#f3f2eb);background:#070b0ef5;white-space:nowrap;
    padding:6px 9px;border-top:1px solid var(--hot);pointer-events:none;
    z-index:2;font:11px var(--bm-data,monospace);
    --inset:min(50%,var(--bm-hint-inset,45px));max-width:100%;
    box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;
  }
  .from {left:clamp(var(--inset),var(--start),100% - var(--inset))}
  .to {left:clamp(var(--inset),var(--end),100% - var(--inset))}
  .edge.drag + .hint,.edge:has(.handle:focus-visible) + .hint {display:block}
  @media (any-hover:hover) {.edge:hover + .hint {display:block}}
`;

// Wrap a strip or any other plot. Only the two thumbs take over pointer
// input. The slotted element keeps its own semantics, value and keyboard.
export class SignalWindow extends HTMLElement {
  constructor() {
    super();
    const root=this.attachShadow({mode:"open"});
    root.innerHTML=`<style>${style}</style><slot></slot>
      <div class="markers" hidden>
        <div class="veil before"></div><div class="veil after"></div>
        <div class="edge start"><span class="handle" data-side="start" part="start" role="slider" tabindex="0"></span></div>
        <span class="hint from" part="hint" aria-hidden="true"></span>
        <div class="edge end"><span class="handle" data-side="end" part="end" role="slider" tabindex="0"></span></div>
        <span class="hint to" part="hint" aria-hidden="true"></span>
      </div>`;
    this.markers=root.querySelector(".markers");
    this.handles=[...root.querySelectorAll(".handle")];
    for (const el of this.handles) el.onkeydown=e=>this.key(e,el.dataset.side);
    this.addEventListener("pointerdown",e=>this.begin(e),{capture:true});
    this.addEventListener("pointermove",e=>this.move(e));
    this.addEventListener("lostpointercapture",e=>this.finish(e));
  }
  connectedCallback() {
    this.setAttribute("role","group");
    loadControls().then(controls=>{this.controls=controls;this.render();})
      .catch(()=>this.setAttribute("aria-invalid","true"));
  }
  disconnectedCallback() { this.drag=null;this.highlight(); }
  configure(options={}) {
    const {page,format,labels=["Start","End"]}=options;
    const stops=options.stops==null?null:options.stops instanceof SampleScale?options.stops:new SampleScale(options.stops);
    let {min=0,max=1,step=.01,gap=step}=options;
    if (stops) {
      if (["min","max","step","gap"].some(k=>options[k]!==undefined)) {
        throw RangeError("Use either explicit stops or a linear scale.");
      }
      min=stops.min;max=stops.max;
      step=max-min;
      gap=stops.gap;
    }
    if (!validScale(min,max,step) || !Number.isFinite(gap) || gap<=0 || gap>max-min ||
        (page!=null && (!Number.isSafeInteger(page) || page<1))) throw RangeError("Invalid window.");
    this.stops=stops;
    const ticks=stops?stops.length-1:(max-min)/step;
    this.scale={min,max,step,pageSize:page??Math.max(1,Math.round(ticks/10))};
    this.format=format??(stops?String:x=>String(+x.toPrecision(10)));
    this.gap=gap;
    this.handles.forEach((el,i)=>el.setAttribute("aria-label",labels[i]));
    this.drag=null;
    this.highlight();
    this.setRange(min,max);
    return this;
  }
  setRange(start,end) {
    const {min,max}=this.scale;
    if (!(Number.isFinite(start) && Number.isFinite(end) && start>=min && end<=max && start<end &&
          end-start+Number.EPSILON*Math.max(1,Math.abs(end),Math.abs(start))*4>=this.gap)) {
      throw RangeError("Unordered or out-of-bounds range.");
    }
    if (this.stops && (this.stops.nearest(start)!==start || this.stops.nearest(end)!==end)) {
      throw RangeError("Each limit must be an available stop.");
    }
    this.start=start;this.end=end;
    this.render();
  }
  limit(side) {
    const {min,max}=this.scale;
    if (this.stops) {
      const s=this.stops;
      return side==="start"?s.valueAt(s.index(this.end)-1):s.valueAt(s.index(this.start)+1);
    }
    return side==="start"?Math.max(this.end-this.gap,min):Math.min(this.start+this.gap,max);
  }
  render() {
    if (!this.scale || !this.controls) return;
    this.markers.hidden=false;
    const {min,max}=this.scale;
    this.markers.classList.toggle("full",this.start===min && this.end===max);
    for (const el of this.handles) {
      const side=el.dataset.side;
      const value=this[side];
      const text=this.format(value);
      const fraction=this.controls.adjust({...this.scale,value},4,value);
      this.markers.style.setProperty("--"+side,100*fraction+"%");
      el.setAttribute("aria-valuemin",side==="start"?min:this.limit("end"));
      el.setAttribute("aria-valuemax",side==="end"?max:this.limit("start"));
      el.setAttribute("aria-valuenow",value);
      el.setAttribute("aria-valuetext",text);
      el.parentElement.nextElementSibling.textContent=text;
    }
  }
  emit(type,side) {
    const detail={start:this.start,end:this.end,side};
    this.dispatchEvent(new CustomEvent(type,{detail,bubbles:true,composed:true}));
  }
  edit(start,end,side,finished=false) {
    const {min,max}=this.scale;
    if (this.stops) {
      if (start>=end) {
        if (side==="start") start=this.limit(side);
        else end=this.limit(side);
      }
    } else if (side==="start") start=Math.max(min,Math.min(start,end-this.gap));
    else end=Math.min(max,Math.max(end,start+this.gap));
    if (start===this.start && end===this.end) return;
    this.setRange(start,end);
    this.emit("rangeinput",side);
    if (finished) this.emit("rangechange",side);
  }
  key(e,side) {
    if (!this.controls || !this.scale || e.altKey || e.ctrlKey || e.metaKey) return;
    const origin=side==="start"?this.scale.min:this.scale.max;
    const value=keyboardValue(this.controls,{...this.scale,origin,stops:this.stops,value:this[side]},e);
    if (value===undefined) return;
    e.preventDefault();e.stopPropagation();
    this.edit(side==="start"?value:this.start,side==="end"?value:this.end,side,true);
  }
  at(e) {
    const r=this.getBoundingClientRect();
    const f=(e.clientX-r.left)/r.width;
    if (this.stops) return this.stops.at(f);
    return this.controls.adjust({...this.scale,value:this.start},1,f);
  }
  highlight() {
    for (const el of this.handles) {
      el.parentElement.classList.toggle("drag",el.dataset.side===this.drag?.side);
    }
  }
  begin(e) {
    if (!this.scale || !this.controls || this.drag || e.button!==0 || !e.isPrimary) return;
    const el=e.composedPath()[0],side=el.dataset?.side;
    if (!e.shiftKey && !this.handles.includes(el)) return;
    e.preventDefault();e.stopPropagation();
    if (e.pointerType!=="touch" && this.handles.includes(el)) el.focus({preventScroll:true});
    this.setPointerCapture(e.pointerId);
    this.drag={id:e.pointerId,side,anchor:this.at(e),x:e.clientX,start:this.start,end:this.end};
    this.highlight();
  }
  move(e) {
    const d=this.drag;
    if (e.pointerId!==d?.id) return;
    if (d.side==="start" || d.side==="end") {
      const dx=(e.clientX-d.x)/this.getBoundingClientRect().width;
      const value=d[d.side]+dx*(this.scale.max-this.scale.min);
      const n=this.stops?this.stops.nearest(value):this.controls.adjust({...this.scale,value:d[d.side]},0,value);
      this.edit(d.side==="start"?n:this.start,d.side==="end"?n:this.end,d.side);
    } else {
      const n=this.at(e),side=n<d.anchor?"start":"end";
      if (Math.abs(n-d.anchor)<this.gap) return;
      this.edit(Math.min(n,d.anchor),Math.max(n,d.anchor),side);
      d.last=side;
    }
  }
  finish(e) {
    const d=this.drag;
    if (e.pointerId!==d?.id) return;
    this.drag=null;this.highlight();
    if (d.start!==this.start || d.end!==this.end) this.emit("rangechange",d.side??d.last);
  }
}

customElements.define("bm-signal-window",SignalWindow);
