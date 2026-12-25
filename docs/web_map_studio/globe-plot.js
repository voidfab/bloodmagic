import {context,mono,number} from "./atlas.js";
import {clamp} from "./cartography.js";
import {project,unit} from "./globe-surface.js";

const signal="#ff7844";
function curve(fn,end=360){
  return Array.from({length:end+1},(_,i)=>unit(...fn(i)));
}

export function sphereLayers({places,borders}){
  const grid=[],major=[curve(i=>[i,0]),curve(i=>[0,i-90],180)];
  for(let a=-75;a<90;a+=15)if(a)grid.push(curve(i=>[i,a]));
  for(let a=-165;a<=180;a+=15)if(a)grid.push(curve(i=>[a,i-90],180));
  const edges=borders.map(row=>{
    const line=[];
    for(let i=0;i<row.length;i+=2)line.push(unit(row[i]/100,row[i+1]/100));
    return line;
  });
  const cities=places.map(([name,country,lon,lat])=>({name,country,ll:[lon,lat],xyz:unit(lon,lat)}));
  return {grid,major,edges,cities};
}

function lines(c,groups,proj,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(const row of groups){
    let prev;
    for(const point of row){
      const [x,y,z]=proj(point);
      if(prev && (z>=0)!==(prev[2]>=0)){
        const t=prev[2]/(prev[2]-z),a=prev[0]+(x-prev[0])*t,b=prev[1]+(y-prev[1])*t;
        if(z>=0)c.moveTo(a,b);else c.lineTo(a,b);
      }
      if(z>=0){
        if(!prev)c.moveTo(x,y);
        else c.lineTo(x,y);
      }
      prev=[x,y,z];
    }
  }
  c.stroke();
}

export function starField(c,w,h,x,y,r){
  let seed=49713;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  c.save();
  c.fillStyle="#cde0f7";
  for(let i=0;i<w*h/980;i++){
    const px=rnd()*w,py=rnd()*h,size=.6+.85*rnd()**4;
    c.globalAlpha=.11+.57*rnd()**3;
    if((px-x)**2+(py-y)**2>(r+4)**2)c.fillRect(px,py,size,size);
  }
  c.restore();
}

export function projectedFeatures(s,disk){
  const {c,w,h,x,y,r,m}=disk;
  const proj=p=>project(m,p,x,y,r);
  starField(c,w,h,x,y,r);
  c.save();
  c.lineJoin="round";
  const {grid,major,edges,cities}=s.layers;
  if(s.el.grid.checked){
    lines(c,grid,proj,"#d4ebfa32",.78);
    lines(c,major,proj,"#d4ebfa5e",.9);
  }
  if(s.el.borders.checked)lines(c,edges,proj,"#e1edf481",.85);
  const path=s.xyz;
  if(path.length&&s.el.route.checked){
    lines(c,[path],proj,"#171112bc",4.8);
    lines(c,[path],proj,signal,2.35);
    for(let i=1;i<10;i++){
      const [sx,sy,z]=proj(path[Math.round((path.length-1)*i/10)]);
      if(z<0)continue;
      c.fillStyle="#ffd0b3";c.beginPath();c.arc(sx,sy,1.8,0,2*Math.PI);c.fill();
    }
  }
  const occupied=[[0,0,172,86],[w-235,0,w,56],[w-54,h/2-58,w,h/2+58],[0,h-49,206,h],[w-204,h-48,w,h]];
  if(s.el.route.checked)for(let i=0;i<path.length;i+=16){
    const [u,v,z]=proj(path[i]);
    if(z>0)occupied.push([u-4,v-4,u+4,v+4]);
  }
  let count=0;
  s.visible=[];
  function marker(site,role){
    const [sx,sy,z]=proj(site.xyz);
    if(z<(role?0:.32)||sx<5||sy<5||sx>w-5||sy>h-6)return;
    const bold=!!role,text=bold?role+"  "+site.name:site.name;
    c.font=(bold?"600 12px ":"11px ")+mono;
    const tw=c.measureText(text).width+12;
    const fits=(a,b)=>a>2&&a+tw<w-2&&b>2&&b<h-23&&
      !occupied.some(([x0,y0,x1,y1])=>a<x1&&a+tw>x0&&b<y1&&b+21>y0);
    const possible=[[sx+10,sy-11],[sx-10-tw,sy-11],[sx-tw/2,sy-34],[sx-tw/2,sy+13]];
    const chosen=possible.find(([a,b])=>fits(a,b))??(bold?possible.find(([a,b])=>a>=0&&a+tw<w&&b>=0&&b+21<h):null);
    if(!chosen&&!bold)return;
    c.beginPath();c.arc(sx,sy,bold?6.5:2.4,0,Math.PI*2);
    c.fillStyle=bold?signal:"#edf5ff";c.fill();
    c.lineWidth=bold?2:1.4;c.strokeStyle="#0a1016";c.stroke();
    if(bold){c.fillStyle="#20120c";c.fillRect(sx-1.5,sy-1.5,3,3);}
    s.visible.push({site,x:sx,y:sy,label:chosen?[...chosen,tw]:null});
    if(!chosen)return;
    const [a,b]=chosen.map(Math.round);
    occupied.push([a-12,b-9,a+tw+12,b+29]);
    if(bold){c.fillStyle=signal;c.fillRect(a,b,tw,21);}
    else{
      c.lineWidth=3;c.strokeStyle="#070d10c9";c.strokeText(text,a+6,b+14);
      count++;
    }
    c.fillStyle=bold?"#110d0b":"#ebf0f2";c.fillText(text,a+6,b+14);
  }
  if(s.el.route.checked){
    marker(s.ends[0],"A");marker(s.ends[1],"B");
  }
  if(s.el.cities.checked){
    const max=Math.min(Math.floor(w*h/29000),Math.ceil(13*s.scale**1.15));
    for(const city of cities){
      if(count>=max)break;
      if(!s.el.route.checked||!s.ends.includes(city))marker(city,null);
    }
  }
  if(s.focus){
    const [sx,sy,z]=proj(s.focus.xyz);
    if(z>=0){
      c.strokeStyle="#fff";c.lineWidth=1.5;c.beginPath();c.arc(sx,sy,9,0,2*Math.PI);c.stroke();
      c.beginPath();c.arc(sx,sy,12,0,2*Math.PI);c.strokeStyle="#060b0f";c.stroke();
    }
  }
  c.restore();
}

export function paintTrack(s){
  const {c,w,h}=context(s.el.plot);
  if(!w||!h)return;
  const {route,profile,station}=s;
  c.font="10px "+mono;c.textAlign="center";c.fillStyle="#9aa9b1";
  if(!route||!route.metres){
    c.fillText(route?"Choose two different locations.":"Antipodal points have no unique great circle.",w/2,h/2);return;
  }
  if(!profile){
    // The route already has positions and distances while ETOPO is pending.
    const span=w-66,y=Math.round(h*.49),ticks=w<550?2:4;
    const X=t=>54+t*span;
    c.textAlign="left";c.fillText(s.heightError?"Elevation grid unavailable":"Loading elevation grid…",54,y-22,w-68);
    c.strokeStyle="#6693a0";c.beginPath();c.moveTo(54,y);c.lineTo(w-12,y);
    for(let i=0;i<=ticks*8;i++){
      const t=i/(ticks*8),x=X(t),major=i%8===0;
      c.moveTo(x,y);c.lineTo(x,y+(major?11:4));
      if(major){
        c.textAlign=t===0?"left":t===1?"right":"center";
        c.fillText(number(route.metres*t/1000)+(t===1?" km":""),x,y+28);
      }
    }
    c.stroke();
    if(station!=null){
      const x=X(station/(route.points.length-1));
      c.fillStyle=signal;c.fillRect(x-3,y-5,6,10);
    }
    return;
  }
  const hi=Math.max(500,Math.ceil(Math.max(...profile)/500)*500);
  const lo=Math.min(0,Math.floor(Math.min(...profile)/500)*500);
  const pad=54,n=profile.length-1,dx=w-pad-12,dy=h-34;
  const X=i=>pad+i/n*dx,Y=v=>10+(hi-v)/(hi-lo)*dy;
  const sea=Y(0);
  c.strokeStyle="#273238";c.lineWidth=1;c.beginPath();
  c.textAlign="right";c.fillStyle="#a8b4bd";c.textBaseline="middle";
  for(const v of new Set([lo,0,hi])){
    const y=Y(v);
    c.moveTo(pad,y);c.lineTo(w-12,y);
    if(v===0||(Math.abs(y-sea)>12))c.fillText(number(v),pad-9,y);
  }
  const ticks=w<550?3:6;
  for(let i=0;i<=ticks;i++){
    const u=i/ticks,x=X(n*u);
    c.moveTo(x,9);c.lineTo(x,h-23);
    c.textAlign=!i?"left":i===ticks?"right":"center";
    c.fillText(number(route.metres/1000*u)+(i===ticks?" km":""),x,h-7);
  }
  c.stroke();
  for(const [above,tint,rgb] of [[true,"#ff9a6b","255,123,65"],[false,"#70b9d8","71,173,211"]]){
    if(!above&&lo===0)continue;
    c.save();c.beginPath();c.rect(pad,above?0:sea,dx,above?sea:h-sea);c.clip();
    c.beginPath();profile.forEach((v,i)=>c.lineTo(X(i),Y(v)));
    c.strokeStyle=tint;c.lineWidth=1.6;c.stroke();
    c.lineTo(X(n),sea);c.lineTo(pad,sea);c.closePath();
    const g=c.createLinearGradient(0,sea,0,above?0:h-20);
    g.addColorStop(0,"rgba("+rgb+",.09)");g.addColorStop(1,"rgba("+rgb+",.45)");
    c.fillStyle=g;c.fill();c.restore();
  }
  if(station!=null){
    const i=clamp(station,0,n),x=X(i),y=Y(profile[i]);
    c.strokeStyle="#ebf2f6";c.beginPath();c.moveTo(x,4);c.lineTo(x,h-23);c.stroke();
    c.fillStyle="#fff";c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill();
  }
}
