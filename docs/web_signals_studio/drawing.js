export const $=id=>document.getElementById(id);
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const white="#ebf4f8",dim="#9baeb9",blue="#76dbff",hot="#ffae6c",grid="#233139";
export const iso=t=>new Date(t).toISOString();
const decimal=new Intl.NumberFormat("en-US",{maximumFractionDigits:5});
const calendar=new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",year:"numeric"});
export const number=n=>n!==0&&(Math.abs(n)<.001||Math.abs(n)>=1e7)?n.toExponential(3):decimal.format(n);
export const date=t=>calendar.format(t).toUpperCase();
export const time=t=>iso(t).slice(11,19)+' UTC';
export const bearing=n=>(Math.round(n*10)%3600/10).toFixed(1).padStart(5,'0')+'°';

const plates=new WeakMap();
export function sheet(w,h,d=2){
  const canvas=document.createElement("canvas");
  canvas.width=w*d;canvas.height=h*d;
  plates.set(canvas,{w,h,d});
  return canvas;
}

export function surface(id){
 const canvas=typeof id==="string"?$(id):id,c=canvas.getContext("2d");
 const {w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,window.devicePixelRatio)}=plates.get(canvas)??{};
 const cols=Math.round(w*d),rows=Math.round(h*d),font='"JetBrains Mono",monospace';
 if(canvas.width!==cols||canvas.height!==rows){canvas.width=cols;canvas.height=rows}
 c.setTransform(d,0,0,d,0,0);
 c.clearRect(0,0,w,h);
 c.textBaseline='middle';
 const text=(s,x,y,colour=dim,align='left',size=10)=>{c.font=size+'px '+font;c.textAlign=align;c.fillStyle=colour;c.fillText(s,x,y)};
 const line=(x,y,u,v,colour=grid,r=1)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=r;c.strokeStyle=colour;c.stroke()};
 const ring=(x,y,r,colour,width=1,fill)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=width;c.strokeStyle=colour;if(fill){c.fillStyle=fill;c.fill()}c.stroke()};
 const box=(x,y,w,h,colour)=>{c.fillStyle=colour;c.fillRect(x,y,w,h)};
 return {c,w,h,d,text,line,ring,box};
}

export function scrub(el,move,key,origin=()=>null){
  let start;
  const drag=e=>{
    const rect=el.getBoundingClientRect();
    move(e.clientX-rect.left,e.clientY-rect.top,start);
  };
  el.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    start=origin();
    el.setPointerCapture(e.pointerId);
    drag(e);
  };
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))drag(e)};
  el.onkeydown=e=>{
    if(e.key.startsWith("Arrow")){
      e.preventDefault();
      key(e.key.slice(5));
    }
  };
}
