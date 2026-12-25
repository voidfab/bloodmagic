// Shared PMTiles rendering with Map Atlas. The example is fetched as a
// complete archive. A site position is never used to build a network URL.
import {Camera,TilePool,openArchive} from "../web_map_studio/tile-source.js";
import {drawBase,scaleBar} from "../web_map_studio/sheet-paint.js";
import {gestures,context,mono} from "../web_map_studio/atlas.js";
import {clamp} from "./geometry.js";
import {planPoints} from "./site-data.js";

const cap=85.0511287798066;
export const sample={lon:-122.34108,lat:47.60546,bearing:270};
const world={bounds:[-180,-cap,180,cap],center:[sample.lon,sample.lat,17.4],minZoom:3,maxZoom:20};
const radians=Math.PI/180;
const cyan="#a8e4f8",orange="#ff763f",dark="#081115";
function pixel(cam,p){
  const q=cam.screen(p);
  q[0]-=cam.scale*Math.round((q[0]-cam.w/2)/cam.scale);
  return q;
}
export async function loadMap(file,signal){
  if(!file){
    const url=new URL("../web_map_studio/data/streets/seattle.pmtiles?placement=1",import.meta.url);
    const r=await fetch(url,{signal,credentials:"omit"});
    if(r.status!==200)throw Error("Seattle map unavailable. Try a local archive or the grid.");
    file=await r.blob();
  }
  return openArchive(file,signal);
}

export class SiteMap{
  constructor(base,overlay,onEdit,onStatus){
    this.ready=true;this.base=base;this.overlay=overlay;this.onEdit=onEdit;this.onStatus=onStatus;
    this.cam=new Camera(world);
    this.cam.maxZoom=24;
    this.cam.resize(base.clientWidth,base.clientHeight);
    this.observer=new ResizeObserver(()=>this.refresh());
    this.observer.observe(overlay);gestures(overlay,this);
    this.refresh();
  }
  close(){
    this.ready=false;this.pool?.close();this.observer.disconnect();
    cancelAnimationFrame(this.frame);
  }
  use(archive){
    this.pool?.close();
    this.archive=archive;
    this.pool=archive?new TilePool(archive,()=>{this.key=null;this.refresh();},48*1024*1024):null;
    this.tileCam=archive?new Camera(archive.h):null;
    this.key=null;
    this.refresh();
  }
  refresh(){
    if(!this.ready||this.frame)return;
    this.frame=requestAnimationFrame(()=>{this.frame=0;this.paint();});
  }
  background(w,h){
    const {cam,tileCam,pool,archive}=this;
    const key=[w,h,cam.x,cam.y,cam.zoom,window.devicePixelRatio].join("/");
    if(key===this.key)return;
    this.key=key;
    let tiles=[];
    if(pool){
      Object.assign(tileCam,{x:cam.x,y:cam.y,zoom:cam.zoom,w,h});
      if(cam.zoom>=archive.h.minZoom-1)tiles=tileCam.visible();
      pool.request(tiles);
    }
    const {c}=context(this.base);
    const view={theme:"graphite",zoom:cam.zoom,ocean:!!archive?.meta.bm_ocean,
      roads:true,buildings:true,places:true,limits:false,paths:false,
      obstacles:[{x:w/2,y:h/2,a:95,b:100}],hiddenNames:new Set()};
    drawBase(c,w,h,tileCam||cam,tiles,pool,view);
    const rows=tiles.map(t=>pool.cache.get(t.key));
    const loading=rows.some(r=>!r),failed=rows.find(r=>r?.error);
    const grid=!tiles.length||rows.every(r=>r?.missing);
    this.onStatus(!pool?"Grid":loading?"Loading tiles…":failed?"Tile error":grid?"Grid · outside tile coverage":"Z "+cam.zoom.toFixed(2),!!failed,loading);
  }
  set(scene,pos,path){
    this.site=pos;
    this.selected=path?.id;
    this.paths=[];this.features=[];this.framePoints=[];
    if(pos&&scene.floor.calibrated){
      // Project the active sheet in a single batch, including column centres.
      let points=[];
      for(const line of scene.current.paths){
        if(line.role==="guide"&&line.id!==this.selected)continue;
        this.paths.push({line,offset:points.length});
        for(const p of line.points)points.push(p);
      }
      this.features=planPoints(scene.kernel,points,pos);
      this.framePoints=this.features;
    }
    this.refresh();
  }
  fit(){
    if(!this.site)return this.coverage();
    const {lon,lat}=this.site;
    this.cam.set([lon,lat],18.4);
    if(this.framePoints.length>1&&this.framePoints.every(p=>Math.abs(p[0]-lon)<180&&Math.abs(p[1])<=cap)){
      this.cam.fit(this.framePoints,Math.max(44,Math.min(this.cam.w,this.cam.h)*.23));
      this.cam.zoom=Math.min(this.cam.zoom,21);
    }
    this.refresh();
  }
  coverage(){
    if(this.archive){
      const [w,s,e,n]=this.archive.h.bounds;
      this.cam.fit([[w,s],[e,n]],22);
    }else this.cam.set(world.center,world.center[2]);
    this.refresh();
  }
  zoom(factor,x,y){this.cam.magnify(factor,x,y);this.refresh();}
  key(e){
    const d={ArrowUp:[0,30],ArrowDown:[0,-30],ArrowLeft:[30,0],ArrowRight:[-30,0]}[e.key];
    if(d){this.cam.pan(...d);this.refresh();}
    return !!d;
  }
  start(x,y,e){
    const r=e.pointerType==="touch"?26:15;
    const hit=p=>p&&Math.hypot(p[0]-x,p[1]-y)<=r;
    this.dragging=hit(this.handle)?"turn":hit(this.origin)?"move":"pan";
  }
  drag(dx,dy,[x,y],e,pinch){
    if(pinch)this.dragging="pan";
    if(this.dragging==="turn"&&this.origin){
      const a=Math.atan2(x-this.origin[0],this.origin[1]-y)/radians;
      this.onEdit({bearing:Math.round((a+360)*100)/100%360});
    }else if(this.dragging==="move"&&this.origin)this.place(x,y);
    else {this.cam.pan(dx,dy);this.refresh();}
  }
  end(){this.dragging=null;}
  place(x,y){
    let [lon,lat]=this.cam.coordinate(x,y);
    lon=((lon+540)%360)-180;
    this.onEdit({lon,lat:clamp(lat,-cap,cap)});
  }
  pick(x,y){
    if(this.dragging==="pan")this.place(x,y);
  }
  paint(){
    const {c,w,h}=context(this.overlay);
    if(!w||!h)return;
    const cam=this.cam;
    cam.resize(w,h);this.background(w,h);
    this.origin=null;this.handle=null;
    if(this.site){
      const pos=this.site;
      this.origin=pixel(cam,[pos.lon,pos.lat]);
      renderSite(c,this);
      const [x,y]=this.origin;
      const rad=pos.bearing*radians,len=clamp(Math.min(w,h)*.31,59,180);
      this.handle=[x+len*Math.sin(rad),y-len*Math.cos(rad)];
      indicator(c,this.origin,this.handle);
    }
    north(c,w-34,38);
    scaleBar(c,cam,w,h);
  }
}

function renderSite(c,{paths,features,cam,selected}){
  const fine=new Path2D(),picked=new Path2D(),marks=new Path2D();
  let fill=false;
  for(const {line,offset} of paths){
    const active=line.id===selected;
    const shape=active?picked:fine;
    let first;
    for(let i=0;i<line.points.length;i++){
      const [x,y]=pixel(cam,features[offset+i]);
      if(!i)first=[x,y];
      if(line.role==="post"||line.points.length===1){
        shape.rect(x-2,y-2,4,4);
      }else if(!i)shape.moveTo(x,y);
      else shape.lineTo(x,y);
      if(active&&line.points.length<100)marks.rect(x-2.5,y-2.5,5,5);
      if(active&&i>2&&i===line.points.length-1&&Math.hypot(x-first[0],y-first[1])<.01)fill=true;
    }
  }
  c.save();c.lineJoin="round";c.lineCap="round";
  c.strokeStyle="#061114b0";c.lineWidth=3.5;c.stroke(fine);
  c.strokeStyle=cyan;c.lineWidth=1.15;c.stroke(fine);
  if(fill){c.fillStyle="#ff713d50";c.fill(picked,"evenodd");}
  c.lineWidth=5;c.strokeStyle="#0c0e11";c.stroke(picked);
  c.strokeStyle=orange;c.lineWidth=2.4;c.stroke(picked);
  c.lineWidth=2;c.strokeStyle=dark;c.stroke(marks);
  c.fillStyle="#ffd3ac";c.fill(marks);c.restore();
}

function indicator(c,[x,y],[u,v]){
  c.save();
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.lineWidth=3;c.strokeStyle="#090d10ce";c.stroke();
  c.setLineDash([4,4]);c.strokeStyle="#fff1c6";c.lineWidth=1.6;c.stroke();
  c.setLineDash([]);
  c.fillStyle=dark;c.strokeStyle="#f4eacf";c.lineWidth=1.5;
  c.fillRect(x-8,y-8,16,16);c.strokeRect(x-8,y-8,16,16);
  c.beginPath();c.moveTo(x-14,y);c.lineTo(x+14,y);c.moveTo(x,y-14);c.lineTo(x,y+14);c.stroke();
  c.beginPath();c.arc(u,v,13,0,Math.PI*2);c.fill();c.stroke();
  c.fillStyle="#f9e8b9";c.font="11px "+mono;c.textAlign="center";c.textBaseline="middle";c.fillText("+Y",u,v);
  c.restore();
}

function north(c,x,y){
  c.save();c.translate(x,y);c.fillStyle="#0c1013d8";c.fillRect(-15,-22,30,51);
  c.font="11px "+mono;c.textAlign="center";c.fillStyle="#edf3f6";c.fillText("N",0,-7);
  c.beginPath();c.moveTo(0,-4);c.lineTo(-7,22);c.lineTo(0,17);c.lineTo(7,22);c.closePath();c.fill();
  c.restore();
}
