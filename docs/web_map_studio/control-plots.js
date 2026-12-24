import {resizeCanvas} from "./profile.js";
import {heightPair} from "./reference.js";

const ink="#ebeeef",mute="#9ea9ad",line="#31393d",orange="#ff713d";
const font='11px "JetBrains Mono", monospace';
const $=id=>document.getElementById("control-"+id);
export const sign=(n,digits=2)=>(n>0?"+":"")+n.toFixed(digits).replace(/^-/,"−");
export const fmt=(n,digits=3)=>Number.isFinite(n)?n.toFixed(digits)+" m":"—";
const text=(id,value)=>{$(id).textContent=value;};

function path(c,x,y,a,b){
  c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
}

function vector(r) {
  const canvas=resizeCanvas($("vector"));
  if(!canvas)return;
  const {ctx:c,w,h}=canvas;
  const x=w/2,y=h/2+4,d=Math.min(w-12,h-26)/2;
  if(d<=0)return;
  c.save();c.translate(x,y);
  c.strokeStyle=line;c.lineWidth=1;
  for(const radius of [d/2,d]){
    c.beginPath();c.arc(0,0,radius,0,2*Math.PI);c.stroke();
  }
  c.strokeStyle="#465055";
  path(c,0,-d-4,0,d+4);path(c,-d-4,0,d+4,0);
  c.fillStyle=mute;c.font=font;c.textAlign="center";c.fillText("N",0,-d-8);
  c.fillStyle=ink;c.fillRect(-2,-2,4,4);
  if(r && r.horizontal>1e-6){
    const scale=d*.92/r.horizontal,dx=r.out.east*scale,dy=-r.out.north*scale;
    c.lineWidth=1.8;c.strokeStyle=orange;path(c,0,0,dx,dy);
    c.translate(dx,dy);c.rotate(Math.atan2(dy,dx));
    c.fillStyle=orange;c.beginPath();c.moveTo(4,0);c.lineTo(-6,-4);c.lineTo(-4,0);c.lineTo(-6,4);c.fill();
  }
  c.restore();
}

// Constant latitude section through the NAD83(2011) position. Use the
// prime vertical radius of GRS 80 to scale along-parallel metres.
export function transect(models,nad,halfMetres=12000){
  if(!nad || nad.epoch!==2010)return [];
  const phi=nad.lat*Math.PI/180;
  const perDegree=6378137*Math.cos(phi)*Math.PI/180/Math.sqrt(1-0.00669438002290*Math.sin(phi)**2);
  return Array.from({length:241},(_,i)=>{
    const east=halfMetres*(i/120-1),lon=nad.lon+east/perDegree;
    const h=heightPair(models,{...nad,lon});
    const change=h?.geoid12b && h.geoid18 ? (h.geoid12b.n-h.geoid18.n)*100 : null;
    return {lon,lat:nad.lat,east,change};
  });
}

function chart(series,cursor){
  const canvas=resizeCanvas($("track"));
  if(!canvas)return;
  const {ctx:c,w,h}=canvas;
  const values=series.map(p=>p.change).filter(Number.isFinite);
  c.font=font;c.textAlign="center";c.fillStyle=mute;
  if(!values.length){
    c.fillText("Both grids and epoch 2010.00 required",w/2,h/2);return;
  }
  const L=45,R=w-28,T=12,B=h-26;
  const min=Math.min(...values),max=Math.max(...values),span=Math.max(.2,max-min);
  const lo=min-span*.14,hi=max+span*.14;
  const x=i=>L+(R-L)*i/(series.length-1),y=v=>B-(v-lo)*(B-T)/(hi-lo);
  c.lineWidth=1;
  for(let i=0;i<5;i++){
    const j=(series.length-1)*i/4,t=x(j);
    c.strokeStyle=line;path(c,t,T,t,B);
    c.fillStyle=mute;c.textAlign="center";
    c.fillText(i===2?"Station":Math.abs(series[j].east/1000)+" km "+(i<2?"W":"E"),t,B+18);
  }
  const step=[.05,.1,.2,.25,.5,1,2,5,10,20,50,100,200,500,1000,2000,5000,10000].find(v=>v>=(hi-lo)/4)??20000;
  c.textAlign="right";
  for(let v=Math.ceil(lo/step)*step;v<=hi;v+=step){
    c.strokeStyle=line;path(c,L,y(v),R,y(v));
    c.fillText(v.toFixed(step<.1 || step===.25?2:1),L-8,y(v)+4);
  }
  const fill=c.createLinearGradient(0,T,0,B);fill.addColorStop(0,"#f6794040");fill.addColorStop(1,"#f6794002");
  let start=0;
  for(let j=0;j<=series.length;j++){
    if(j<series.length && series[j].change!==null)continue;
    if(start<j){
      c.beginPath();
      for(let i=start;i<j;i++)c.lineTo(x(i),y(series[i].change));
      c.strokeStyle=orange;c.lineWidth=1.7;c.stroke();
      c.lineTo(x(j-1),B);c.lineTo(x(start),B);c.closePath();c.fillStyle=fill;c.fill();
    }
    start=j+1;
  }
  const index=cursor??120,point=series[index],px=x(index);
  c.strokeStyle="#eaededaf";c.lineWidth=1;c.setLineDash([3,3]);path(c,px,T,px,B);c.setLineDash([]);
  if(point.change!==null){
    c.beginPath();c.arc(px,y(point.change),4,0,2*Math.PI);
    c.fillStyle=ink;c.fill();c.strokeStyle="#111315";c.stroke();
  }
  if(cursor!==null)text("difference",point.change!==null?sign(point.change)+" cm":"No data");
}

export class ControlPlots {
  constructor(onCursor){
    this.index=null;
    this.series=[];
    this.onCursor=onCursor;
    const track=$("track");
    track.onpointermove=e=>{
      const b=track.getBoundingClientRect();
      this.select(Math.round(240*(e.clientX-b.left-45)/(b.width-73)));
    };
    track.onpointerleave=track.onblur=()=>this.select(null);
    track.onkeydown=e=>{
      if(e.key==="ArrowLeft" || e.key==="ArrowRight")this.select((this.index??120)+(e.key==="ArrowRight"?1:-1));
      else if(e.key==="Escape" || e.key==="Home")this.select(null);
      else return;
      e.preventDefault();e.stopPropagation();
    };
  }
  select(i){
    if(!this.series.length)return;
    this.index=i===null?null:Math.min(240,Math.max(0,i));
    this.onCursor(this.series[this.index]);
    this.drawChart();
  }
  drawChart(){
    const d=this.solution?.difference;
    text("difference",Number.isFinite(d)?sign(d*100)+" cm":"—");
    chart(this.series,this.index);
  }
  update(r,models){
    this.solution=r;
    this.series=transect(models,r?.nad);
    this.index=null;
    text("shift",fmt(r?.horizontal));
    for(const [key,val] of [["east",r?.out.east],["north",r?.out.north],["up",r?.delta]]){
      text(key,Number.isFinite(val)?sign(val,3)+" m":"—");
    }
    this.draw();
  }
  draw(){
    vector(this.solution);this.drawChart();
  }
}
