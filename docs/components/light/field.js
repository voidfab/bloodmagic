import {loadControls} from "./controls.js";
import {lightField} from "./renderer.js";
import {contours} from "./contours.js";

export const defaults=()=>({
  yaw:0,pitch:0,focus:0,zoom:1,light:1,flow:1,color:"Auto",
  touch:[0,0,0,0],wave:[0,0,0,0],
});

// A controlled surface. Its owner supplies the clock, optional measured
// signal and interaction coordinates. No hidden animation loop.
export class LightField extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"}).innerHTML=`
      <style>:host{display:block;min-width:0;min-height:0;position:relative}
      canvas{display:block;position:absolute;inset:0;width:100%;height:100%}</style>
      <canvas part="surface" aria-hidden="true"></canvas>`;
  }
  async prepare() {
    this.engine=await loadControls();
    this.start(this.hasAttribute("software"));
    return this;
  }
  get canvas() {return this.shadowRoot.querySelector("canvas");}
  get backend() {return this.renderer?.name;}
  start(software) {
    this.renderer?.dispose();
    const fresh=this.canvas.cloneNode(false);
    this.canvas.replaceWith(fresh);
    if (software) this.renderer=contours(fresh,this.engine);
    else {
      try {
        this.renderer=lightField(fresh,this.engine,()=>{
          this.start(true);
          this.dispatchEvent(new Event("rendererchange"));
        });
      } catch {return this.start(true);}
    }
  }
  disconnectedCallback() {
    this.renderer?.dispose();
    this.renderer=null;
  }
  draw(seconds,options={},quality={}) {
    if (!this.renderer) throw Error("Call prepare() before drawing a light field.");
    const canvas=this.canvas;
    const w=Math.round(quality.width??this.clientWidth),h=Math.round(quality.height??this.clientHeight);
    if (w<1 || h<1) return canvas;
    if (w>8192 || h>8192 || w*h>16777216) throw RangeError("Image too large.");
    if (w!==canvas.width || h!==canvas.height) {canvas.width=w; canvas.height=h;}
    const view={...defaults(),...options};
    const spec={cols:quality.cols??256,rows:quality.rows??96,samples:quality.samples??1000000};
    if (!Number.isInteger(spec.samples) || spec.samples<1 || spec.samples>16000000) {
      throw RangeError("Invalid number of light samples.");
    }
    this.renderer.render(seconds,view,spec);
    return canvas;
  }
}

customElements.define("bm-light-field",LightField);
