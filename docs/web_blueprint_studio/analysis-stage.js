import {context,gestures} from "../web_map_studio/atlas.js";
import {sampleMesh,node,clearsGround} from "../web_map_studio/terrain-analysis.js";
import {withinRing} from "../web_map_studio/survey-area.js";
import {AnalysisPlot,terrainPick} from "./analysis-plot.js";
import {chartFrame,profile,station} from "./analysis-section.js";
import {fmt,val} from "./analysis-ui.js";
import {clamp,distance} from "./geometry.js";
import {rad} from "./render.js";
import {icon} from "./icons.js";

export class AnalysisStage{
  constructor(ui){
    this.ui=ui;
    const {$,g,scene}=ui;
    const map=$("map"),strip=$("profile");
    this.plot=new AnalysisPlot(scene,g,ui.survey.analysisGround);
    this.observer=new ResizeObserver(()=>this.draw());
    this.observer.observe(map);this.observer.observe(strip);
    const fit=()=>{this.plot.reset();this.draw();};
    const zoom=(factor,x,y)=>{
      const v=this.plot.v;
      v.magnify(clamp(v.zoom*factor,.45,36)/v.zoom,x,y);
      this.draw();
    };
    const drag=(dx,dy,pan=false)=>{
      if(!ui.s.model||pan)this.plot.v.pan(dx,dy);
      else{
        const t=this.plot.tilt;
        t.az+=dx*.006;t.el=clamp(t.el+dy*.005,rad(6),rad(88));
      }
      this.draw();
    };
    gestures(map,{
      get ready(){return !!ui.data&&!ui.loading;},
      interrupt:()=>this.stop(),zoom,fit,
      drag:(x,y,p,e,pinch)=>drag(x,y,pinch||e.shiftKey),
      pick:(x,y)=>this.pick(x,y),hover:(x,y)=>this.hover(x,y),leave:()=>this.clear(),
      key:e=>{
        const step={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
        if(!step)return false;
        drag(...step,e.shiftKey);return true;
      }
    });
    $("fit").onclick=fit;
    $("in").onclick=()=>zoom(1.35);
    $("out").onclick=()=>zoom(1/1.35);
    $("spin").onclick=()=>this.spinning?this.stop():this.spin();
    strip.onpointermove=strip.onpointerdown=e=>this.seek(chartFrame(strip.clientWidth).fraction(e.offsetX));
    strip.onpointerleave=strip.onblur=()=>this.clear();
    strip.onkeydown=e=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
      e.preventDefault();
      const delta=(e.shiftKey ? .1 : .01)*(e.key==="ArrowLeft"?-1:1);
      this.seek(e.key==="Home"?0:e.key==="End"?1:clamp((this.cursor??.5)+delta,0,1));
    };
    this.pause=()=>{if(document.hidden||StudioUI.reduced)this.stop();};
    document.addEventListener("visibilitychange",this.pause);
    window.addEventListener("studio-motion",this.pause);
  }
  spin(){
    if(!this.ui.s.model)return;
    this.spinning=true;
    const b=this.ui.$("spin");
    b.replaceChildren(icon("pause"));b.setAttribute("aria-pressed","true");
    let last=performance.now();
    const tick=now=>{
      if(!this.spinning)return;
      this.plot.tilt.az+=Math.min(80,now-last)*.00023;
      last=now;
      this.paint();this.rot=requestAnimationFrame(tick);
    };
    this.clear();this.rot=requestAnimationFrame(tick);
  }
  stop(){
    if(!this.spinning)return;
    this.spinning=false;cancelAnimationFrame(this.rot);
    const b=this.ui.$("spin");
    if(b){b.replaceChildren(icon("play"));b.setAttribute("aria-pressed","false");}
  }
  pick(x,y){
    const {ui,plot}=this;
    const {g,s}=ui;
    if(s.tool==="clearance"&&!ui.draft&&!ui.picking){
      let selected=null,best=12;
      for(const [p,d] of plot.frame?.supports??[]){
        const r=distance(p,[x,y]);
        if(r<best){selected=d.tag;best=r;}
      }
      if(selected){ui.selectSupport(selected);return;}
    }
    const xy=terrainPick(g,plot.frame,x,y,s.model);
    if(!xy)return ui.problem("Pick a point inside the terrain grid.");
    if(ui.draft){ui.corner(xy);return;}
    const end=ui.picking??"b";
    ui.endpoint(end,xy);
  }
  hover(x,y){
    const {ui,plot}=this;
    if(!ui.data)return;
    const p=terrainPick(ui.g,plot.frame,x,y,ui.s.model);
    if(!p){this.clear();return;}
    this.probe(p);
  }
  probe(xy,row=null){
    const {ui}=this,{s,g,data,$}=ui;
    const z=sampleMesh(g,xy);
    const v=sampleMesh(g,xy,data.values);
    const [x,y]=node(g,xy),k=Math.round(y)*g.w+Math.round(x);
    const prefix=row?fmt(row.distance,1)+" m":"X "+fmt(xy[0])+"   Y "+fmt(xy[1]);
    const field=()=>{
      if(s.tool==="viewshed"){
        if(row)return "Line gap "+val(row.value," m");
        if(data.outside?.[k])return "Outside camera frame";
        const gap=data.values[k];
        if(!Number.isFinite(gap))return "Unknown ray";
        return (clearsGround(gap)?"Visible":"Blocked")+" · min gap "+val(gap," m",Math.abs(gap)<.1?3:2);
      }
      if(data.rings&&!data.rings.some(r=>withinRing(r,xy)))return "Outside measurement area";
      if(v==null)return "No measurement";
      if(s.tool==="slope"){
        const az=data.aspect[k];
        return fmt(v,1)+"° · "+fmt(Math.tan(rad(v))*100,1)+"%"+
          (Number.isFinite(az)?" · "+fmt(az,1)+"° true":v===0?" · Flat":"");
      }
      return (s.tool==="clearance"?"Margin ":"Δ ")+val(v," m");
    };
    $("read").textContent=prefix+"   /   "+(z==null?"No ground":fmt(g.zero+z)+" m   /   "+field());
    if(z!=null&&this.plot.frame){
      const [u,v]=this.plot.frame.screen(...xy,z);
      const marker=$("marker");marker.hidden=false;marker.style.left=u+"px";marker.style.top=v+"px";
    }else $("marker").hidden=true;
  }
  seek(t){
    if(!this.ui.data)return;
    this.stop();this.cursor=t;
    const p=station(this.ui.data.rows,t);this.probe(p.xy,p);this.strip();
  }
  clear(){
    const {ui}=this,{$,s}=ui;
    if(!$("map"))return;
    $("marker").hidden=true;
    if(this.cursor!=null){this.cursor=null;this.strip();}
    $("read").textContent=ui.draft?"Click to add corners":ui.picking?"Click terrain to place "+ui.picking.toUpperCase():
      (s.model?"Drag to orbit":"Drag to pan")+(s.tool==="clearance"?" · Click a mount to inspect":" · Click to move B");
  }
  strip(){
    const {data,g,s,$}=this.ui;
    if(!data)return;
    const {c,w,h}=context($("profile"));
    profile(c,w,h,g,data,s,this.cursor);
  }
  paint(){
    const {data,s,$,draft}=this.ui;
    if(!data)return;
    const {c,w,h}=context($("map"));
    if(w>0&&h>0)this.plot.draw(c,w,h,data,s,draft);
  }
  draw(){
    if(this.raf)return;
    this.raf=requestAnimationFrame(()=>{this.raf=0;this.clear();this.paint();this.strip();});
  }
  dispose(){
    this.stop();this.observer.disconnect();cancelAnimationFrame(this.raf);
    this.plot.dispose();
    document.removeEventListener("visibilitychange",this.pause);
    window.removeEventListener("studio-motion",this.pause);
  }
}
