import {distance} from "./sheet-paint.js";
import {mono} from "./atlas.js";

export function along(t,metres){
  const {positions,cumulative}=t;
  let lo=1,hi=positions.length-1;
  while(lo<hi){
    const k=(lo+hi)>>1;
    if(cumulative[k]<metres)lo=k+1;else hi=k;
  }
  const prev=positions[lo-1],next=positions[lo];
  const f=Math.max(0,Math.min(1,(metres-cumulative[lo-1])/(cumulative[lo]-cumulative[lo-1]||1)));
  let dx=next[0]-prev[0];
  if(Math.abs(dx)>180)dx-=360*Math.sign(dx);
  let lon=prev[0]+dx*f;
  if(lon>180)lon-=360;
  if(lon< -180)lon+=360;
  return {index:lo,p:[lon,prev[1]+(next[1]-prev[1])*f]};
}

export class Playback{
  constructor(chart){
    this.chart=chart;
    const el=chart.el;
    el.trace.onclick=()=>{
      if(this.running)this.pause();
      else{
        if(this.fraction>=1)this.set(0);
        this.start=performance.now()-this.fraction*8000;
        this.running=true;chart.text("trace","Pause");chart.invalidate();
      }
    };
    el.seek.oninput=()=>{this.pause();this.set(+el.seek.value/1000);chart.invalidate();};
  }
  load(shape){
    this.pause();
    this.track=shape?this.chart.plan.result(shape).track:null;
    this.chart.el.scrub.hidden=!this.track?.metres;
    this.set(0);
  }
  set(f){
    this.fraction=f;
    const el=this.chart.el;
    el.seek.value=Math.round(f*1000);
    const d=distance((this.track?.metres||0)*f);
    el.seek.setAttribute("aria-valuetext",d);
    this.chart.text("progressM",d);
  }
  pause(){this.running=false;this.chart.text("trace","Trace");}
  draw(c,cam){
    if(!this.track?.metres)return;
    if(this.running){
      const f=Math.min(1,(performance.now()-this.start)/8000);
      this.set(f);
      if(f===1)this.pause();else this.chart.invalidate();
    }
    if(!this.fraction)return;
    const dist=this.track.metres*this.fraction;
    const {index,p}=along(this.track,dist),[x,y]=cam.screen(p);
    c.save();
    c.strokeStyle="#101317";c.lineWidth=5;c.fillStyle="#f6f6f3";
    c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.stroke();c.fill();
    c.lineWidth=1.5;c.strokeStyle="#ff7a40";
    c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.stroke();
    const [,py]=cam.screen(this.track.positions[index-1]);
    const off=py<y?28:-27;
    c.font="600 11px "+mono;c.textBaseline="middle";c.textAlign="center";
    const title=distance(dist),width=c.measureText(title).width+18;
    c.fillStyle="#ff8047";c.fillRect(x-width/2,y+off-11,width,22);
    c.fillStyle="#101317";c.fillText(title,x,y+off);
    c.restore();
  }
}
