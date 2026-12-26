import {surface,scrub,iso,number,blue,grid,white,dim,hot,clamp} from "./drawing.js";
import {nearestRecord,sample as reading} from "./observations.js";

export const palette=[blue,"#ffae6c","#80dbb7","#d5baff","#efa3a0","#f6da76"];
const ticksFormat=new Intl.NumberFormat("en-US",{maximumSignificantDigits:4});
const short=n=>Math.abs(n)>=1e6||Math.abs(n)>0&&Math.abs(n)<.001?n.toExponential(1):ticksFormat.format(Number(n.toPrecision(4)));
const none=0xffffffff;
const tickLabel=(t,span)=>span>=365*86400000?iso(t).slice(0,7):span>=2*86400000?iso(t).slice(5,10):
  span>=600000?iso(t).slice(11,16):span>=10000?iso(t).slice(11,19):iso(t).slice(14,23);

export function timeTicks(start,end,target){
  const span=end-start;
  if(!span)return [start];
  const unit=Math.max(1,span/target);
  const step=[1,2,5,10,20,50,100,250,500,1000,2000,5000,10000,15000,30000,60000,120000,
    300000,600000,900000,1800000,3600000,7200000,10800000,14400000,21600000,43200000,
    86400000,172800000,259200000,604800000,1209600000,2592000000].find(d=>d>=unit)??Math.ceil(unit/86400000)*86400000;
  const result=[];
  for(let t=Math.ceil(start/step)*step;t<=end;t+=step)result.push(t);
  return result.length?result:[start];
}

export const traceInset=w=>w<450?52:62;

export function trace(canvas,kernel,choose,{exact=false}={}){
  let geom,cache;
  function draw(ch,start,end,cursor,marker=null,colour=blue){
    const {c,w,h,d,box,line,ring,text}=surface(canvas);
    const x0=traceInset(w),base=h-23,width=Math.max(1,w-x0-24);
    const ticks=w<420?4:7,span=end-start;
    const x=t=>x0+width*(span?(t-start)/span:.5);
    const bins=Math.max(1,Math.min(Math.round(width*d),16384));
    if(!cache||cache.ch!==ch||cache.start!==start||cache.end!==end||bins!==cache.bins){
      cache={ch,start,end,bins,data:kernel.envelope(ch,start,end,bins)};
    }
    const data=cache.data,{columns,count,low,high}=data;
    const index=nearestRecord(ch,cursor),r=reading(ch,index);
    geom={ch,start,span,width,x0,index};
    const min=count?ch.values[low]:0,max=count?ch.values[high]:1;
    const step=max>min?max-min:Math.max(Math.abs(min)*.06,1);
    const pad=max>min ? .065:.5;
    const bottom=min>=0?Math.max(0,min-step*pad):min-step*pad;
    const top=max+step*pad;
    const y=v=>base-(v-bottom)/(top-bottom)*(base-10);
    const nt=Math.min(ticks,Math.max(1,Math.floor(width/(span<600000?83:61))));
    for(const t of timeTicks(start,end,nt)){
      const u=x(t);
      line(u,9,u,base);
      text(tickLabel(t,span),u,h-7,dim,u>w-30?"right":"center",10);
    }
    const divisions=clamp(Math.floor(h/37),2,6);
    const stride=(top-bottom)/divisions;
    const decade=10**Math.floor(Math.log10(stride));
    const tick=decade*[1,2,2.5,5,10].find(n=>n*decade>=stride*.86);
    const first=Math.ceil(bottom/tick-1e-9);
    for(let i=0;i<=divisions+2;i++){
      const v=(first+i)*tick;
      if(v>top+tick*1e-9)break;
      line(x0,y(v),x0+width,y(v),grid);
      if(count)text(short(v),x0-8,y(v),dim,"right",10);
    }
    if(!count)text("NO READINGS",x0+width/2,base/2,dim,"center",11);
    c.save();
    c.beginPath();c.rect(x0-6,0,width+12,base+6);c.clip();
    const grad=c.createLinearGradient(0,0,0,base);
    grad.addColorStop(0,colour+"48");grad.addColorStop(1,colour+"05");
    const sample=i=>[x(Number(ch.times[i])),y(ch.values[i])];
    let begin,last;
    function finish(){
      if(begin===undefined)return;
      if(begin===last)box(...sample(begin).map(v=>v-1),2,2,colour);
      else{
        c.strokeStyle=colour;c.lineWidth=1.5;c.stroke();
        c.lineTo(x(Number(ch.times[last])),base);c.lineTo(x(Number(ch.times[begin])),base);
        c.closePath();c.fillStyle=grad;c.fill();
      }
      begin=undefined;
    }
    for(let j=0;j<columns.length;j+=5){
      const a=columns[j];
      if(a===none)continue;
      const b=columns[j+1],e=columns[j+2],z=columns[j+3],flags=columns[j+4];
      if(flags)finish();
      if(flags&2){
        for(const pos of [a,b,e,z]){const [u,v]=sample(pos);box(u-1,v-1,2,2,colour)}
        continue;
      }
      if(begin===undefined){begin=a;c.beginPath();c.moveTo(...sample(a))}
      else c.lineTo(...sample(a));
      if(z!==a){
        c.lineTo(...sample(Math.min(b,e)));c.lineTo(...sample(Math.max(b,e)));
        c.lineTo(...sample(z));
      }
      last=z;
    }
    finish();
    if(marker!=null&&marker>=start&&marker<=end){
      line(x(marker),4,x(marker),base,hot,1.3);
      const before=x(marker)>x0+60;
      text("RAY",x(marker)+(before?-7:7),9,hot,before?"right":"left",10);
    }
    const match=(exact?r.t===cursor:Math.abs(r.t-cursor)<=ch.interval/2)&&r.t>=start&&r.t<=end&&Number.isFinite(r.value);
    if(cursor>=start&&cursor<=end)line(x(cursor),4,x(cursor),base,colour);
    if(match)ring(x(r.t),y(r.value),4,white,1.4,"#060c12");
    c.restore();
    canvas.setAttribute("aria-label",ch.label+", "+(match?number(r.value)+" "+ch.unit+" at "+iso(r.t):"no nearby reading")+". Use the arrow keys to read other samples.");
    return {data,r:match?r:null,index};
  }
  scrub(canvas,(u)=>{
    if(!geom)return;
    const {ch,start,span,width,x0}=geom;
    const i=nearestRecord(ch,start+clamp((u-x0)/width,0,1)*span);
    choose(ch,i);
  },dir=>{
    if(!geom)return;
    const {ch,index}=geom;
    choose(ch,clamp(index+(dir==="Right"||dir==="Up"?1:-1),0,ch.times.length-1));
  });
  draw.clear=()=>{geom=cache=null;};
  return draw;
}
