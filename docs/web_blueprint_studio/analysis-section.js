// The vertical axis uses its own labelled scale to make metre-scale
// differences visible across long transects. Horizontal stationing is
// always plan distance. Missing spans are never joined.
import {label} from "./analysis-plot.js";
import {tones,rayColor} from "./analysis-color.js";
import {fmt} from "./analysis-ui.js";
import {clamp} from "./geometry.js";
const {muted,white,cut,fill,accent,highlight}=tones;
export function station(rows,t){
  let l=0,r=rows.length-1;
  while(r-l>1){const m=(l+r)>>1;if(t<rows[m].t)r=m;else l=m;}
  const a=rows[l],b=rows[r],f=(t-a.t)/(b.t-a.t);
  const mix=(v,w)=>f<1e-10?v:f>1-1e-10?w:v==null||w==null?null:v+(w-v)*f;
  return {t,xy:a.xy.map((u,i)=>mix(u,b.xy[i])),distance:mix(a.distance,b.distance),
    z:mix(a.z,b.z),other:mix(a.other,b.other),value:mix(a.value,b.value)};
}

export function chartFrame(width){
  const left=width<430?50:66,right=width-16;
  return {left,right,fraction:x=>clamp((x-left)/(right-left),0,1)};
}

export function profile(c,w,h,g,data,s,cursor=null,top=39){
  if(w<120||h<80)return;
  const {left,right}=chartFrame(w),bottom=h-24;
  const {rows,length}=data;
  const floor=s.tool==="clearance",slope=s.tool==="slope";
  let lo=Infinity,hi=-Infinity;
  for(const p of rows){
    if(p.z===null)continue;
    lo=Math.min(lo,p.z);hi=Math.max(hi,p.z);
    if(p.other!=null){lo=Math.min(lo,p.other-(floor?s.limit:0));hi=Math.max(hi,p.other);}
  }
  if(!Number.isFinite(lo)){
    label(c,"No elevations on this line",w/2,h/2+12,muted,"center");
    return;
  }
  const span=Math.max(hi-lo,.1);
  hi+=span*.08;lo-=span*.09;
  const x=t=>left+t*(right-left),y=z=>bottom-(bottom-top)*(z-lo)/(hi-lo);
  const count=w<430?3:w<720?5:8;
  c.strokeStyle="#23343e";c.lineWidth=1;c.beginPath();
  for(let i=0;i<=count;i++){
    c.moveTo(x(i/count),top-2);c.lineTo(x(i/count),bottom);
  }
  const n=bottom-top<100?2:4;
  for(let i=0;i<=n;i++){
    const z=lo+(hi-lo)*i/n;
    c.moveTo(left,y(z));c.lineTo(right,y(z));
    label(c,(g.zero+z).toFixed(span<2?2:1),left-7,y(z),muted,"right",w<430?9:10);
  }
  c.stroke();
  for(let i=0;i<=count;i++){
    const m=i===0?"A · 0 m":i===count?"B · "+fmt(length,1)+" m":fmt(length*i/count,length<10?1:0);
    label(c,m,x(i/count),bottom+13,i===0?highlight:i===count?white:muted,i===0?"left":i===count?"right":"center",10);
  }
  const terrain=new Path2D(),area=new Path2D(),reference=new Path2D(),limit=new Path2D();
  const good=new Path2D(),bad=new Path2D();
  function patch(path,l,r){
    path.moveTo(x(l.t),y(l.z));path.lineTo(x(r.t),y(r.z));
    path.lineTo(x(r.t),y(r.other-(floor?s.limit:0)));
    path.lineTo(x(l.t),y(l.other-(floor?s.limit:0)));path.closePath();
  }
  for(let i=0;i<rows.length;i++){
    const p=rows[i],a=rows[i-1],b=rows[i+1],u=x(p.t);
    if(p.other!=null){
      const draw=a?.other!=null?"lineTo":"moveTo";
      reference[draw](u,y(p.other));
      if(floor)limit[draw](u,y(p.other-s.limit));
    }
    if(p.z===null)continue;
    if(a?.z!=null)terrain.lineTo(u,y(p.z));
    else{terrain.moveTo(u,y(p.z));area.moveTo(u,bottom);}
    area.lineTo(u,y(p.z));
    if(b?.z==null)area.lineTo(u,bottom);
    if(!a?.inside||!p.inside||a.z==null||a.value==null||p.value==null)continue;
    if(slope){
      const l=x(a.t),left=a.value>s.slope,right=p.value>s.slope;
      const split=left===right?u:l+(u-l)*(s.slope-a.value)/(p.value-a.value);
      c.fillStyle=left?cut:fill;c.fillRect(l,bottom-2,split-l+.25,2);
      if(split<u){c.fillStyle=right?cut:fill;c.fillRect(split,bottom-2,u-split+.25,2);}
    }else if(a.other!=null&&p.other!=null){
      const left=a.value>=0?good:bad,right=p.value>=0?good:bad;
      if(left===right)patch(left,a,p);
      else{
        const t=a.t+(p.t-a.t)*a.value/(a.value-p.value);
        const q=station([a,p],t);
        patch(left,a,q);patch(right,q,p);
      }
    }
  }
  c.fillStyle="#47728d38";c.fill(area);
  c.fillStyle="#39cfce42";c.fill(good);
  c.fillStyle="#ff724f6b";c.fill(bad);
  c.strokeStyle="#d4edf0";c.lineWidth=1.6;c.stroke(terrain);
  c.strokeStyle=accent;c.lineWidth=1.35;c.stroke(reference);
  if(floor){c.setLineDash([4,3]);c.strokeStyle=highlight;c.stroke(limit);c.setLineDash([]);}
  if(data.ray){
    const q=station(rows,data.ray.t);
    if(q.z!=null){
      const u=x(q.t),v=y(q.z);
      c.strokeStyle=rayColor(data.ray.gap,s.band);c.beginPath();c.moveTo(u,v);c.lineTo(u,y(q.other));c.stroke();
      c.fillStyle=c.strokeStyle;c.fillRect(u-3,v-3,6,6);
    }
  }
  if(cursor!=null){
    const p=station(rows,cursor),u=x(cursor);
    c.strokeStyle=highlight;c.lineWidth=1.3;
    c.beginPath();c.moveTo(u,top-3);c.lineTo(u,bottom);c.stroke();
    if(p.z!=null){c.fillStyle=highlight;c.fillRect(u-3,y(p.z)-3,6,6);}
  }
}
