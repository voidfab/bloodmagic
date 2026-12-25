import {GRID,pixel,position,spacing} from "./survey.js";
import {resizeCanvas} from "./profile.js";

export const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
const TAU = 2*Math.PI;
const mono = '10px "JetBrains Mono",monospace';
const face = '600 13px "IBM Plex Sans Condensed",sans-serif';
const ink="#f7f6ed", signal="#ff713d", dark="#080c0f";

export class Camera {
  constructor() { this.w=0;this.h=0; }
  resize(w,h) {
    const ratio = this.w ? this.scale/this.cover : null;
    this.w=w;this.h=h;
    const {width:W,height:H}=GRID;
    this.fit=Math.min(w/W,h/H);
    this.cover=Math.max(w/W,h/H);
    // Keep the two handles of the rim transect reachable on wide or
    // tall screens. Preserve any deliberate zoom across resizes.
    if(GRID.rim)this.cover=Math.min(this.cover,2*w/W,2.4*h/H);
    if (ratio === null) this.home();
    else {
      this.scale=this.cover*ratio;
      this.limit();
    }
  }
  home(showAll=false) {
    const {width:W,height:H}=GRID;
    if(GRID.custom && !GRID.rim)showAll=true;
    this.scale=showAll ? this.fit : this.cover*(this.w<600 ? 1.0 : 1.06);
    [this.x,this.y]=showAll || GRID.rim ? [W/2,H/2] : pixel(-122.185,46.206);
    this.limit();
  }
  limit() {
    const {width:W,height:H}=GRID;
    this.scale=clamp(this.scale,this.fit,Math.max(this.cover,18));
    const dx=Math.min(this.w/(2*this.scale), W/2),dy=Math.min(this.h/(2*this.scale), H/2);
    this.x=clamp(this.x,dx,W-dx);this.y=clamp(this.y,dy,H-dy);
  }
  pan(dx,dy) { this.x-=dx/this.scale;this.y-=dy/this.scale;this.limit(); }
  zoom(factor,x=this.w/2,y=this.h/2) {
    const [ax,ay]=this.world(x,y);
    this.scale=clamp(this.scale*factor,this.fit,Math.max(this.cover,18));
    this.x=ax-(x-this.w/2)/this.scale;
    this.y=ay-(y-this.h/2)/this.scale;
    this.limit();
  }
  world(x,y) { return [(x-this.w/2)/this.scale+this.x,(y-this.h/2)/this.scale+this.y]; }
  screen(x,y) { return [(x-this.x)*this.scale+this.w/2,(y-this.y)*this.scale+this.h/2]; }
  onMap(x,y) { return x>=0 && x<GRID.width && y>=0 && y<GRID.height; }
  bound(x,y) { return [clamp(x,.5,GRID.width-.5),clamp(y,.5,GRID.height-.5)]; }
}

// Selected USGS Geographic Names Information System locations. Lake and
// plain labels are placed over the feature rather than at its outlet.
const names = [
  ["Mount St. Helens",-122.1944,46.1912,"peak",0],
  ["Spirit Lake",-122.1262,46.2570,"water",0],
  ["Johnston Ridge",-122.18869,46.27204,"ridge",0],
  ["Plains of Abraham",-122.14204,46.20833,"plain",0],
  ["Castle Peak",-122.29734,46.24666,"peak",0],
  ["Blue Lake",-122.26201,46.1749,"water",0],
  ["Ape Canyon",-122.08609,46.20835,"plain",0],
  ["Pumice Plain",-122.18549,46.24538,"plain",0],
  ["June Lake",-122.15835,46.15158,"water",0],
  ["Lava Canyon",-122.05226,46.17853,"plain",0],
  ["Coldwater Peak",-122.18162,46.29994,"peak",0],
  ["Studebaker Ridge",-122.22395,46.23685,"ridge",.8],
  ["Butte Camp Dome",-122.23241,46.17447,"peak",.9],
  ["Loowit Falls",-122.18362,46.22363,"water",1],
  ["Crater Glacier",-122.19204,46.1971,"ice",1.5],
  ["Lava Dome",-122.18891,46.199,"peak",1.5],
  ["Pumice Butte",-122.13505,46.19887,"peak",1.3],
  ["Monitor Ridge",-122.18915,46.18406,"ridge",1.5],
  ["Crescent Ridge",-122.21059,46.19785,"ridge",1.2],
  ["Sugar Bowl",-122.17317,46.20539,"peak",1.5],
  ["Windy Ridge",-122.15088,46.21752,"ridge",1.4],
  ["The Dome",-122.15773,46.30814,"peak",1],
  ["Norway Pass",-122.10566,46.31012,"ridge",1],
  ["Shoestring Glacier",-122.16732,46.18969,"ice",1.5],
];

function tag(c,text,x,y,align="center",color=ink) {
  c.save();c.font=mono;c.textBaseline="middle";c.textAlign=align;
  const width=c.measureText(text).width;
  c.fillStyle="#070a0ed9";
  c.fillRect(x-(align==="center"?width/2:align==="right"?width:0)-5,y-9,width+10,18);
  c.fillStyle=color;c.fillText(text,x,y);c.restore();
}

// Project the actual fixed-zone grid, including grid convergence.
export function drawGrid(c,v,proj,frame=GRID,clip=true) {
  const zone=proj.utm(...position(v.x,v.y,frame))?.[2];
  if(!zone)return;
  // Fit can leave margins on any side of the image. Label the visible
  // edge of the raster, inside its clipping rectangle.
  const [xMin,yMin]=clip?v.screen(0,0):[0,0],[xMax,yMax]=clip?v.screen(frame.width,frame.height):[v.w,v.h];
  const l=Math.max(0,xMin),r=Math.min(v.w,xMax),t=Math.max(0,yMin),b=Math.min(v.h,yMax);
  if(r<=l || b<=t)return;
  const corners=[[l,t],[l,b],[r,t],[r,b]].map(p =>
    proj.utm(...position(...v.world(...p),frame),zone));
  if(corners.some(pt => !pt)) return;
  const ideal=94*spacing(v.y,frame)[0]/v.scale;
  const factor=10**Math.floor(Math.log10(ideal));
  const step=[1,2,5,10].find(n=>n*factor>=ideal)*factor;
  if(!Number.isFinite(step) || step<1e-6)return;
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
  const x0=Math.floor(Math.min(...xs)/step)*step,x1=Math.ceil(Math.max(...xs)/step)*step;
  const y0=Math.floor(Math.min(...ys)/step)*step,y1=Math.ceil(Math.max(...ys)/step)*step;
  if (!proj.lonlat(x0,y0,zone) || !proj.lonlat(x1,y0,zone) ||
      !proj.lonlat(x1,y1,zone) || !proj.lonlat(x0,y1,zone) ||
      (x1-x0)/step>80 || (y1-y0)/step>80)return;
  const pt=(x,y)=>{
    const ll=proj.lonlat(x,y,zone);
    return ll ? v.screen(...pixel(...ll,frame)) : [NaN,NaN];
  };
  const cols=Math.round((x1-x0)/step)+1,rows=Math.round((y1-y0)/step)+1;
  const nodes=Array.from({length:rows},(_,j)=>Array.from({length:cols},(_,i)=>pt(x0+i*step,y0+j*step)));
  const tags=[];
  c.save();c.strokeStyle="#f5f8f743";c.lineWidth=.65;c.beginPath();
  function line(points,axis,value) {
    c.moveTo(...points[0]);
    const edge=axis===0?t+13:l+10;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],z=points[i];
      c.lineTo(...z);
      if(v.w<=620)continue;
      const k=(edge-a[1-axis])/(z[1-axis]-a[1-axis]);
      if(!(k>=0 && k<1))continue;
      const at=a[axis]+k*(z[axis]-a[axis]);
      const label=step<1000?Number(value.toFixed(3)):value/1000+" km";
      if(axis===0 && at>Math.max(l+50,255) && at<Math.min(r-50,v.w-(clip?95:340)) && b-t>24)
        tags.push([label+" E",at,edge]);
      if(axis===1 && at>Math.max(t+24,112) && at<Math.min(b-12,v.h-80) && r-l>122)
        tags.push([label+" N",edge,at,"left"]);
    }
  }
  for(let i=0;i<cols;i++)line(nodes.map(row=>row[i]),0,x0+i*step);
  nodes.forEach((row,j)=>line(row,1,y0+j*step));
  c.stroke();
  c.fillStyle="#fafaf3ad";
  for(const row of nodes)for(const [x,y] of row){
    c.fillRect(x-3,y-.5,6,1);c.fillRect(x-.5,y-3,1,6);
  }
  for(const args of tags)tag(c,...args);
  c.restore();
  return zone;
}

function placeNames(c,v) {
  c.save(); c.textBaseline="middle";c.textAlign="center";
  const labels=[[0,0,245,86],[v.w-68,0,v.w,92],[0,v.h-62,315,v.h],[v.w-166,v.h-55,v.w,v.h]];
  for (const [name,lon,lat,type,min] of names) {
    if (v.scale < min) continue;
    const [x,y]=v.screen(...pixel(lon,lat));
    const peak=type==="peak", lake=type==="water", summit=name==="Mount St. Helens";
    const text=peak ? name.toUpperCase() : name;
    c.font=summit?'600 15px "IBM Plex Sans Condensed",sans-serif':peak?face:'500 12px Inter,sans-serif';
    const hw=c.measureText(text).width/2, cy=peak?y+19:y;
    if (x-hw<15 || x+hw>v.w-15 || cy<27 || cy>v.h-24) continue;
    if (labels.some(([l,t,r,b])=>x+hw+13>l && x-hw-13<r && cy+15>t && cy-15<b))continue;
    labels.push([x-hw,cy-10,x+hw,cy+10]);
    c.lineJoin="round";c.lineWidth=3.4;c.strokeStyle="#0b1114c0";c.fillStyle=lake?"#d0f5ff":ink;
    if (peak) {
      c.beginPath(); c.moveTo(x,y-5);c.lineTo(x+5,y+4);c.lineTo(x-5,y+4);c.closePath();
      c.stroke();c.fill();
    }
    c.strokeText(text,x,cy);c.fillText(text,x,cy);
  }
  c.restore();
}

// Cache contour geometry in screen-independent units. Cache a rasterized
// layer while zoomed out and stroke full detail at high magnification.
export function prepareContours(paths, interval) {
  const {width:W,height:H}=GRID;
  const normal = new Path2D(), index = new Path2D();
  const anchors=[];
  for(const {level,segments:s} of paths) {
    const major=level%(interval*5)===0;
    const path=major ? index : normal;
    for(let i=0;i<s.length;i+=4) {
      path.moveTo(s[i],s[i+1]);path.lineTo(s[i+2],s[i+3]);
      if(major && i%320===0) anchors.push([level,s[i],s[i+1]]);
    }
  }
  const cache=new OffscreenCanvas(W,H),c=cache.getContext("2d");
  const draw=(ctx,scale)=>{
    ctx.lineWidth=.86/scale;ctx.strokeStyle="#11191e66";ctx.stroke(normal);
    ctx.lineWidth=1.35/scale;ctx.strokeStyle="#0a1118a0";ctx.stroke(index);
  };
  draw(c,1);
  return (ctx,v)=>{
    if(v.scale<1.1)ctx.drawImage(cache,0,0);
    else draw(ctx,v.scale);
    if(v.scale<.82) return;
    const placed=[];
    ctx.save();ctx.font=mono;ctx.textBaseline="middle";ctx.textAlign="center";
    for(const [z,x,y] of anchors) {
      const [a,b]=v.screen(x,y);
      if(a<105 || b<95 || a>v.w-88 || b>v.h-68 || Math.hypot(a-v.w/2,b-v.h/2)<100)continue;
      if(placed.some(([p,q])=>Math.abs(a-p)<210 && Math.abs(b-q)<165))continue;
      placed.push([a,b]);
      ctx.save();ctx.translate(x,y);ctx.scale(1/v.scale,1/v.scale);
      ctx.lineWidth=3;ctx.strokeStyle="#d3d5cdce";ctx.strokeText(String(z),0,0);
      ctx.fillStyle="#151c20";ctx.fillText(String(z),0,0);ctx.restore();
    }
    ctx.restore();
  };
}

export function drawMap(canvas,v,layers) {
  const {width:W,height:H}=GRID;
  const box=resizeCanvas(canvas); if(!box)return;
  const {ctx:c,w,h}=box;
  c.fillStyle=dark;c.fillRect(0,0,w,h);
  if(!layers.image)return;
  const [l,t]=v.screen(0,0);
  c.save();
  c.beginPath();c.rect(l,t,W*v.scale,H*v.scale);c.clip();
  c.save();c.translate(l,t);c.scale(v.scale,v.scale);
  c.imageSmoothingEnabled=true;
  c.imageSmoothingQuality="high";
  c.drawImage(layers.image,0,0,W,H);
  if(layers.other) {
    c.save();c.beginPath();c.rect((layers.split*w-l)/v.scale,0,W,H);c.clip();
    if (typeof layers.other === 'function')layers.other(c,v);
    else c.drawImage(layers.other,0,0,W,H);
    c.restore();
  }
  if(layers.local)layers.local(c,v);
  if(layers.contours)layers.contours(c,v);
  c.restore();
  if(layers.returns)layers.returns(c,v);
  if(layers.grid)drawGrid(c,v,layers.proj);
  if(layers.labels)placeNames(c,v);
  if(layers.bounds) {
    const corners=layers.bounds.map(p=>v.screen(...p));
    c.beginPath();for(const p of corners)c.lineTo(...p);c.closePath();
    if(!layers.returns){c.fillStyle="#ff713d24";c.fill();}c.strokeStyle=signal;c.lineWidth=2;c.stroke();
    const [x,y]=corners[0];
    if(x>=4 && y>=34 && x<w-115 && y<h+4 && (x>225 || y>112)){
      tag(c,layers.returns?"LiDAR · Returns":"LiDAR",x,y-14,"left",signal);
    }
  }
  c.restore();
}

function orientation(c,v) {
  const w=v.w,h=v.h;
  const m=spacing(v.y)[0]/v.scale;
  const max = (w<480?70:125)*m;
  const power = 10**Math.floor(Math.log10(max));
  const meters = [5,2,1].find(n=>n*power<=max)*power;
  const size=meters/m, x=w-20-size, y=w<510?h-68:h-23;
  c.save();
  c.fillStyle="#080d11d9";c.fillRect(x-10,y-25,size+20,38);
  c.font=mono;c.fillStyle=ink;c.textAlign="left";c.fillText("0",x,y-9);
  c.textAlign="right";c.fillText((meters>=1000?meters/1000+" km":Number(meters.toPrecision(3))+" m"),x+size,y-9);
  c.fillRect(x,y,size,2); c.fillRect(x,y-4,1,6);c.fillRect(x+size-1,y-4,1,6);c.fillRect(x+size/2,y-2,1,4);
  c.translate(w-34,43);c.fillStyle="#080c0fd4";c.fillRect(-17,-27,34,57);
  c.font=face;c.textAlign="center";c.fillStyle=ink;c.fillText("N",0,-11);
  c.beginPath();c.moveTo(0,-6);c.lineTo(-8,21);c.lineTo(0,15);c.closePath();c.fill();
  c.fillStyle=signal;
  c.beginPath();c.moveTo(0,-6);c.lineTo(8,21);c.lineTo(0,15);c.closePath();c.fill();
  c.restore();
}

export function drawOverlay(canvas,v,{ends,probe,lock,split,comparing,hover,t,profile,labels,points}) {
  const box=resizeCanvas(canvas);if(!box)return;
  const {ctx:c,w,h}=box;
  if(comparing) {
    const x=w*split;
    c.fillStyle="#ffffffda";c.fillRect(x-1,0,2,h);
    c.fillStyle=dark;c.fillRect(x-15,h*.5-16,30,32);
    c.lineWidth=1.4;c.strokeStyle=ink;
    c.beginPath();c.moveTo(x-5,h*.5-4);c.lineTo(x-9,h*.5);c.lineTo(x-5,h*.5+4);
    c.moveTo(x+5,h*.5-4);c.lineTo(x+9,h*.5);c.lineTo(x+5,h*.5+4);c.stroke();
    if(x>96)tag(c,labels[0],x-12,h-77,"right");
    if(x<w-96)tag(c,labels[1],x+12,h-77,"left");
  }
  points?.draw(c,v);
  if(ends) {
    const [[x1,y1],[x2,y2]]=ends.map(p=>v.screen(...p));
    c.save();
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);
    c.strokeStyle="#0c0b09cd";c.lineWidth=3.6;c.stroke();c.strokeStyle=signal;c.lineWidth=1.9;c.stroke();
    c.font='600 13px "IBM Plex Sans Condensed",sans-serif';
    c.textAlign="center";c.textBaseline="middle";
    for(const [x,y,label] of [[x1,y1,"A"],[x2,y2,"B"]]){
      c.fillStyle=signal;c.fillRect(x-11,y-11,22,22);c.strokeStyle=dark;c.lineWidth=1.2;c.strokeRect(x-11,y-11,22,22);
      c.fillStyle=dark;c.fillText(label,x,y+.5);
    }
    if(t!==null && profile) {
      const p=profile.samples[Math.round(t*(profile.samples.length-1))], [x,y]=v.screen(p.x,p.y);
      c.beginPath();c.arc(x,y,5,0,TAU);c.fillStyle=ink;c.fill();c.strokeStyle=dark;c.lineWidth=2;c.stroke();
      tag(c,p.z===null?"No data":Math.round(p.z)+" m",x,y-21);
    }
    c.restore();
  }
  if(probe && t===null && (hover || lock)) {
    const [x,y]=v.screen(...probe);
    c.save();c.translate(x,y);
    c.beginPath();c.arc(0,0,7,0,TAU);
    for(let i=0;i<4;i++){c.moveTo(5,0);c.lineTo(14,0);c.rotate(Math.PI/2);}
    c.strokeStyle="#0b1012";c.lineWidth=3.4;c.stroke();
    c.strokeStyle=lock?signal:ink;c.lineWidth=1.5;c.stroke();
    c.fillStyle=ink;c.fillRect(-1.5,-1.5,3,3);
    c.restore();
  }
  orientation(c,v);
}
