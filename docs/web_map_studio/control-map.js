import {SAMPLE, pixel, position} from "./survey.js";
import {resizeCanvas} from "./profile.js";
import {frameTransform,modelNames,displayGrid} from "./reference.js";
import {drawGrid} from "./cartography.js";
import {contours,ramp} from "./terrain.js";
import {mapGestures} from "./gestures.js";
import {sign} from "./control-plots.js";

const $=id=>document.getElementById("control-"+id);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const cool=["#193652","#296274","#72a6a1","#d0c9a5","#cc8056","#943b29"];
const blue=["#132636","#1f4564","#337d91","#76b1a7","#c2c694","#f7ddbc"];
const font='11px "JetBrains Mono",monospace';
const locations=[
  [-122.1944,46.1912,"Mount St. Helens"],[-122.127,46.258,"Spirit Lake"],
  [-122.1887,46.272,"Johnston Ridge"],[-122.292,46.267,"Coldwater Lake"]
];

// A list can cover a few metres or span multiple UTM zones. Fit in
// the same projected space used for drawing and picking markers.
export function observationBounds(points){
  let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity;
  for(const p of points){
    if(!Number.isFinite(p.lon)||!Number.isFinite(p.lat)||Math.abs(p.lat)>85.05112878)continue;
    const [x,y]=pixel(p.lon,p.lat,SAMPLE);
    west=Math.min(west,x);east=Math.max(east,x);north=Math.min(north,y);south=Math.max(south,y);
  }
  return west<=east?[west,north,east,south]:null;
}

function imageBounds(f){
  const left=(f.left-SAMPLE.left)/SAMPLE.step,top=(SAMPLE.top-f.top)/SAMPLE.step;
  return [left,top,left+f.width*f.step/SAMPLE.step,top+f.height*f.step/SAMPLE.step];
}

export class ControlViewport {
  constructor(){
    this.w=this.h=0;
    this.x=1024;this.y=768;this.scale=1;
  }
  resize(w,h){
    const first=!this.w;
    this.w=w;this.h=h;
    this.fit=Math.max(w/SAMPLE.width,h/SAMPLE.height);
    if(first || this.initial)this.home();
  }
  fitBounds([left,top,right,bottom]){
    const head=Math.min(this.h*.21,95),foot=Math.min(this.h*.32,this.w<=710?126:96);
    const width=Math.max(this.w*.62,this.w-134),height=this.h-head-foot;
    const single=right===left && top===bottom;
    this.scale=single?this.fit*10:Math.min(this.fit*128,width/(right-left),height/(bottom-top));
    this.x=(left+right)*.5;
    this.y=(top+bottom)*.5+(foot-head)*.5/this.scale;
    this.initial=false;
    this.limit();
  }
  home(){
    if(this.extent && this.w && this.h){
      this.fitBounds(this.extent);
      this.minScale=Math.min(this.scale,this.fit/12);
      this.initial=true;
      return;
    }
    this.initial=true;
    this.scale=this.fit;
    this.minScale=this.fit/12;
    this.x=this.w<670?860:1024;
    // Keep FEMAWA_02 visible above the cone on a wide display.
    this.y=this.h?Math.min(768,330+(this.h/2-65)/this.scale):768;
  }
  pan(dx,dy){
    this.initial=false;
    this.x-=dx/this.scale;this.y-=dy/this.scale;
    this.limit();
  }
  zoom(r,x=this.w/2,y=this.h/2){
    const [a,b]=this.world(x,y);
    this.scale=clamp(this.scale*r,this.minScale,this.fit*512);
    const [c,d]=this.world(x,y);
    this.x+=a-c;this.y+=b-d;
    this.initial=false;this.limit();
  }
  limit(){
    [this.x,this.y]=this.bound(this.x,this.y);
  }
  world(x,y){return [this.x+(x-this.w/2)/this.scale,this.y+(y-this.h/2)/this.scale];}
  screen(x,y){return [this.w/2+(x-this.x)*this.scale,this.h/2+(y-this.y)*this.scale];}
  at(lon,lat){return this.screen(...pixel(lon,lat,SAMPLE));}
  coords(x,y){return position(...this.world(x,y),SAMPLE);}
  onMap(x,y){const [lon,lat]=position(x,y,SAMPLE);return Math.abs(lon)<=180 && Math.abs(lat)<=85.051129;}
  bound(x,y){
    const [lon,lat]=position(x,y,SAMPLE);
    return pixel(clamp(lon,-180,180),clamp(lat,-85,85),SAMPLE);
  }
  within(x,y,pad=0){return x>=pad && x<=this.w-pad && y>=pad && y<=this.h-pad;}
  focus(point){
    if(!point || Math.abs(point.lat)>85)return;
    if(this.within(...this.at(point.lon,point.lat),Math.min(this.h*.16,52)))return;
    const target=pixel(point.lon,point.lat,SAMPLE);
    if(!this.extent && target[0]>450 && target[0]<1480 && target[1]>290 && target[1]<1190){
      this.home();
      if(this.within(...this.at(point.lon,point.lat),28))return;
    }
    [this.x,this.y]=target;
    this.initial=false;
  }
}

// Raster samples refer to NAD83(2011) at 2010.00. Only the contextual
// map uses a zero-height frame conversion. Station results use input h.
function gridValue(wasm,models,mode,model,lon,lat){
  const p=frameTransform(wasm,lon,lat,0,2010,9754,6319);
  if(!p)return null;
  const read=id=>models[id]?.sample(p.lon,p.lat);
  if(mode==="model")return read(model)??null;
  const old=read("geoid12b"),now=read("geoid18");
  return Number.isFinite(old)&&Number.isFinite(now)?(old-now)*100:null;
}

function shade(view,sample,change){
  const w=Math.ceil(view.w/10)+1,h=Math.ceil(view.h/10)+1;
  const dx=view.w/(w-1),dy=view.h/(h-1);
  const values=new Float32Array(w*h);
  let lo=Infinity,hi=-Infinity;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=sample(...view.coords(x*dx,y*dy));
    if(v!==null){lo=Math.min(lo,v);hi=Math.max(hi,v);}
    values[y*w+x]=v??NaN;
  }
  if(!Number.isFinite(lo))return null;
  const step=[.1,.2,.25,.5,1,2,5,10,20,50,100,200,500,1000,2000,5000].find(v=>v>=(hi-lo)/(change?11:8))??10000;
  lo=Math.floor(lo/step)*step;hi=Math.max(lo+step,Math.ceil(hi/step)*step);
  const colors=change?cool:blue,lut=ramp(colors);
  const image=new ImageData(w,h);
  for(let i=0;i<values.length;i++){
    if(!Number.isFinite(values[i]))continue;
    const offset=4*clamp(Math.round(255*(values[i]-lo)/(hi-lo)),0,255);
    image.data.set(lut.subarray(offset,offset+4),i*4);
  }
  const canvas=new OffscreenCanvas(w,h);
  canvas.getContext("2d").putImageData(image,0,0);
  const lines=contours(values,step,w,h,1);
  return {canvas,dx,dy,lines,lo,hi,colors,step};
}

function label(c,caption,x,y,active=false){
  const pad=7,w=Math.ceil(c.measureText(caption).width)+pad*2;
  c.fillStyle=active?"#fa743f":"#0a1118d8";c.fillRect(x,y-11,w,22);
  c.fillStyle=active?"#111316":"#f0f2f0";c.fillText(caption,x+pad,y+4);
  return w;
}
function isolines(c,layer,v){
  const {dx,dy,lines,step}=layer;
  const used=[];
  c.save();c.font=font;
  for(const {level,segments:s} of lines){
    const major=Math.round(level/step)%2===0;
    c.lineWidth=major?1.15:.75;
    c.strokeStyle=major?"#121b1d9c":"#121b1d6b";
    c.beginPath();
    for(let i=0;i<s.length;i+=4){
      c.moveTo((s[i]-.5)*dx,(s[i+1]-.5)*dy);
      c.lineTo((s[i+2]-.5)*dx,(s[i+3]-.5)*dy);
    }
    c.stroke();
    if(!major || s.length<68 || v.w<450)continue;
    for(let i=Math.floor(s.length/8)*4;i<s.length;i+=20){
      const x=(s[i]-.5)*dx,y=(s[i+1]-.5)*dy;
      if(!v.within(x,y,85)||used.some(([a,b])=>Math.hypot(x-a,y-b)<140))continue;
      used.push([x,y]);
      const caption=level.toFixed(Number.isInteger(step)?0:Number.isInteger(step*10)?1:2).replace("-","−");
      c.textAlign="center";c.fillStyle="#171f24bb";
      const length=c.measureText(caption).width+9;
      c.fillRect(x-length/2,y-8,length,16);
      c.fillStyle="#f2f2ef";c.fillText(caption,x,y+3);
      break;
    }
  }
  c.restore();
}

export class ControlMap {
  constructor(survey,onChoose,redraw){
    this.survey=survey;
    this.wasm=survey.wasm;this.module=survey.module;
    this.camera=new ControlViewport();this.grid=true;this.markers=[];
    this.layer="change";this.model="geoid12b";this.models={};
    this.choose=at=>{
      const [x,y]=this.camera.screen(...at);
      let best=23,index=-1;
      for(const m of this.markers){
        const [a,b]=this.camera.at(m.lon,m.lat),d=Math.hypot(a-x,b-y);
        if(d<best){best=d;index=m.index;}
      }
      if(index>=0)onChoose(index);
    };
    mapGestures(this,$("map"));
    $("in").onclick=()=>{this.camera.zoom(1.6);this.invalidate(true);};
    $("out").onclick=()=>{this.camera.zoom(1/1.6);this.invalidate(true);};
    $("lines").onclick=()=>{
      $("lines").setAttribute("aria-pressed",String($("lines").getAttribute("aria-pressed")!=="true"));
      this.invalidate(true);
    };
    $("home").onclick=()=>{this.camera.home();this.invalidate(true);};
    for(const b of document.querySelectorAll("[data-geoid]"))b.onclick=()=>this.setLayer(b.dataset.geoid);
    new ResizeObserver(()=>{if(this.active){this.invalidate(true);redraw();}}).observe(document.getElementById("control"));
  }
  setList(points,registration){
    this.listGrid=registration;
    this.camera.extent=observationBounds(points);
    const fit=this.camera.extent?"Fit observations":"View survey area";
    $("home").title=fit;
    $("home").setAttribute("aria-label",fit);
  }
  // Borrow the same registered bitmap as the field view. The field
  // owns it, including when the user replaces a layer.
  get photo(){
    const {current,photo}=this.survey.sources;
    return photo || (current.image?current:null);
  }
  syncLayers(){
    const data=this.photo;
    $("ortho").hidden=!data;
    if(!data && this.layer==="orthophoto")this.setLayer("change");
  }
  setLayer(name){
    if(name==="orthophoto"){
      const data=this.photo;
      if(!data)return;
      const v=this.camera,bounds=imageBounds(data.frame);
      const [x,y]=v.screen(bounds[0],bounds[1]),[r,b]=v.screen(bounds[2],bounds[3]);
      if(x>v.w || r<0 || y>v.h || b<0 || (r-x<v.w*.28 && b-y<v.h*.28))v.fitBounds(bounds);
    }
    this.layer=name;
    for(const b of document.querySelectorAll("[data-geoid]"))b.setAttribute("aria-pressed",String(name===b.dataset.geoid));
    this.invalidate(true);
  }
  loadTerrain(){
    if(this.worker||this.image)return;
    const worker=new Worker(new URL("./terrain-worker.js",import.meta.url),{type:"module"});
    this.worker=worker;
    const finish=image=>{
      this.image=image;this.worker=null;
      worker.terminate();this.invalidate(true);
    };
    worker.onmessage=({data})=>{if(data.key!=="heights")finish(data.image||null);};
    worker.onerror=()=>finish(null);
    worker.postMessage({key:"slate",module:this.module,options:{style:"slate",azimuth:312,altitude:38,gain:1.55}});
  }
  update(result,markers,model,models,center=false){
    this.solution=result;
    this.markers=markers;
    this.cursor=null;
    if(model!==this.model || models!==this.models)this.baseDirty=true;
    this.model=model;this.models=models;
    if(center && result?.map){
      this.camera.focus(result.map);this.baseDirty=true;
    }
    this.invalidate();
  }
  invalidate(base=false){
    if(base)this.baseDirty=true;
    if(!this.active || this.waiting)return;
    this.waiting=true;
    requestAnimationFrame(()=>{
      this.waiting=false;
      if(!this.active)return;
      const canvas=resizeCanvas($("map"));
      if(!canvas)return;
      this.camera.resize(canvas.w,canvas.h);
      if(this.baseDirty)this.background();
      this.foreground(canvas.ctx);
    });
  }
  sample(lon,lat){
    return this.themed?gridValue(this.wasm,this.models,this.layer,this.model,lon,lat):null;
  }
  get themed(){return this.layer==="model" || this.layer==="change";}
  background(){
    this.baseDirty=false;
    const canvas=resizeCanvas($("base"));
    if(!canvas)return;
    const {ctx:c,w,h}=canvas,v=this.camera;
    const change=this.layer==="change",show=this.themed;
    const layer=show?shade(v,(lon,lat)=>this.sample(lon,lat),change):null;
    const [x,y]=v.screen(0,0),W=SAMPLE.width*v.scale,H=SAMPLE.height*v.scale;
    const inside=x<w && y<h && x+W>0 && y+H>0;
    c.fillStyle="#131d24";c.fillRect(0,0,w,h);
    $("key").textContent=change?"Δ NAVD88 · cm":show?modelNames[this.model]+" · N (m)":"Terrain";
    if(layer){
      c.drawImage(layer.canvas,-layer.dx/2,-layer.dy/2,w+layer.dx,h+layer.dy);
      $("scale").style.background="linear-gradient(to right,"+layer.colors.join(",")+")";
      $("ticks").replaceChildren(...[layer.lo,(layer.hi+layer.lo)/2,layer.hi].map(n=>{
        const el=document.createElement("span");el.textContent=sign(n,change && n*10===Math.round(n*10)?1:2);return el;
      }));
    }
    $("legend").hidden=!layer;
    const ortho=this.layer==="orthophoto";
    const {sources,images}=this.survey;
    const local=ortho?this.photo:sources.current;
    const tile=ortho?local?.image:local?.values && (images.get("slate")||images.get("terrain")||images.get("hillshade"));
    let detail=false;
    if(this.image && inside){
      c.save();
      // Keep the surrounding regional relief subdued when the 1 m
      // survey or a higher-resolution ortho is the visual reference.
      if(layer)c.globalCompositeOperation="luminosity";
      if(ortho)c.globalAlpha=.16;
      else if(layer)c.globalAlpha=Math.min(.68,1.65/v.scale);
      else if(tile)c.globalAlpha=.25;
      c.drawImage(this.image,x,y,W,H);
      c.restore();
    }
    if(tile?.width && (ortho || local.frame.custom)){
      const [a,b,d,e]=imageBounds(local.frame);
      const [u,t]=v.screen(a,b),[r,s]=v.screen(d,e);
      if(u<w && t<h && r>0 && s>0){
        c.save();
        // Do not infer observation heights from display pixels.
        if(layer){c.globalCompositeOperation="luminosity";c.globalAlpha=.82;}
        c.drawImage(tile,u,t,r-u,s-t);
        c.restore();
        detail=ortho || r-u>Math.min(w,h)*.25;
      }
    }
    if(!detail && (!inside || !this.image)){
      c.strokeStyle="#a1c0d325";c.lineWidth=1;c.beginPath();
      for(let i=x%100;i<w;i+=100){c.moveTo(i,0);c.lineTo(i,h);}
      for(let i=y%100;i<h;i+=100){c.moveTo(0,i);c.lineTo(w,i);}
      c.stroke();
    }
    if(layer)isolines(c,layer,v);
    const registration=this.listGrid || sources.current.frame.registration;
    $("lines").hidden=!registration;
    this.zone=registration && $("lines").getAttribute("aria-pressed")==="true" &&
      drawGrid(c,v,displayGrid(this.survey.proj,registration),SAMPLE,false);
    const [lon,lat]=v.coords(w/2,h/2);
    const metres=SAMPLE.step*Math.cos(lat*Math.PI/180)/v.scale;
    const max=metres*Math.min(w*.21,122),base=10**Math.floor(Math.log10(max));
    const length=base*(max/base>=5?5:max/base>=2?2:1);
    $("distance").style.width=length/metres+"px";
    $("distance").textContent=length>=1000?(length/1000)+" km":length+" m";
    const coord=Math.abs(lat).toFixed(4)+"°"+(lat<0?"S":"N")+"  "+Math.abs(lon).toFixed(4)+"°"+(lon<0?"W":"E");
    let place=inside?"Mount St. Helens":"Survey area";
    let area=inside?"Washington · UTM 10N":coord;
    this.credit=inside?"USGS 3DEP":"";
    if(detail){
      if(local.frame.rim || local.frame.aerial){
        place="Crater rim";
        area=ortho?"USDA NAIP · UTM 10N":"USGS 3DEP · 1 m";
        if(ortho)this.credit="USDA NAIP";
      }else{
        place=ortho?"Local imagery":"Local terrain";
        area=coord;
        this.credit=place;
      }
    }
    $("place").textContent=place;
    $("area").textContent=this.zone?"EPSG:"+this.zone+" · "+registration.epoch.toFixed(2):area;
    $("credit").textContent=[this.credit,"NOAA NGS"].filter(Boolean).join(" · ");
    let msg="";
    if(show && !layer)msg="Outside loaded geoid coverage";
    else if(ortho && !detail)msg="Outside image footprint";
    else if(!detail && !show && !inside)msg="No terrain in this area";
    else if(!detail && inside && !this.image)msg=this.worker?"Loading terrain…":"Terrain unavailable";
    $("notice").textContent=msg;$("notice").hidden=!msg;
  }
  png(){
    const base=$("base"),map=$("map"),width=map.width;
    const scale=width/this.camera.w,height=map.height;
    const canvas=document.createElement("canvas");
    const legend=!$("legend").hidden;
    canvas.width=width;canvas.height=height+Math.round(scale*(legend?104:64));
    const c=canvas.getContext("2d");
    c.drawImage(base,0,0);c.drawImage(map,0,0);
    c.translate(0,height);c.scale(scale,scale);
    const w=this.camera.w;
    c.fillStyle="#0d1012";c.fillRect(0,0,w,105);
    c.font=font;c.fillStyle="#f1f1ea";
    c.fillText($("place").textContent+" · "+$("area").textContent,14,20,w-28);
    if(legend){
      c.fillText($("key").textContent,14,45);
      const gradient=c.createLinearGradient(0,0,w-28,0);
      const colors=this.layer==="change"?cool:blue;
      colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
      c.fillStyle=gradient;c.fillRect(14,54,w-28,5);c.fillStyle="#e8ecee";
      [...$("ticks").children].forEach((el,i)=>{
        c.textAlign=["left","center","right"][i];
        c.fillText(el.textContent,14+(w-28)*i/2,75);
      });
    }
    c.textAlign="left";c.fillStyle="#a5aeb2";
    const labels={change:"GEOID12B → GEOID18",model:modelNames[this.model],orthophoto:"Orthophoto",terrain:"Terrain"};
    const credits=[this.credit,legend?"NOAA NGS":""].filter(Boolean).join(" / ");
    c.fillText([labels[this.layer],this.solution?.input.name||"Survey control",credits].filter(Boolean).join(" · "),14,legend?94:44,w-28);
    return new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  }
  foreground(c){
    const v=this.camera;
    c.font=font;
    if(v.scale>=v.fit*.8 && v.scale<v.fit*6 && v.w>=530)for(const [lon,lat,name] of locations){
      const [x,y]=v.at(lon,lat);
      if(!v.within(x,y,70))continue;
      c.save();c.textAlign="center";c.lineWidth=3;c.fillStyle="#f3f1e6";c.strokeStyle="#17232bb0";
      c.strokeText(name,x,y-7);c.fillText(name,x,y-7);c.restore();
    }
    if(this.themed && this.solution?.difference!=null && this.track?.length){
      const a=this.solution.map;
      const [mx,my]=v.at(a.lon,a.lat);
      const width=(this.track[120].lon-this.track[0].lon)*v.scale*2**(SAMPLE.z+8)/360;
      c.strokeStyle="#111518bf";c.lineWidth=3;c.beginPath();c.moveTo(mx-width,my);c.lineTo(mx+width,my);c.stroke();
      c.setLineDash([6,5]);c.strokeStyle="#eae9ddda";c.lineWidth=1.25;c.stroke();c.setLineDash([]);
      for(const x of [mx-width,mx+width]){c.fillStyle="#edf1ef";c.fillRect(x-1,my-6,2,12);}
      if(this.cursor){
        const p=frameTransform(this.wasm,this.cursor.lon,this.cursor.lat,0,2010,6319,9754);
        if(p){
          const [x,y]=v.at(p.lon,p.lat);
          c.fillStyle="#fff";c.fillRect(x-2,y-13,4,26);
        }
      }
    }
    for(const p of this.markers){
      const active=this.solution?.map;
      if(active){
        const [a,b]=v.at(active.lon,active.lat),[x,y]=v.at(p.lon,p.lat);
        if(Math.hypot(x-a,y-b)<27)continue;
      }
      this.marker(c,p,false);
    }
    if(this.solution?.map)this.marker(c,{...this.solution.map,name:this.solution.input.name},true);
    const probe=$("probe");
    probe.hidden=!this.hover || !this.probe;
    if(!probe.hidden){
      const [lon,lat]=position(...this.probe,SAMPLE),n=this.sample(lon,lat);
      probe.textContent=lat.toFixed(5)+"°  "+lon.toFixed(5)+"°"+
        (n===null?"":"  ·  "+sign(n,this.layer==="model"?3:2)+(this.layer==="model"?" m":" cm"));
    }
  }
  marker(c,p,active){
    const v=this.camera,[x,y]=v.at(p.lon,p.lat);
    if(!v.within(x,y,4))return;
    c.save();c.translate(Math.round(x),Math.round(y));
    const r=active?11:6;
    c.lineWidth=3;c.strokeStyle="#121c1f";c.fillStyle=active?"#fc753d":"#f2f3e9";
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.stroke();
    if(active){
      c.fillStyle="#151a1c";c.fillRect(-5,-1,10,2);c.fillRect(-1,-5,2,10);
    }
    if(active || this.markers.length<15){
      const name=p.name.length>26?p.name.slice(0,25)+"…":p.name;
      const w=c.measureText(name).width+14;
      const left=x+w+20>v.w?-w-16:16;
      const offset=clamp(x+left,4,v.w-w-4)-x;
      label(c,name,offset,clamp(y+(active?20:0),14,v.h-14)-y,active);
    }
    c.restore();
  }
}
