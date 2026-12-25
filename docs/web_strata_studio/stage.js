import {nextDevice,selectFloor,deviceAt} from "./station.js";
import {register,onFlow} from "./flow.js";
import {Renderer} from "./renderer.js";
import {Raster} from "./raster.js";
import {annotate} from "./annotation.js";
import {projection,home,section,inks,locate,profileBox} from "./plate.js";
import {clamp} from "./geometry.js";

// Each circular mark is one grid mean. Contrast follows a log curve for
// the long tail of rooftop heights and a linear ramp for relief.
export function screenGrid(kernel,scene,cells=96){
  const n=Math.min(scene.n,cells);
  const values=kernel.halftone(n,n);
  let min=Infinity,max=-Infinity;
  for(const z of values)if(Number.isFinite(z)){min=Math.min(min,z);max=Math.max(max,z);}
  const span=scene.span,log=!!scene.built;
  const extent=(max-min)*span;
  const scale=(log?Math.log1p(extent):extent)||1;
  const tones=values.map(z=>Number.isFinite(z)?(log?Math.log1p((z-min)*span):(z-min)*span)/scale:-1);
  const height=t=>(log?Math.expm1(t*scale):t*scale)+min*span+(scene.zero??0);
  return {n,values,tones,height,log};
}

// A host can drive the two canvases without installing any window listeners.
// Only camera and palette changes need to run the geometry pass.
export class Stage {
  constructor(kernel,canvas,overlay,software=false) {
    this.kernel=kernel;
    this.canvas=canvas;
    this.overlay=overlay;
    this.gl=software?null:canvas.getContext("webgl2",{alpha:false,antialias:true,preserveDrawingBuffer:true});
    this.renderer=this.gl?new Renderer(this.gl):new Raster(canvas);
    this.restore=()=>{
      this.renderer=new Renderer(this.gl);
      if(this.scene)this.renderer.upload(this.scene);
      this.lost=false;
      this.paint();
    };
    this.lose=e=>{e.preventDefault();this.lost=true;};
    if(this.gl){
      canvas.addEventListener("webglcontextlost",this.lose);
      canvas.addEventListener("webglcontextrestored",this.restore);
    }
    this.labels=true;
    this.cells=96;
    this.spectral=false;
  }

  dispose(){
    this.canvas.removeEventListener("webglcontextlost",this.lose);
    this.canvas.removeEventListener("webglcontextrestored",this.restore);
    this.renderer.dispose();
    this.scene=null;
  }

  load(scene,view="relief",key=scene.palette) {
    if(scene.floors)scene.flow=register(this.kernel,scene);
    else if(!scene.earth){
      this.kernel.setGrid(scene.n,scene.n,scene.z);
      scene.dots=screenGrid(this.kernel,scene,this.cells);
    }
    this.renderer.upload(scene);
    this.scene=scene;
    this.pose=home(scene,view);
    this.palette=key;
    this.probe=scene.earth?scene.route(scene):scene.floors?scene.devices[scene.mark]:section(this.kernel,scene,...scene.mark);
  }

  screen(cells,spectral) {
    this.spectral=spectral;
    if(cells===this.cells)return;
    this.cells=cells;
    if(this.scene?.z){
      this.scene.dots=screenGrid(this.kernel,this.scene,cells);
      this.renderer.updateDots?.(this.scene.dots);
    }
  }

  paint(geometry=true,ratio=Math.min(devicePixelRatio,2),moving=false) {
    if(!this.gl&&moving)ratio=Math.min(ratio,.85);
    if(!this.scene||this.lost)return;
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return;
    const cols=Math.round(w*ratio),rows=Math.round(h*ratio);
    if(this.canvas.width!==cols||this.canvas.height!==rows){
      this.canvas.width=this.overlay.width=cols;
      this.canvas.height=this.overlay.height=rows;
      geometry=true;
    }
    this.view=projection(this.kernel,this.pose,w,h,ratio);
    this.view.moving=moving;
    this.view.spectral=this.spectral;
    const colors=inks[this.palette];
    if(geometry)this.renderer.draw(this.view,colors,this.scene,this.probe);
    annotate(this.overlay.getContext("2d"),this.view,this.scene,this.probe,colors,this.labels);
  }

  inspect(u,v) {
    this.probe=section(this.kernel,this.scene,clamp(u),clamp(v));
    this.paint(false);
  }

  step(dx,dy,fast) {
    if(this.scene.earth){
      this.probe=this.scene.cycle(this.scene,this.probe,dx,dy);
      this.paint(false);
    }else if(this.scene.floors){
      this.probe=dy?selectFloor(this.scene,this.probe.floor+dy,this.probe):nextDevice(this.scene,this.probe,dx);
      this.paint();
    }else{
      const d=(fast?10:1)/(this.scene.n-1);
      this.inspect(this.probe.u+dx*d,this.probe.v+dy*d);
    }
  }

  inProfile(x,y) {
    if(this.view.flow>.5)return false;
    const box=profileBox(this.view.width,this.view.height);
    return this.labels&&x>=box.x-6&&x<=box.x+box.w+6&&y>=box.y-12&&y<=box.y+box.h+14;
  }

  pick(x,y,profile=false){
    if(this.scene.earth){
      if(profile){
        const box=profileBox(this.view.width,this.view.height);
        this.probe.index=Math.round(clamp((x-box.x)/box.w)*(this.probe.samples.length-1));
      }else this.probe=this.scene.selectSite(this.scene,this.probe,this.view,x,y);
      this.paint(false);
      return;
    }
    if(this.view.flow>.5){
      this.probe=onFlow(this.scene,this.probe,this.view,x,y);
      this.paint();
      return;
    }
    if(this.scene.floors){
      const {x:left,w}=profileBox(this.view.width,this.view.height);
      this.probe=profile?selectFloor(this.scene,Math.floor((x-left)/w*this.scene.floors.length),this.probe)
        :deviceAt(this.scene,this.probe,this.view,x,y);
      this.paint();
      return;
    }
    if(profile){
      const box=profileBox(this.view.width,this.view.height);
      this.inspect((x-box.x)/box.w,this.probe.v);
    }else{
      const hit=locate(this.kernel,this.view,x,y);
      if(hit)this.inspect(...hit);
    }
  }

  pan(dx,dy) {
    this.pose.dx=clamp(this.pose.dx+dx/this.view.width,-2,2);
    this.pose.dy=clamp(this.pose.dy+dy/this.view.height,-2,2);
  }

  zoom(factor,x=this.view.x,y=this.view.y) {
    const mag=clamp(this.pose.mag*factor,.48,5);
    const delta=1-mag/this.pose.mag;
    this.pan(delta*(x-this.view.x),delta*(y-this.view.y));
    this.pose.mag=mag;
  }

  async png() {
    if(this.lost)throw Error("Waiting for the graphics context to return.");
    const output=document.createElement("canvas");
    const ratio=3840/Math.max(this.canvas.clientWidth,this.canvas.clientHeight);
    try{
      this.paint(true,ratio);
      output.width=this.canvas.width;output.height=this.canvas.height;
      const ctx=output.getContext("2d");
      ctx.drawImage(this.canvas,0,0);
      ctx.drawImage(this.overlay,0,0);
    }finally{this.paint();}
    return new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(Error("PNG encoding failed."))));
  }
}
