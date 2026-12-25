import {viewpoint} from "./eye-view.js";
import {clamp,code} from "./geometry.js";
import {icon} from "./icons.js";

const sweep=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const mid=(a,b,t)=>a+(b-a)*t;
export function interpolate(a,b,progress){
  const u=clamp(progress,0,1),t=u*u*(3-2*u);
  return {...a,index:-1,x:mid(a.x,b.x,t),y:mid(a.y,b.y,t),height:mid(a.height,b.height,t),
    pitch:mid(a.pitch,b.pitch,t),yaw:a.yaw+sweep(a.yaw,b.yaw)*t};
}

// Convert both poses through the same registration as the active sheet.
// The list holds only camera coordinates. No frames are cached.
export function moves(scene,solo=false){
  const result=[];
  scene.doc.levels.forEach((l,i)=>{
    if(!l.visible||(solo&&i!==scene.doc.active))return;
    const local={floor:l,doc:{active:i},current:scene.parts[i]};
    (l.views??[]).forEach((v,index)=>{
      if(!v.end)return;
      const a=viewpoint(local,index),b=viewpoint(local,index,true);
      const metres=Math.hypot(a.x-b.x,a.y-b.y,a.height-b.height);
      const radians=Math.hypot(sweep(a.yaw,b.yaw),a.pitch-b.pitch);
      const seconds=clamp(Math.max(metres/1.35,radians/.4),2.7,24);
      result.push({a,b,name:v.name,level:i,index,length:Math.round(seconds*1000)+950});
    });
  });
  return result;
}
export class Walk{
  constructor(host){
    this.host=host;
    const {$}=host;
    $("walk-prev").onclick=()=>this.step(-1);
    $("walk-next").onclick=()=>this.step(1);
    $("walk-play").onclick=()=>this.playing?this.pause():this.play();
    $("walk-close").onclick=()=>{this.end();$("map").focus({preventScroll:true});};
    $("walk-seek").oninput=()=>{this.pause();this.seek(+$("walk-seek").value/1000);};
    this.frame=now=>{
      if(!this.playing)return;
      const delta=clamp(now-this.last,0,160);this.last=now;
      this.ms+=delta;
      const {length}=this.current;
      if(this.ms>=length){
        if(this.cursor<this.items.length-1)this.select(this.cursor+1);
        else{this.seek(1);this.pause();return;}
      }else this.seek(this.ms/length);
      this.request=requestAnimationFrame(this.frame);
    };
  }
  get current(){return this.items?.[this.cursor];}
  status(){
    if(!this.current)return null;
    return {name:this.current.name,playing:!!this.playing,step:this.cursor,total:this.items.length,
      progress:this.ms/this.current.length};
  }
  start(play=false){
    const {scene,state:s,$}=this.host;
    if(this.current)return;
    const items=moves(scene,s.solo);
    if(!items.length)return;
    this.host.stop();s.active=null;
    this.items=items;
    $("walk").hidden=false;
    const first=items.findIndex(t=>t.level===scene.doc.active&&t.index===s.eye.index);
    const level=items.findIndex(t=>t.level===scene.doc.active);
    this.select(first>=0?first:Math.max(0,level));
    this.pause();
    if(play&&!StudioUI.reduced)this.play();
  }
  select(i){
    this.cursor=i;
    const {scene,state:s,$,ports}=this.host,t=this.current;
    if(t.level!==scene.doc.active){scene.focus(t.level);ports.plan.fit();this.host.resetFilter();}
    s.eye={...t.a};ports.eye.fit();this.seek(0);
    this.host.sync();
    $("walk-prev").disabled=i===0;
    $("walk-next").disabled=i===this.items.length-1;
    $("walk-name").textContent=(i+1)+" / "+this.items.length+"   "+code(t.level)+"   "+t.name;
  }
  seek(progress){
    const t=this.current;
    if(!t)return;
    this.ms=progress*t.length;
    const {state:s,$}=this.host;
    s.eye=interpolate(t.a,t.b,(this.ms-380)/(t.length-950));
    $("walk-seek").value=Math.round(progress*1000);
    this.host.redraw();
  }
  step(n){
    if(!this.current)return;
    this.select(clamp(this.cursor+n,0,this.items.length-1));
    this.last=performance.now();
  }
  play(){
    if(this.playing||!this.current)return;
    if(this.ms>=this.current.length&&this.cursor===this.items.length-1)this.select(0);
    this.playing=true;this.button();this.last=performance.now();
    this.request=requestAnimationFrame(this.frame);
  }
  button(){
    const b=this.host.$("walk-play");
    b.title=this.playing?"Pause walkthrough":"Play walkthrough";
    b.setAttribute("aria-label",b.title);
    b.replaceChildren(icon(this.playing?"pause":"play"));
  }
  pause(){
    this.playing=false;cancelAnimationFrame(this.request);
    this.button();
  }
  end(){
    if(!this.current)return;
    this.pause();this.items=null;
    const {$}=this.host;
    $("walk").hidden=true;
    $("start-walk").setAttribute("aria-pressed","false");
    $("stops").value="-1";
  }
}
