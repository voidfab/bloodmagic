import {mono,context,number} from "./atlas.js";
import {clamp} from "./cartography.js";
import {planetOrbit,sectors} from "./stellar.js";
import {starField} from "./globe-plot.js";

const orange="#ff7944",ice="#a4d2e5",black="#080b0e",white="#f1efea",tau=2*Math.PI;

function circle(c,x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function path(c,pts,stroke,width=1,fill=null){
  c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}

export function discOverlay(s,c,v){
  const {catalog:{hubs,cells},route,hub}=s;
  const {w,h,k,project}=v;
  c.save();
  if(s.el.regions.checked){
    for(const [i,cell] of s.territories.entries()){
      const border=cell.map(([x,z])=>project([x,0,z]));
      path(c,border,"#a2d5ec6b",.7,i%2===0?"#83a9bc12":"#96d6e303");
    }
    if(w>680){
      c.textAlign="center";c.fillStyle="#bdd5eae6";c.lineWidth=3;c.strokeStyle="#05090dad";c.font="10px "+mono;
      for(const [i,[x,z]] of cells.entries()){
        const [a,b]=project([x,0,z]);c.strokeText(sectors[i].toUpperCase(),a,b);c.fillText(sectors[i].toUpperCase(),a,b);
      }
    }
  }
  if(s.el.rings.checked){
    for(let r=10;r<=50;r+=10){
      const pts=Array.from({length:181},(_,i)=>project([r*Math.cos(i*tau/180),0,r*Math.sin(i*tau/180)]));
      path(c,pts,"#bfdefc3d",.8);
    }
    for(let a=0;a<tau;a+=tau/12)path(c,[project([0,0,0]),project([50*Math.cos(a),0,50*Math.sin(a)])],"#bfdefc3d",.8);
  }
  const points=hubs.map(h=>project(h.xyz));
  const plotted=route.hops.map(i=>points[i]);
  if(s.el.lanes.checked){
    c.beginPath();
    for(const [a,b] of route.links){c.moveTo(...points[a].slice(0,2));c.lineTo(...points[b].slice(0,2));}
    c.strokeStyle="#91cbe66b";c.lineWidth=1;c.stroke();
  }
  const inRoute=s.el.route.checked?route.hops:[];
  if(inRoute.length){
    c.lineJoin="round";path(c,plotted,"#090b0ed0",5);path(c,plotted,orange,2.25);
    for(let i=1;i<plotted.length;i++){
      const [x,y]=plotted[i-1],[u,t]=plotted[i];
      c.save();c.translate((x+u)/2,(y+t)/2);c.rotate(Math.atan2(t-y,u-x));
      path(c,[[-4,-4],[1,0],[-4,4]],"#ffd6b9",1.65);c.restore();
    }
  }
  const order=[...new Set([s.startId,s.endId,hub?.id,...inRoute,...hubs.map(h=>h.id)])].filter(i=>i!=null);
  const taken=[[0,0,166,86],[w-200,0,w,66],[w-54,h/2-62,w,h/2+62],[0,h-60,225,h],[w-152,h-53,w,h]];
  s.pickList=[];let labels=0;
  for(const i of order){
    const [x,y]=points[i],from=s.startId===i,end=s.endId===i;
    const active=hub?.id===i,hit=s.hot===i;
    const hot=active||hit,emphasis=s.el.route.checked&&(from||end||inRoute.includes(i));
    if(!s.el.relays.checked&&!emphasis)continue;
    if(x<0||x>w||y<0||y>h)continue;
    if(emphasis)circle(c,x,y,6.1,black,orange,1.65);
    circle(c,x,y,emphasis?3:3.6,emphasis?orange:ice,emphasis?null:black,1.65);
    if(hot)circle(c,x,y,10,null,white,1.5);
    const target={x,y,i};
    s.pickList.push(target);
    if(!s.el.labels.checked||(!emphasis&&!hot&&labels>=Math.max(5,w/96)))continue;
    const important=hot||emphasis;
    c.font=(important?"600 12px ":"11px ")+mono;
    c.textAlign="left";c.textBaseline="middle";
    const text=hubs[i].name,tw=c.measureText(text).width+12;
    const can=(a,b)=>a>2&&b>2&&a+tw<w-2&&b+20<h-2&&
      !taken.some(([x0,y0,x1,y1])=>a<x1&&a+tw>x0&&b<y1&&b+20>y0)&&
      !points.some(([px,py])=>px+7>a&&px-7<a+tw&&py+7>b&&py-7<b+20);
    const choices=[[x-tw/2,y-33],[x-tw/2,y+13],[x+12,y-10],[x-tw-12,y-10]];
    const best=choices.find(([a,b])=>can(a,b));
    if(!best)continue;
    const [a,b]=best.map(Math.round);
    taken.push([a-5,b-5,a+tw+5,b+24]);
    target.box=[a,b,tw];
    const solid=(from||end)&&emphasis;
    c.fillStyle=solid?orange:important?"#0b1014ed":"#090c11c2";
    c.fillRect(a,b,tw,20);
    c.fillStyle=solid?black:important?white:"#c0d6e4";c.fillText(text,a+6,b+10.5);labels++;
  }
  if(!s.hub){
    const [x,y]=project(s.sys.xyz);
    circle(c,x,y,8,null,white,1.5);circle(c,x,y,10,null,black);
  }
  c.restore();
  s.text("scale",number(10*k,0)+" px / 10 kly");
}

const planetColours=["#ac9d8b","#4889af","#bc9368","#d9c499","#b1d3e2","#c57542","#ef4826"];
export function sphere(c,x,y,r,planet,theta=0){
  c.save();c.translate(x,y);
  if(planet.rings){
    c.beginPath();c.ellipse(0,0,r*1.86,r*.42,-.25,0,tau);
    c.lineWidth=Math.max(1,r*.27);c.strokeStyle="#eed6a996";c.stroke();
  }
  c.save();
  circle(c,0,0,r,planetColours[planet.kind]);c.clip();
  c.rotate(-.18);
  for(let i=-10;i<12;i++){
    const u=(Math.sin(37.92*i+planet.au)*.5+.5);
    c.fillStyle=i%2?"#ffffff26":"#1b192847";
    if([2,3].includes(planet.kind))c.fillRect(-r,i*r*.1,2*r,r*(.03+.16*u));
    else{
      c.beginPath();c.ellipse((u-.5)*r*1.9,r*.095*i,r*.39*u,r*.12,.15,.0,tau);c.fill();
    }
  }
  c.rotate(theta+.18);
  const light=c.createRadialGradient(-.75*r,-.18*r,.02*r,-.69*r,-.08*r,1.55*r);
  light.addColorStop(0,"#ffefd797");light.addColorStop(.34,"#fff1e600");
  light.addColorStop(.68,"#0d182376");light.addColorStop(.92,"#010509f4");
  light.addColorStop(1,"#080912ff");c.fillStyle=light;c.fillRect(-2*r,-2*r,4*r,4*r);c.restore();
  if(planet.rings){
    c.beginPath();c.ellipse(0,0,r*1.86,r*.42,-.25,0,Math.PI);c.stroke();
  }
  c.restore();
}

export function orbitalOverlay(s,c,v){
  const {sys,planet,elapsed,el}=s,{w,h,k,project}=v;
  const planets=sys.planets,outer=planets.at(-1).au*1.17;
  const compress=el.compress.checked;
  const radial=r=>compress?Math.sqrt(r/outer)*50:r/outer*50;
  const local=([x,z],i)=>{
    const r=Math.hypot(x,z),angle=Math.atan2(z,x)+i*2.12,dist=radial(r);
    return project([Math.cos(angle)*dist,0,Math.sin(angle)*dist]);
  };
  c.fillStyle="#04070c";c.fillRect(0,0,w,h);
  starField(c,w,h,-10,-10,0);
  const [x,y]=project([0,0,0]);
  if(el.zone.checked && radial(sys.outer)<=110){
    c.beginPath();
    for(const a of [sys.inner,sys.outer]){
      const r=radial(a);
      if(r>110)continue;
      for(let i=0;i<=150;i++){
        const t=i*tau/150,[px,py]=project([Math.cos(t)*r,0,Math.sin(t)*r]);
        if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
      }
      c.closePath();
    }
    c.fillStyle="#549e9e31";c.fill("evenodd");c.strokeStyle="#8ad2cc50";c.lineWidth=1;c.stroke();
  }
  s.pickList=[];
  const bodies=planets.map((p,i)=>{
    const points=Array.from({length:161},(_,j)=>local(planetOrbit(p,j*tau/160),i));
    path(c,points,i===planet?"#f97b4dc9":"#8ba2b263",i===planet?1.5:1);
    const f=i*2.39996+1.05+elapsed/p.period*tau,[u,v,z]=local(planetOrbit(p,f),i);
    return {x:u,y:v,z,i,p};
  });
  const glow=clamp(k*16,70,285);
  const star=c.createRadialGradient(x,y,0,x,y,glow);
  const col=sys.temp<4600?"#ff9250":sys.temp>7800?"#72bcff":"#ffce83";
  star.addColorStop(0,"#fff");star.addColorStop(.09,col);star.addColorStop(.22,col+"6b");
  star.addColorStop(.53,col+"13");star.addColorStop(1,col+"00");
  circle(c,x,y,glow,star);circle(c,x,y,glow*.085,"#fffdf3");
  path(c,[[x-glow,y],[x+glow,y]],col+"5f");
  c.font="11px "+mono;c.textBaseline="middle";c.textAlign="center";
  for(const body of bodies.sort((a,b)=>a.z-b.z)){
    const {x:u,y:v,i,p}=body;
    const r=clamp(4+3*Math.sqrt(p.radius),5,17)*clamp(k/8,.75,1.75);
    sphere(c,u,v,r,p,Math.atan2(v-y,u-x));
    if(i===planet)circle(c,u,v,r+7,null,orange,1.6);
    s.pickList.unshift(body);
    if(el.names.checked){
      const key=String(i+1).padStart(2,"0");
      c.lineWidth=3;c.strokeStyle="#080b0e";c.strokeText(key,u,v+r+19);
      c.fillStyle=i===planet?orange:white;c.fillText(key,u,v+r+19);
    }
  }
  s.text("scale",compress?"√ AU · symbols enlarged":"AU · symbols enlarged");
}

export function flightPlan(s){
  const {c,w,h}=context(s.el.plot);
  if(!w||!h)return;
  const legs=s.route.legs;
  s.stations=[];
  c.textAlign="center";c.textBaseline="middle";c.font="11px "+mono;
  const y=h*.48;
  if(s.system){
    const n=s.sys.planets.length,dx=w/n;
    for(const [i,p] of s.sys.planets.entries()){
      const x=(i+.5)*dx;
      s.stations.push({x,i});
      if(i===s.planet){c.fillStyle="#1a1e21";c.fillRect(i*dx+2,2,dx-4,h-4);}
      const r=clamp(Math.sqrt(p.radius)*7+4,8,Math.min(25,dx*.21));
      sphere(c,x,y-4,r,p);
      c.fillStyle=i===s.planet?orange:white;
      c.fillText((i+1)+(dx>98?" · "+p.type:""),x,12);
      if(dx>57)c.fillText(p.au.toFixed(2)+(dx>74?" AU":""),x,h-12);
    }
    return;
  }
  if(legs.length===0){
    c.fillStyle=white;c.fillText("No path within the jump limit.",w/2,y-8);
    c.fillStyle=orange;c.fillText("Increase range to reconnect.",w/2,y+13);return;
  }
  if(legs.length===1){c.fillStyle=white;c.fillText("Start and end coincide.",w/2,y);return;}
  const pad=w<510?24:56;
  const tiny=w/legs.length<77;
  const xs=legs.map(({total},i)=>pad+(w-pad*2)*(tiny?i/(legs.length-1):total/legs.at(-1).total));
  path(c,[[pad,y],[w-pad,y]],"#943e24",2);
  for(const [i,{hub,distance,total}] of legs.entries()){
    const x=xs[i],selected=s.hot===hub.id||s.hub?.id===hub.id;
    s.stations.push({x,i:hub.id});
    if(i>0){
      const mid=(xs[i-1]+x)/2;
      path(c,[[mid-4,y-4],[mid+1,y],[mid-4,y+4]],orange,1.5);
      c.fillStyle="#aab5bd";c.font="10px "+mono;
      if(x-xs[i-1]>85)c.fillText(number(distance,2)+" kly",mid,y-14);
    }
    circle(c,x,y,6,black,orange,2);circle(c,x,y,2.2,orange);
    if(selected)circle(c,x,y,10,null,white,1.5);
    c.fillStyle=selected?orange:white;c.font="600 12px "+mono;
    c.fillText(tiny?"H"+hub.id:hub.name,x,Math.max(10,y-34));
    c.fillStyle="#adbbc5";c.font="10px "+mono;
    c.fillText(number(total,tiny?0:1)+(tiny?"":" kly"),x,Math.min(h-10,y+33));
  }
}
