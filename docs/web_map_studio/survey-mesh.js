import {GRID,position,spacing,heightAt} from "./survey.js";
import {TerrainMesh,terrainView} from "./terrain-mesh.js";
import {clamp} from "./cartography.js";
import {gestures,context,download,number} from "./atlas.js";

const $=id=>document.getElementById(id);
export class SurveyMesh {
  constructor(owner){
    this.owner=owner;this.dialog=$("terrain-dialog");
    this.base=$("terrain-plate");this.canvas=$("terrain-hit");this.surface=document.createElement("canvas");
    this.mesh=new TerrainMesh(this.base,()=>this.invalidate());
    gestures(this.canvas,this);
    const resize=new ResizeObserver(()=>this.invalidate());resize.observe(this.canvas);
    $("terrain-fit").onclick=()=>this.fit();
    $("model-in").onclick=()=>this.zoom(1.35);$("model-out").onclick=()=>this.zoom(1/1.35);
    $("terrain-pin").onclick=()=>{
      if(!this.point)return;
      this.dialog.close();owner.t=null;owner.hover=false;owner.pinTo(this.point);
      [owner.camera.x,owner.camera.y]=this.point;owner.camera.limit();owner.invalidate(true);
    };
    $("terrain-factor").oninput=e=>{this.gain=+e.target.value;this.invalidate();};
    $("terrain-drape").onchange=()=>this.drape();
    $("terrain-png").onclick=()=>{
      this.draw();
      const png=document.createElement("canvas");png.width=this.canvas.width;png.height=this.canvas.height;
      const c=png.getContext("2d");
      c.fillStyle="#060a0e";c.fillRect(0,0,png.width,png.height);
      c.drawImage(this.base,0,0);c.drawImage(this.canvas,0,0);
      const k=png.width/this.canvas.clientWidth;c.scale(k,k);c.fillStyle="#eaedf2";c.font="12px sans-serif";
      c.fillText($("terrain-place").textContent+" · "+$("terrain-metric").textContent+" · "+$("credit").textContent,16,23,this.canvas.clientWidth-32);
      png.toBlob(b=>{if(b)download("terrain-model.png",b);});
    };
    this.dialog.onclose=()=>{
      this.ready=false;this.grid=this.mesh.grid=null;
      this.surface.width=this.surface.height=1;
    };
  }
  open(){
    const s=this.owner,w=GRID.width,h=GRID.height;
    if(!this.mesh.gl){s.notify("3D terrain requires a browser with WebGL 2.",true);return;}
    if(!s.ready||!s.grid){s.notify("Load an elevation grid before opening 3D terrain.");return;}
    let min=Infinity,max=-Infinity;
    for(const v of s.grid)if(Number.isFinite(v)){min=Math.min(min,v);max=Math.max(max,v);}
    if(!Number.isFinite(max)||w<2||h<2){s.notify("No complete surface in this dataset.",true);return;}
    const zero=(min+max)*.5,cell=spacing(h/2)[0];
    this.grid={w,h,cell,z:s.grid.map(x=>x-zero),min:min-zero,max:max-zero,zero};
    this.point=s.probe.slice();
    const menu=$("terrain-drape");
    menu.replaceChildren();
    for(const [key,bitmap] of s.images){
      if(!bitmap||key==="bands")continue;
      const title=[...document.querySelectorAll("#field-panel option")].find(o=>o.value===key)?.textContent||key;
      menu.add(new Option(title,key));
    }
    if(s.overlay)menu.add(new Option(s.sources.photo.frame.aerial?"Aerial":"Orthophoto","overlay"));
    menu.value=s.onPhoto?"overlay":s.style;
    $("terrain-place").textContent=GRID.name||"Mount St. Helens";
    $("terrain-metric").textContent=number(cell,2)+" m at centre · "+(GRID.unit||"metres");
    this.ready=true;this.dialog.showModal();
    this.fit();this.drape();this.canvas.focus();
  }
  drape(){
    const {owner:s,grid:{w,h}}=this,k=$("terrain-drape").value;
    this.surface.width=w;this.surface.height=h;
    const c=this.surface.getContext("2d");
    const bitmap=s.images.get(k)||s.images.get(s.style);
    if(bitmap)c.drawImage(bitmap,0,0,w,h);
    if(k==="overlay")s.overlay(c);
    this.dirty=true;this.invalidate();
  }
  invalidate(){
    if(this.frame||!this.ready)return;
    this.frame=requestAnimationFrame(()=>{this.frame=null;if(this.ready&&this.canvas.clientWidth)this.draw();});
  }
  draw(){
    const {c,w,h,d}=context(this.canvas);
    if(this.pendingFit){
      const {screen}=terrainView(this.grid,w,h,this);
      const {w:cols,h:rows,z}=this.grid;
      const stride=Math.ceil(Math.sqrt(cols*rows/140000));
      let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
      for(let y=0;y<rows;y+=stride)for(let x=0;x<cols;x+=stride){
        const value=z[y*cols+x];if(!Number.isFinite(value))continue;
        const [u,v]=screen(x+.5,y+.5,value);
        l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
      }
      if(r>l&&b>t){
        this.scale=clamp(.92*Math.min(w/(r-l),h/(b-t)),.1,10);
        this.pan=[(w/2-(l+r)/2)*this.scale,(h*.55-(t+b)/2)*this.scale-h*.05];
      }
      this.pendingFit=false;
    }
    const view=this.view=terrainView(this.grid,w,h,this);
    this.mesh.draw(this.grid,view,this.surface,d,this.dirty);this.dirty=false;
    $("terrain-scale").textContent=this.gain.toFixed(2)+"×";
    const [x,y]=this.point;
    const value=this.owner.native?this.owner.native.sample(x,y):heightAt(this.owner.grid,x,y);
    const [lon,lat]=position(x,y);
    $("terrain-probe").textContent=lat.toFixed(6)+"°, "+lon.toFixed(6)+"°  ·  "+(value==null?"No data":number(value,2)+" m");
    $("terrain-pin").disabled=value==null;
    if(value!=null){
      const [u,v]=view.screen(x,y,value-this.grid.zero);
      c.fillStyle="#ff733c";c.strokeStyle="#090c0f";c.lineWidth=2;
      c.beginPath();c.arc(u,v,7,0,2*Math.PI);c.fill();c.stroke();
      c.fillStyle="#090c0f";c.fillRect(u-4,v-1,8,2);c.fillRect(u-1,v-4,2,8);
    }
  }
  fit(){
    this.tilted=true;this.pitch=38;this.yaw=12;this.scale=1;this.pendingFit=true;this.pan=[0,0];
    this.gain=1;$("terrain-factor").value=1;this.invalidate();
  }
  drag(dx,dy,_,e,pinch){
    if(e.shiftKey||pinch){this.pan[0]+=dx;this.pan[1]+=dy;}
    else{this.yaw=(this.yaw+dx*.28)%360;this.pitch=clamp(this.pitch-dy*.23,12,90);}
    this.invalidate();
  }
  zoom(k,x=this.view?.w/2,y=this.view?.h/2){
    if(!this.view)return;
    const next=clamp(this.scale*k,.3,26);
    this.pan[0]+=(x-this.view.cx)*(1-next/this.scale);
    this.pan[1]+=(y-this.view.cy)*(1-next/this.scale);
    this.scale=next;this.invalidate();
  }
  pick(x,y){
    const p=this.view?.hit(x,y);
    if(p){this.point=p;this.invalidate();}
  }
  key(e){
    if(e.key==="Enter"){this.pick(this.view.w/2,this.view.h/2);return true;}
    if(!e.key.startsWith("Arrow"))return false;
    this.drag(e.key==="ArrowRight"?30:e.key==="ArrowLeft"?-30:0,e.key==="ArrowDown"?30:e.key==="ArrowUp"?-30:0,null,e);
    return true;
  }
}
