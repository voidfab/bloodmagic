import {resizeCanvas} from "./profile.js";
import {ramp} from "./terrain.js";

const font='10px "JetBrains Mono",monospace';
const colors=ramp(["#39c4e8","#e8e6d6","#fe6128"]);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const palette=Array.from({length:256},(_,i)=>"rgb("+colors.slice(4*i,4*i+3).join(",")+")");
const color=(d,range)=>palette[clamp(Math.round((1+d/range)*127.5),0,255)];
const $=id=>document.getElementById("check-"+id);
const metres=x=>Number(x.toFixed(2))+" m";

export function automaticRange(p95){
  const power=10**Math.floor(Math.log10(Math.max(.01,p95)));
  return power*[1,2,2.5,5,10].find(x=>x*power>=p95);
}

// Derive a small hillshade from the native grid. The inverse transpose of
// the pixel basis converts pixel gradients into east and north slopes,
// including rotation, anisotropy and row direction.
export function reliefImage(surface){
  const {width:w,height:h,values,transform:[,a,b,,c,d]}=surface.original;
  const step=Math.ceil(Math.max(w,h)/850);
  const W=Math.ceil(w/step),H=Math.ceil(h/step),det=a*d-b*c;
  const canvas=new OffscreenCanvas(W,H),ctx=canvas.getContext("2d");
  const image=ctx.createImageData(W,H),p=image.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=Math.floor((x+.5)*w/W),j=Math.floor((y+.5)*h/H);
    const l=Math.max(0,i-step),r=Math.min(w-1,i+step),t=Math.max(0,j-step),s=Math.min(h-1,j+step);
    const z=values[j*w+i];
    if(!Number.isFinite(z))continue;
    const dx=(values[j*w+r]-values[j*w+l])/(r-l||1);
    const dy=(values[s*w+i]-values[t*w+i])/(s-t||1);
    const e=(d*dx-c*dy)/det,n=(a*dy-b*dx)/det;
    const shade=(.61*e-.61*n+.51)/Math.hypot(e,n,1);
    const v=Number.isFinite(shade)?clamp(28+55*shade,18,100):44;
    const k=(y*W+x)*4;
    p[k]=v*.89;p[k+1]=v;p[k+2]=v*1.04;p[k+3]=255;
  }
  ctx.putImageData(image,0,0);
  return canvas;
}

export function drawResiduals(surface,image,rows,chosen,range){
  const result=resizeCanvas($("spatial"));
  if(!result)return;
  const {ctx:c,w,h}=result;
  const [west,south,east,north]=surface.bounds;
  const k=Math.min(w/(east-west),h/(north-south));
  const X=x=>w/2+(x-(east+west)/2)*k,Y=y=>h/2-(y-(north+south)/2)*k;
  const {width,height,transform:[x,a,b,y,u,v]}=surface.original;
  c.save();
  c.transform(k*a,-k*u,k*b,-k*v,X(x),Y(y));
  c.drawImage(image,0,0,width,height);c.restore();
  const size=rows.length>60000?1.3:rows.length>4000?1.95:rows.length>150?3:6;
  c.save();c.globalAlpha=.95;
  // Paint the largest differences last so smaller points cannot hide them.
  for(let i=rows.length-1;i>=0;i--){
    const r=rows[i];
    c.fillStyle=color(r.delta,range);
    c.fillRect(X(r.east)-size/2,Y(r.north)-size/2,size,size);
  }
  c.restore();
  if(chosen){
    const px=X(chosen.east),py=Y(chosen.north);
    c.beginPath();c.arc(px,py,10,0,Math.PI*2);c.strokeStyle="#091016";c.lineWidth=4;c.stroke();
    c.strokeStyle="#fff";c.lineWidth=1.6;c.stroke();
    c.fillStyle=color(chosen.delta,range);c.fillRect(px-2,py-2,4,4);
  }
  // North is grid north. The scale is in projected grid metres.
  const unit=10**Math.floor(Math.log10(w*.2/k)),ideal=w*.2/(k*unit);
  const dist=unit*(ideal>=5?5:ideal>=2?2:1);
  c.font=font;c.fillStyle="#f7f7ef";c.textAlign="center";
  c.lineWidth=2;c.strokeStyle="#070c0faf";
  c.strokeText("N",w-23,21);c.fillText("N",w-23,21);
  c.beginPath();c.moveTo(w-23,26);c.lineTo(w-18,45);c.lineTo(w-23,41);c.lineTo(w-28,45);c.closePath();c.stroke();c.fill();
  if(w>=420){
    const l=w-16-dist*k;
    c.fillStyle="#070b0ece";c.fillRect(l-6,h-39,dist*k+12,28);
    c.fillStyle="#eee";c.fillRect(l,h-17,dist*k,1.5);
    c.fillText(dist>=1000?dist/1000+" km":metres(dist),w-16-dist*k/2,h-23);
  }
  $("min").textContent="≤ −"+metres(range);
  $("max").textContent="≥ +"+metres(range);
  return (px,py)=>{
    let nearest=null,min=23;
    for(const r of rows){
      const d=Math.hypot(X(r.east)-px,Y(r.north)-py);
      if(d<min){min=d;nearest=r;}
    }
    return nearest;
  };
}

export function drawHistogram(checked,range,limit){
  const result=resizeCanvas($("bins"));
  if(!result)return;
  const {ctx:c,w,h}=result,n=41;
  const bins=new Uint32Array(n);
  for(const row of checked.rows){
    if(!Number.isFinite(row.delta))continue;
    bins[clamp(Math.floor((1+row.delta/range)*n/2),0,n-1)]++;
  }
  const peak=Math.max(1,...bins),B=h-28;
  c.font=font;c.textAlign="left";c.fillStyle="#909da1";c.fillText(peak.toLocaleString("en-US"),0,10);
  c.strokeStyle="#30383b";c.lineWidth=1;
  for(let i=0;i<3;i++){const y=17+i*(B-17)/2;c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
  for(let i=0;i<n;i++){
    const bar=bins[i]*(B-17)/peak;
    c.fillStyle=color((2*i/(n-1)-1)*range,range);
    if(bins[i])c.fillRect(i*w/n,B-Math.max(1,bar),w/n-1,Math.max(1,bar));
  }
  if(limit>0 && limit<range){
    const x=w*.5*(1-limit/range);
    c.fillStyle="#05090c88";c.fillRect(x,16,w-2*x,B-16);
    c.strokeStyle="#fff";c.lineWidth=1;c.setLineDash([3,3]);c.beginPath();
    for(const at of [x,w-x]){c.moveTo(at,14);c.lineTo(at,B);}
    c.stroke();c.setLineDash([]);
  }
  c.fillStyle="#a6afb2";
  c.fillText("≤ −"+metres(range),0,h-10);
  c.textAlign="right";c.fillText("≥ +"+metres(range),w,h-10);
  c.textAlign="center";c.fillText("0",w/2,h-10);
}
