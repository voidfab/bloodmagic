import {unpack} from "./pmtiles.js";
import {clamp} from "./cartography.js";
import {ramp, palettes} from "./terrain.js";
import {resizeCanvas} from "./profile.js";

const CAP=240000;
const INPUT=4096*18*4;
const HEADER=384;
const classes={0:"Created",1:"Unclassified",2:"Ground",3:"Low vegetation",4:"Medium vegetation",
  5:"High vegetation",6:"Building",7:"Low noise",9:"Water",11:"Road",12:"Overlap",17:"Bridge",18:"High noise"};
const className=n=>classes[n] || "Class "+n;
const classColors=["#b8bebf","#9bc7d7","#e3b47a","#6d9660","#8abc6d","#bae580",
  "#e0cdbe","#ff603f","#b198c4","#4c9eca","#7dbbba","#a5a7ac","#cebc84","#967d70","#8eb4c3",
  "#db8f5d","#efce9b","#d6b2bb","#ff603f","#7492b3","#c4a3b1","#f6efe1"];
const rgb=s=>parseInt(s.slice(1,3),16) | parseInt(s.slice(3,5),16)<<8 | parseInt(s.slice(5,7),16)<<16 | 0xff000000;
const pointsTable = new Uint32Array(ramp(["#235263","#257c8f","#5ab0b7","#b5d7bf","#e1cf9e","#ecac6e","#f5844d","#ffdcb8","#fff3db"]).buffer);
const intensityTable = new Uint32Array(ramp(palettes.hillshade).buffer);
const categoryTable=classColors.map(rgb);

// The shared Blood decoder validates the public header before allocating
// points. For large local LAS files read a systematic sample of records in
// chunks. Raw coordinates stay double precision until camera subtraction.
export async function readCloud(wasm, file, signal, progress=()=>{}) {
  let header = new Uint8Array(await file.slice(0,HEADER).arrayBuffer());
  if(header[0]===31 && header[1]===139) {
    if (file.size > 96*1024**2) throw new Error("Open large clouds as uncompressed LAS.");
    const data=await unpack(new Uint8Array(await file.arrayBuffer()),2,160*1024**2);
    file=new Blob([data]); header=data.subarray(0,HEADER);
  }
  signal?.throwIfAborted();
  const start=wasm.survey_input(), bytes=new Uint8Array(wasm.memory.buffer,start,INPUT);
  const out=new Float64Array(wasm.memory.buffer,wasm.survey_output(),8192*4);
  bytes.set(header);
  const size=BigInt(file.size);
  const result=wasm.survey_las(start,header.length,size,0,0,0,1);
  if(result===-2)throw new Error("LAZ is compressed. Convert it to LAS before opening.");
  if(result===-3)throw new Error("Use LAS 1.2, 1.3 or 1.4.");
  if(result!==0)throw new Error("Invalid or truncated LAS header.");
  const [offset,recordBytes,total,format]=out;
  if(!total)throw new Error("This LAS file contains no points.");
  const stride=Math.max(1,Math.ceil(total/CAP)), count=Math.ceil(total/stride);
  const points=new Float64Array(count*4);
  const batch=Math.min(8192,Math.floor((INPUT-HEADER)/recordBytes));
  const block=Math.max(batch,Math.floor(8*1024**2/recordBytes));
  let used=0;
  for(let base=0; base<total; base+=block) {
    signal?.throwIfAborted();
    const length=Math.min(total-base,block);
    const chunk=new Uint8Array(await file.slice(offset+base*recordBytes,offset+(base+length)*recordBytes).arrayBuffer());
    if(chunk.length!==length*recordBytes)throw new Error("Truncated LAS point records.");
    for(let row=0;row<length;row+=batch){
      const n=Math.min(length-row,batch);
      const first=(stride-(row+base)%stride)%stride;
      if (first>=n) continue;
      bytes.set(header);
      bytes.set(chunk.subarray(row*recordBytes,(row+n)*recordBytes),HEADER);
      const got=wasm.survey_las(start,header.length,size,start+HEADER,n*recordBytes,first,stride);
      if(got<0)throw new Error("Invalid LAS point record.");
      points.set(out.subarray(0,got*4),used*4); used+=got;
    }
    progress((base+length)/total);
  }
  if(!used)throw new Error("The sampled points are all withheld.");
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity], counts=new Map();
  const intensities=new Uint16Array(used);
  for(let i=0;i<used;i++){
    for(let k=0;k<3;k++){
      const v=points[4*i+k];lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);
    }
    const attr=points[i*4+3],cls=(attr>>>16)&255;
    counts.set(cls,(counts.get(cls)||0)+1);intensities[i]=attr&65535;
  }
  if(hi.some((v,k)=>!Number.isFinite(v-lo[k])))throw new Error("Invalid cloud bounds.");
  intensities.sort();
  return {points:points.subarray(0,used*4),count:used,total,format,stride,lo,hi,counts,
    top:Math.max(1,intensities[Math.floor(.99*used)])};
}

const $=id=>document.getElementById(id);
const set=(id,text)=>{$(id).textContent=text;};
const pretty=n=>n.toLocaleString("en-US");
const font='10px "JetBrains Mono",monospace';

function colorFor(mode,cloud,i){
  const p=cloud.points, attr=p[i+3];
  if(mode==="class")return categoryTable[(attr>>>16)&255] ?? rgb("#d0b6c2");
  if(mode==="intensity")return intensityTable[Math.round(255*Math.sqrt(Math.min(1,(attr&65535)/cloud.top)))];
  return pointsTable[Math.round(255*(p[i+2]-cloud.lo[2])/(cloud.hi[2]-cloud.lo[2]||1))];
}

// Orthographic point rasterizer. Each pixel stores the nearest return, so
// picking, visible colors and the selection cross refer to the same record.
// No triangles or invented returns across voids.
class PointView {
  constructor(canvas,overlay,onPick) {
    this.canvas=canvas;this.overlay=overlay;this.onPick=onPick;
    const active=new Map();
    let drag;
    const span=()=>{const [a,b]=active.values();return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));};
    canvas.onpointerdown=e=>{
      active.set(e.pointerId,e);
      canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,pan:e.shiftKey || e.button===1,moved:active.size>1};
      if (active.size>1)drag.span=span();
    };
    canvas.onpointermove=e=>{
      if(!this.cloud)return;
      if(!drag || !active.has(e.pointerId)) {
        if(!this.lock)this.pick(e);
        return;
      }
      active.set(e.pointerId,e);
      if(active.size>1){
        const d=span();this.zoom(d/drag.span);drag.span=d;return;
      }
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<3)return;
      drag.moved=true;
      if(drag.pan){this.x+=dx;this.y+=dy;}
      else {
        this.yaw+=dx*.008;
        this.tilt=clamp(this.tilt+dy*.008,.04,Math.PI/2);
      }
      drag.x=e.clientX;drag.y=e.clientY;this.request();
    };
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(!active.delete(e.pointerId))return;
      if(active.size) {
        const [p]=active.values();drag={x:p.clientX,y:p.clientY,moved:true};
        if(active.size>1)drag.span=span();
        return;
      }
      if(drag && !drag.moved && e.type==="pointerup"){
        this.lock=this.pick(e);
      }
      drag=null;
    };
    canvas.onwheel=e=>{e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-300,300)*.002));};
    canvas.onkeydown=e=>{
      const key=e.key;
      if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","+","=","-","Home","Escape"].includes(key))return;
      e.preventDefault();
      if(key==="Home")this.reset();
      if(key==="Escape")this.lock=false;
      if(key==="+" || key==="=")this.zoom(1.25);
      if(key==="-")this.zoom(.8);
      if(key==="ArrowLeft")this.yaw-=.1;
      if(key==="ArrowRight")this.yaw+=.1;
      if(key==="ArrowUp")this.tilt=clamp(this.tilt+.1,.04,Math.PI/2);
      if(key==="ArrowDown")this.tilt=clamp(this.tilt-.1,.04,Math.PI/2);
      this.request();
    };
    this.reset();
  }
  reset(){
    this.yaw=-.36;this.tilt=.65;this.x=0;this.y=0;this.mag=1;
    this.lock=false;this.selected=-1;this.request();
  }
  zoom(factor) {this.mag=clamp(this.mag*factor,.35,20);this.request();}
  request(){
    if(this.queued)return;
    this.queued=requestAnimationFrame(()=>{
      this.queued=0;
      if(this.cloud && this.canvas.clientWidth)this.render();
    });
  }
  pick(e) {
    if(!this.hit)return false;
    const r=this.canvas.getBoundingClientRect(),px=(e.clientX-r.left)*this.dpr,py=(e.clientY-r.top)*this.dpr;
    let best=Infinity, id=-1;
    const w=this.canvas.width,h=this.canvas.height,n=8*this.dpr;
    for(let y=Math.max(0,Math.floor(py-n));y<Math.min(h,py+n);y++) {
      for(let x=Math.max(0,Math.floor(px-n));x<Math.min(w,px+n);x++) {
        const i=this.hit[y*w+x];
        if(i<0)continue;
        const d=(x-px)**2+(y-py)**2;
        if(d<best){id=i;best=d;}
      }
    }
    if(id<0)return false;
    this.select(id);return true;
  }
  select(id) {
    this.selected=id;
    this.onPick(id);
    this.annotation();
  }
  annotation(){
    if (!this.project)return;
    const box=resizeCanvas(this.overlay);if(!box)return;
    const {ctx:c,w,h}=box;
    c.save();c.translate(w-62,h-68);c.font=font;
    c.lineWidth=1.5;
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw),s=Math.sin(this.tilt),t=Math.cos(this.tilt);
    for(const [name,dx,dy,color] of [["E",a,-b*s,"#ff8357"],["N",-b,-a*s,"#9bdeca"],["Z",0,-t,"#9ccbdb"]]){
      c.strokeStyle=c.fillStyle=color;c.beginPath();c.moveTo(0,0);c.lineTo(dx*33,dy*33);c.stroke();
      c.fillText(name,dx*45-3,dy*45+4);
    }
    c.restore();
    if(this.selected<0)return;
    const i=this.selected*4,p=this.cloud.points;
    const [x,y]=this.project(p[i],p[i+1],p[i+2]);
    c.lineWidth=3;c.strokeStyle="#14171a";c.strokeRect(x-6,y-6,12,12);
    c.lineWidth=1.6;c.strokeStyle="#fff";c.strokeRect(x-6,y-6,12,12);
    const text=p[i+2].toFixed(2)+(this.local?"":" m");
    c.font=font;c.fillStyle="#0a0c0fef";c.fillRect(x+10,y-25,c.measureText(text).width+12,20);
    c.fillStyle="#fff";c.fillText(text,x+16,y-12);
  }
  render() {
    const {canvas,cloud}=this;
    const {lo,hi,points:p}=cloud;
    const vw=canvas.clientWidth,vh=canvas.clientHeight;
    if (!vw || !vh)return;
    const dpr=this.dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(4000000/(vw*vh)));
    const width=Math.round(vw*dpr),height=Math.round(vh*dpr);
    const c=canvas.getContext("2d");
    if(canvas.width!==width || canvas.height!==height || !this.image) {
      canvas.width=width;canvas.height=height;
      this.image=c.createImageData(width,height);
      this.zbuffer=new Float32Array(width*height);
      this.hit=new Int32Array(width*height);
      this.surface=new OffscreenCanvas(width,height);
    }
    const cen=lo.map((v,k)=>v+(hi[k]-v)/2);
    const span=lo.map((v,k)=>hi[k]-v);
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw),s=Math.sin(this.tilt),t=Math.cos(this.tilt);
    const gain=+$("cloud-gain").value, mode=$("cloud-mode").value, filter=+$("cloud-filter").value;
    const sx=Math.max(.01,Math.abs(a)*span[0]+Math.abs(b)*span[1]);
    const sy=Math.max(.01,(Math.abs(b)*span[0]+Math.abs(a)*span[1])*s+span[2]*gain*t);
    const scale=Math.min(vw*.91/sx,vh*.87/sy)*this.mag;
    const cx=vw/2+this.x,cy=vh*.50+this.y;
    this.project=(x,y,z)=>{
      const dx=x-cen[0],dy=y-cen[1],dz=(z-cen[2])*gain;
      return [cx+(dx*a-dy*b)*scale,cy-((dx*b+dy*a)*s+dz*t)*scale];
    };
    c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle="#080b0d";c.fillRect(0,0,vw,vh);
    c.strokeStyle="#253039";c.lineWidth=.7;c.beginPath();
    for(let j=0;j<=10;j++){
      const x=lo[0]+span[0]*j/10,y=lo[1]+span[1]*j/10;
      c.moveTo(...this.project(x,lo[1],lo[2]));c.lineTo(...this.project(x,hi[1],lo[2]));
      c.moveTo(...this.project(lo[0],y,lo[2]));c.lineTo(...this.project(hi[0],y,lo[2]));
    }
    c.stroke();
    c.setLineDash([3,5]);c.strokeStyle="#45535b";c.beginPath();
    for(const x of [lo[0],hi[0]]) for(const y of [lo[1],hi[1]]){
      c.moveTo(...this.project(x,y,lo[2]));c.lineTo(...this.project(x,y,hi[2]));
    }
    c.stroke();c.setLineDash([]);
    const depth=this.zbuffer, hit=this.hit, pixels=new Uint32Array(this.image.data.buffer);
    pixels.fill(0);depth.fill(-Infinity);hit.fill(-1);
    const size=Math.max(1,Math.round(+$("cloud-size").value*dpr));
    const slice=this.slice, clipped=$("cloud-clip").checked;
    const stripe=[];
    let shown=0;
    for(let i=0;i<p.length;i+=4){
      if(filter>=0 && ((p[i+3]>>>16)&255)!==filter)continue;
      const across=Math.abs(p[i+1]-slice.y)<=slice.half;
      if(across)stripe.push(i/4);
      if(clipped && !across)continue;
      shown++;
      const dx=p[i]-cen[0],dy=p[i+1]-cen[1],dz=(p[i+2]-cen[2])*gain;
      const north=dx*b+dy*a;
      const x=Math.round((cx+(dx*a-dy*b)*scale)*dpr-size/2);
      const y=Math.round((cy-(north*s+dz*t)*scale)*dpr-size/2);
      if(x>=width || y>=height || x+size<=0 || y+size<=0)continue;
      const z=dz*s-north*t;
      const color=colorFor(mode,cloud,i);
      for(let r=Math.max(0,y);r<Math.min(y+size,height);r++){
        for(let col=Math.max(0,x);col<Math.min(x+size,width);col++){
          const k=r*width+col;
          if(z<=depth[k])continue;
          depth[k]=z;hit[k]=i/4;pixels[k]=color;
        }
      }
    }
    // Eye-dome shading attenuates returns behind a nearer neighbour.
    const data=this.image.data, d=Math.max(1,size);
    for(let y=d;y<height-d;y++)for(let i=y*width+d;i<(y+1)*width-d;i++){
      if(hit[i]<0)continue;
      const near=Math.max(depth[i-d],depth[i+d],depth[i-d*width],depth[i+d*width]);
      const f=1/(1+.16*Math.min(8,Math.max(0,(near-depth[i])*scale)));
      data[4*i]*=f;data[4*i+1]*=f;data[4*i+2]*=f;
    }
    this.surface.getContext("2d").putImageData(this.image,0,0);
    c.drawImage(this.surface,0,0,vw,vh);
    if(!clipped && this.showSlice) {
      c.strokeStyle="#ff995c";c.lineWidth=1;c.setLineDash([4,4]);c.beginPath();
      for(const y of [slice.y-slice.half,slice.y+slice.half]){
        c.moveTo(...this.project(lo[0],y,lo[2]));
        c.lineTo(...this.project(lo[0],y,hi[2]));
        c.lineTo(...this.project(hi[0],y,hi[2]));
        c.lineTo(...this.project(hi[0],y,lo[2]));
      }
      c.stroke();c.setLineDash([]);
    }
    this.stripe=stripe;
    set("cloud-count",pretty(shown)+" points");
    this.annotation();
    this.onSlice(stripe);
  }
}

function slicePlot(cloud,ids,mode) {
  const box=resizeCanvas($("cloud-chart"));if(!box)return;
  const {ctx:c,w,h}=box;
  const {lo,hi,points}=cloud, top=12,bottom=h-23,left=60,right=w-38;
  c.font=font;
  c.lineWidth=1;c.textBaseline="middle";c.fillStyle="#acb2b3";c.strokeStyle="#303539";
  const ticks=h<120?2:3;
  for(let j=0;j<=ticks;j++){
    const y=top+(bottom-top)*j/ticks;
    c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();
    c.textAlign="right";c.fillText((hi[2]-(hi[2]-lo[2])*j/ticks).toFixed(1),left-8,y,50);
  }
  c.textAlign="center";
  const n=Math.max(2,Math.floor((right-left)/140));
  for(let i=0;i<=n;i++){
    const x=left+(right-left)*i/n;
    c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();
    c.fillText((lo[0]+(hi[0]-lo[0])*i/n).toFixed(0),x,h-9,68);
  }
  const projected=[];
  for(const id of ids){
    const i=4*id;
    const x=left+(points[i]-lo[0])/(hi[0]-lo[0]||1)*(right-left);
    const y=bottom-(points[i+2]-lo[2])/(hi[2]-lo[2]||1)*(bottom-top);
    const color=colorFor(mode,cloud,i);
    c.fillStyle=`rgb(${color&255} ${(color>>>8)&255} ${(color>>>16)&255})`;c.fillRect(x-1,y-1,2,2);
    projected.push([x,y,id]);
  }
  if(!ids.length){c.fillStyle="#bbc2c6";c.fillText("No points in this strip",(left+right)/2,(top+bottom)/2);}
  return projected;
}

export class Lidar {
  constructor(survey) {
    this.survey=survey;
    this.view=new PointView($("point-cloud"),$("cloud-overlay"),id=>this.inspect(id));
    this.view.onSlice=ids=>{
      set("slice-count",pretty(ids.length));
      this.plotted=slicePlot(this.cloud, ids, $("cloud-mode").value);
    };
    this.observe=new ResizeObserver(()=>this.view.request());
    this.observe.observe($("point-cloud"));
    this.bind();
  }
  get active(){return this.survey.active && this.survey.mode===5;}
  bind(){
    $("open-cloud").onclick=()=>$("las-file").click();
    $("las-file").onchange=e=>{
      const file=e.target.files[0];e.target.value="";
      if(file)this.load(file);
    };
    $("sample-cloud").onclick=()=>this.load();
    $("cloud-unlock").onclick=()=>{this.view.lock=false;this.view.select(-1);};
    $("cloud-chart").onpointermove=e=>{if (!this.view.lock)this.pickChart(e);};
    $("cloud-chart").onclick=e=>{this.view.lock=this.pickChart(e);};
    for(const id of ["cloud-mode","cloud-filter","cloud-clip","cloud-plane","cloud-size","cloud-gain","slice-at","slice-width"]) {
      $(id).oninput=()=>{
        if (!this.cloud)return;
        if(id==="cloud-filter" || id==="cloud-clip" || $("cloud-clip").checked) {
          this.view.lock=false;this.view.select(-1);
        }
        this.controls();
      };
    }
    $("top-down").onclick=()=>{this.view.reset();this.view.tilt=Math.PI/2;this.view.yaw=0;};
    $("ground-view").onclick=()=>{
      const i=this.view.selected*4,p=this.cloud.points;
      const [e,n]=i<0 ? [562500,5115500] : [p[i],p[i+1]];
      const lonlat=this.survey.proj.lonlat(e,n,32610);
      this.survey.selectScene("field",0);
      $("footprint").checked=true;
      this.survey.locate(lonlat);
      this.survey.notify("Approximate location · NAD83(2011) shown in WGS 84");
    };
  }
  pickChart(e){
    if(!this.plotted)return false;
    const r=$("cloud-chart").getBoundingClientRect();
    let best=15,id=-1;
    for (const [x,y,index] of this.plotted){
      const d=Math.hypot(x+r.left-e.clientX,y+r.top-e.clientY);
      if(d<best){id=index;best=d;}
    }
    if(id<0)return false;
    this.view.select(id);return true;
  }
  async load(file) {
    this.loader?.abort();
    const {signal}=this.loader=new AbortController();
    this.loading=true;
    this.error=null;
    this.fromDialog=$("data-dialog").open;
    $("file-message").removeAttribute("data-error");
    if(this.fromDialog)$("file-inputs").inert=true;
    const message=value=>{
      set("file-message",value);
      if(this.active)this.survey.notify(value);
    };
    message("Reading LAS points…");
    try {
      let data=file;
      if(!data){
        const response=await fetch(new URL("data/rim.las.gz",import.meta.url),{signal});
        if(!response.ok)throw new Error("Crater survey unavailable (HTTP "+response.status+").");
        data=await response.blob();
      }
      const cloud=await readCloud(this.survey.wasm,data,signal,value=>message("Reading points · "+Math.round(value*100)+"%"));
      signal.throwIfAborted();
      this.cloud=cloud;
      this.view.cloud=cloud;
      this.local=file?.name;
      this.view.local=!!file;
      this.loading=false;
      this.error=null;
      const filters=$("cloud-filter");
      filters.replaceChildren(new Option("All classes","-1"));
      for(const [key,count] of cloud.counts) filters.add(new Option(className(key)+" · "+pretty(count),key));
      this.reset();
      if (this.fromDialog && $("data-dialog").open) {
        $("data-dialog").close();
        document.querySelector('[data-mode="5"]').click();
      }
      if(this.active)this.show();
      set("file-message","Local files stay in this browser.");
    } catch(error) {
      if(signal.aborted)return;
      this.loading=false;this.error=error.message;
      if(this.fromDialog){$("file-inputs").inert=false;$("file-message").setAttribute("data-error","");}
      set("file-message",this.error);if(this.active)this.survey.notify(this.error,true);
    }
  }
  reset(){
    if (!this.cloud)return;
    this.view.reset();
    $("cloud-mode").selectedIndex=0;$("cloud-filter").selectedIndex=0;
    for(const id of ["cloud-size","cloud-gain","slice-at","slice-width"])$(id).value=$(id).defaultValue;
    $("cloud-clip").checked=$("cloud-plane").checked=false;
    this.controls();
    this.view.select(Math.floor(this.cloud.count/2));
  }
  show(){
    set("survey-location",this.local?"Local point cloud":"Crater rim");
    set("survey-source",this.local?"LAS · Source coordinates":"Mount St. Helens · USGS · 2018");
    set("credit",this.local?"Local LAS · Original scale and units":"USGS 3DEP · WA_FEMAHQ_2018_D18 · 10TES6215");
    set("map-hint","Drag to orbit · Shift + drag to pan · Scroll to zoom · Click to pick a return");
    set("source-detail",this.local || "NAD83(2011) / UTM 10N · EPSG:6339");
    $("ground-view").hidden=!!this.local;
    $("cloud-units").textContent=this.local?"Source units":"m NAVD88";
    set("cloud-x-label",this.local?"X":"Easting");set("cloud-y-label",this.local?"Y":"Northing");
    if(!this.cloud){
      set("tile-detail","LAS 1.4");
      if(!this.loading)this.load();
      return;
    }
    const {total,stride,format}=this.cloud;
    set("tile-detail",`LAS · Format ${format} · ${stride>1?"1/"+stride+" of ":""}${pretty(total)} pts`);
    this.controls();
    this.view.request();
    if(!this.loading)this.survey.notify();
  }
  controls(){
    const {lo,hi,counts}=this.cloud;
    const mode=$("cloud-mode").value;
    const key=$("cloud-key");
    key.replaceChildren();
    if(mode==="class"){
      for (const [cls,n] of counts) {
        const el=document.createElement("div");el.className="classes";
        el.style.setProperty("--swatch",classColors[cls] || "#d0b6c2");
        el.textContent=className(cls)+" · "+pretty(n);key.append(el);
      }
    } else {
      const colors=mode==="elevation"?pointsTable:intensityTable;
      const el=document.createElement("div");el.className="stripe";
      const stops=[];
      for(let i=0;i<=8;i++){
        const k=colors[Math.round(i*255/8)];
        stops.push(`rgb(${k&255} ${(k>>8)&255} ${(k>>16)&255})`);
      }
      el.style.background="linear-gradient(90deg,"+stops.join(",")+")";key.append(el);
      const scale=document.createElement("div");scale.className="samples";
      const values=mode==="elevation"?[lo[2].toFixed(1),hi[2].toFixed(1)]:["0","P99 · "+this.cloud.top];
      for(const value of values){const node=document.createElement("span");node.textContent=value;scale.append(node);}
      key.append(scale);
    }
    const y=lo[1]+(hi[1]-lo[1])*(+$("slice-at").value/100);
    const half=(hi[1]-lo[1])*(+$("slice-width").value/200);
    const unit=this.local?"":" m";
    this.view.slice={y,half};
    this.view.showSlice=$("cloud-plane").checked;
    set("slice-y",y.toFixed(1));set("slice-span",(2*half).toFixed(1)+unit);
    set("slice-at-val",$("slice-at").value+"%");set("slice-width-val",(2*half).toFixed(1)+unit);
    set("cloud-size-val",$("cloud-size").value+" px");set("cloud-gain-val",$("cloud-gain").value+"×");
    this.survey.sliders();
    this.view.request();
  }
  inspect(id){
    if(id<0) {
      for(const k of ["height","x","y","intensity","class","return"])set("cloud-"+k,"—");
      return;
    }
    const p=this.cloud.points,i=id*4,attr=p[i+3];
    set("cloud-height",p[i+2].toFixed(2));set("cloud-x",p[i].toFixed(2));
    set("cloud-y",p[i+1].toFixed(2));set("cloud-intensity",attr&65535);
    set("cloud-class",className((attr>>>16)&255));set("cloud-return",((attr>>>24)&15)+" of "+(attr>>>28));
  }
  csv(){
    const rows=["x,y,z,intensity,classification,return_number,number_of_returns"];
    for(const id of this.view.stripe){
      const i=id*4,p=this.cloud.points,a=p[i+3];
      rows.push([p[i],p[i+1],p[i+2],a&65535,(a>>>16)&255,(a>>>24)&15,a>>>28].join(","));
    }
    return rows.join("\r\n")+"\r\n";
  }
}
