import {stops} from "./screen.js";
import {drawFlow} from "./flow.js";
import {anchor,offset} from "./station.js";
import {profileBox} from "./plate.js";
import {clamp,tau} from "./geometry.js";

const white="#edf1ef",gray="#98a6b3",rule="#506170",black="#04070a";
const type={display:'"IBM Plex Sans Condensed"',mono:'"JetBrains Mono"'};
const padded=(x,n=3)=>String(Math.round(x)).padStart(n,"0");

function pen(ctx) {
  function path(color,width=1){
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function line(x,y,x1,y1,color,width){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);path(color,width);
  }
  function dot(x,y,r,color,outline=false){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);
    if(outline)path(color);
    else {ctx.fillStyle=color;ctx.fill();}
  }
  function label(text,x,y,size,color=white,align="left",display=false) {
    ctx.font=(display?"600 ":"400 ")+size+"px "+(display?type.display:type.mono);
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(text,x,y);
  }
  return {line,dot,label,path};
}

function compass(ctx,x,y,yaw,colors,small){
  const {line,dot,label}=pen(ctx),r=small?18:30;
  dot(x,y,r,rule,true);
  for(let i=0;i<36;i++){
    const a=tau*i/36+yaw,b=i%9?2:6;
    line(x+(r-b)*Math.cos(a),y+(r-b)*Math.sin(a),x+r*Math.cos(a),y+r*Math.sin(a),i%9?rule:gray);
  }
  const c=Math.cos(yaw),s=Math.sin(yaw);
  label("N",x+(r+11)*s,y-(r+11)*c+3,10,white,"center");
  ctx.save();ctx.translate(x,y);ctx.rotate(yaw);
  for(const d of [-1,1]){
    ctx.beginPath();ctx.moveTo(0,d*r*.64);ctx.lineTo(5,0);ctx.lineTo(-5,0);ctx.closePath();
    ctx.fillStyle=d<0?colors.spot:rule;ctx.fill();
  }
  ctx.restore();
}

// One metre parallel to the camera's right vector projects to zoom/span
// pixels at any pitch. Keep a round length between about 80 and 170 px.
function ruler(ctx,v,scene,x,y) {
  const {line,label}=pen(ctx);
  const metres=174*scene.span/v.zoom;
  const unit=10**Math.floor(Math.log10(metres));
  const n=[10,5,2.5,2,1].find(i=>i*unit<=metres)*unit;
  const w=n*v.zoom/scene.span;
  line(x,y,x+w,y,rule);
  for(let i=0;i<=20;i++){
    const a=x+w*i/20;
    line(a,y,a,y+(i%5?4:10),i%5?rule:gray);
  }
  label("0",x,y+24,10,gray);
  label(Number(n.toPrecision(3))+" m",x+w,y+24,10,gray,"right");
}

function key(ctx,v,scene,probe,colors,x,y,small){
  if(scene.floors||v.plan<.05||v.height<380)return;
  const {label,dot,line}=pen(ctx);
  ctx.save();
  ctx.globalAlpha=v.plan;
  const compact=small||v.height<560||v.width<890;
  const interval=scene.interval;
  if(v.matrix>.5){
    const {height,log,values,n}=scene.dots;
    const i=Math.min(n-1,Math.floor(probe.u*n)),j=Math.min(n-1,Math.floor(probe.v*n));
    const value=values[j*n+i]*scene.span+(scene.zero??0);
    const title="CELL MEAN"+(log?"  /  LOG":"");
    if(compact){
      if(v.height>500&&v.width<560)label(title+"   "+value.toFixed(1)+" m",x,y,10,colors.ice);
    }else{
      label(title,x,y,11,gray);
      const points=stops(colors,v.spectral).filter(([t])=>t!==.94);
      const gap=v.spectral?17:20;
      for(const [i,[t,c]] of points.entries()){
        dot(x+6,y+22+i*gap,1.8+4.5*Math.sqrt(t),c);
        label(height(t).toFixed(1)+" m",x+22,y+26+i*gap,11,white);
      }
      line(x,y+122,x+141,y+122,rule);
      label("AT PROBE",x,y+142,10,gray);
      label(value.toFixed(1)+" m",x+141,y+142,11,colors.ice,"right");
    }
  }else if(!scene.built){
    if(!compact){
      label("CONTOUR INTERVAL",x,y,11,gray);
      for(const [index,weight,color] of [[0,1,colors.light],[1,4,colors.ice]]){
        const b=y+22+index*22;
        line(x,b,x+30,b,color,weight===1?1:2);
        label(weight*interval+" m",x+41,b+4,11,white);
      }
    }else if(v.height>500&&v.width<560)label("CONTOURS   "+interval+" m",x,y,10,colors.ice);
  }
  ctx.restore();
}

// Feather only the corners occupied by marginalia. A zoomed-in print can
// have bright contours beneath the text even when the default view is clear.
function shade(ctx,x,y,w,h){
  ctx.save();ctx.translate(x,y);ctx.scale(w,h);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,"#030507e8");g.addColorStop(.56,"#030507bd");g.addColorStop(1,"#03050700");
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

function graph(ctx,box,scene,probe,colors){
  const {x,y,w,h,small}=box,{label,line,dot,path}=pen(ctx);
  const points=probe.values,peak=scene.high;
  const getY=z=>y+h-(h-4)*z/peak;
  const fade=ctx.createLinearGradient(x,y,x,y+h);
  fade.addColorStop(0,colors.light+"66");fade.addColorStop(1,colors.ink+"12");
  const px=x+probe.u*w,py=getY(probe.z);
  for(let i=0;i<4;i++)line(x,y+h*i/3,x+w,y+h*i/3,rule+"62");
  label("W—E  /  SECTION",x,y-10,small?9:10,gray);
  if(!small)label((probe.v*scene.span).toFixed(0)+" M S",x+w,y-10,10,white,"right");
  ctx.beginPath();
  for(let i=0;i<points.length;i+=2)ctx.lineTo(x+w*points[i],getY(points[i+1]));
  path(colors.ice,1.3);
  ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fillStyle=fade;ctx.fill();
  const stride=4*Math.max(1,Math.ceil(points.length/w));
  for(let i=0;i<points.length;i+=stride){
    const a=x+w*points[i];
    line(a,getY(points[i+1])+1,a,y+h,colors.light+"55");
  }
  line(px,y-1,px,y+h,colors.spot);
  dot(px,py,3.7,black);dot(px,py,2.3,colors.spot);
  if(!small){
    label(Math.round(peak*scene.span+(scene.zero??0))+" m",x-10,getY(peak)+3,10,gray,"right");
    label((scene.zero??0)+" m",x-10,y+h+3,10,gray,"right");
  }
  label("0",x,y+h+16,10,gray);
  label(Number(scene.span.toPrecision(7))+" m",x+w,y+h+16,10,gray,"right");
}

function measure(ctx,v,scene,probe,colors){
  const {screen,width,height,split}=v;
  const {dot,label,line,path}=pen(ctx);
  const small=width<740||height<480;
  const {u,v:row,z,values}=probe;
  ctx.save();
  const [x,y]=screen(u-.5,row-.5,z*(1-v.matrix));
  ctx.beginPath();
  for(let i=0;i<values.length;i+=2)ctx.lineTo(...screen(values[i]-.5,row-.5,values[i+1]*(1-v.matrix)));
  path("#000a",2.7);
  ctx.setLineDash([3,3]);path(colors.spot+"dc",1.2);ctx.setLineDash([]);
  if(split>.01){
    const [a,b]=screen(u-.5,row-.5,scene.built?-.28*split:-.135-.18*split);
    const [c,d]=screen(u-.5,row-.5,scene.built?.29*split:z+.275*split);
    line(a,b,c,d,colors.spot+"a0");
    for(const [i,j] of [[a,b],[c,d]]){dot(i,j,4,black);dot(i,j,2,colors.spot);}
  }
  dot(x,y,8,colors.spot,true);dot(x,y,4,black);dot(x,y,2.8,colors.spot);
  if(!small&&x>100&&y>66&&x<width-120&&y<height-60){
    const d=x>width*.68?-1:1;
    const offset=Math.min(y-24,60);
    const t=y-offset;
    line(x,y-8,x,t+14,colors.spot);
    line(x,t+14,x+d*14,t,colors.spot);
    const a=x+d*14-(d===1?0:84);
    ctx.fillStyle=colors.spot;ctx.fillRect(a,t-11,84,22);
    label((z*scene.span+(scene.zero??0)).toFixed(1)+" m",a+42,t+4.2,12,black,"center");
  }
  ctx.restore();
}

function guides(ctx,v,scene,colors) {
  const {screen,split,width,height}=v;
  const {line,label}=pen(ctx);
  if(split>.08){
    ctx.save();
    ctx.globalAlpha=split*.75;
    ctx.setLineDash([2,4]);
    for(const x of [-.5,.5])for(const y of [-.5,.5]){
      line(...screen(x,y,-.135-.18*split),...screen(x,y,.275*split+.06),colors.ice+"a6");
    }
    ctx.restore();
    if(width>=850&&height>=500){
      const [x]=screen(Math.cos(v.yaw)>0?.5:-.5,Math.sin(v.yaw)>0?-.5:.5);
      const h=[.33,.02,-.315];
      for(let i=0;i<3;i++){
        const [,y]=screen(Math.cos(v.yaw)>0?.5:-.5,Math.sin(v.yaw)>0?-.5:.5,h[i]);
        if(y<130||y>height-154||x+122>width)continue;
        line(x+4,y,x+33,y,colors.light);label(scene.layers[i].toUpperCase(),x+40,y+4,10,colors.ice);
      }
    }
  }
}

// The same type, guides and charts are used in the live viewport and the
// high-resolution plate export. All positions are in logical pixels.
export function annotate(ctx,v,scene,probe,colors,show=true) {
  const {width:w,height:h,ratio}=v,box=profileBox(w,h),{small}=box;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  if(scene.earth)return scene.drawRelay(ctx,v,scene,probe,colors,pen(ctx),show,shade);
  if(v.flow>.44)return drawFlow(ctx,v,scene,probe,colors,pen(ctx),show);
  if(!show)return;
  const {label,line}=pen(ctx);
  const m=small?16:32;
  if(!scene.floors){guides(ctx,v,scene,colors);measure(ctx,v,scene,probe,colors);}
  const fs=small?Math.min(31,w*.075):clamp(w*.040,42,70);
  const head=small?28:43;
  shade(ctx,0,0,small?219:fs*7.2,small?125:290);
  shade(ctx,0,h,small?165:335,small?130:212);
  shade(ctx,w,h,box.w+(small?42:152),box.h+(small?75:135));
  if(scene.floors)equipment(ctx,v,scene,probe,colors,box);
  label("PLATE  "+scene.number,m,head,small?10:11,colors.ice);
  for(let i=0;i<6;i++)line(m+82+i*5,head,m+86+i*5,head-9,colors.light,2);
  ctx.font='600 '+fs+'px '+type.display;
  const title=scene.title.toUpperCase();
  const size=Math.min(fs,fs*(small?w-112:w*.54)/Math.max(1,ctx.measureText(title).width));
  label(title,m,head+fs,size,white,"left",true);
  label(scene.subtitle.toUpperCase(),m,head+fs+(small?18:25),small?9:11,gray);
  if(!small){
    const bx=m,by=head+fs+49;
    label(scene.source.toUpperCase()+"   /   "+(scene.floors?"6 LEVELS":Number(scene.span.toPrecision(7))+" × "+Number(scene.span.toPrecision(7))+" m"),bx,by,11,colors.ice);
    ruler(ctx,v,scene,bx,by+16);
    const edge=w-23;
    for(let i=0;i<25;i++){
      const lineY=h/2+(i-12)*8;
      line(edge-(i%6===0?10:4),lineY,edge,lineY,rule);
    }
    const dotY=h/2+(1-v.pitch*4/Math.PI)*96;
    line(edge-17,dotY,edge,dotY,colors.spot,2);
    label(Math.round(v.pitch*180/Math.PI)+"°",edge-21,dotY+4,10,gray,"right");
  }
  compass(ctx,w-(small?50:82),small?53:82,v.yaw,colors,small);
  if(scene.floors)return;
  key(ctx,v,scene,probe,colors,m,head+fs+(small?39:142),small);
  const base=h-(small?15:30);
  label((scene.valueLabel??"Ground").toUpperCase(),m,base-(small?52:80),small?9:11,colors.ice);
  const value=(probe.z*scene.span+(scene.zero??0)).toFixed(1);
  label(value,m,base-(small?20:33),small?30:46,white,"left",true);
  label("m",m+ctx.measureText(value).width+6,base-(small?20:33),small?13:18,gray);
  if(scene.origin){
    label("E "+Math.round(scene.origin[0]+probe.u*scene.span)+"  N "+Math.round(scene.origin[1]-probe.v*scene.span),m,base,small?9:12,gray);
  }else label("E "+padded(probe.u*scene.span)+"  S "+padded(probe.v*scene.span)+" m",m,base,small?10:12,gray);
  graph(ctx,box,scene,probe,colors);
}

function equipment(ctx,v,scene,probe,colors,box){
  const {dot,label,line}=pen(ctx),{width:w,height:h}=v;
  const {x,y,w:bw,h:bh,small}=box;
  const floor=scene.floors[probe.floor],left=small?16:32,bottom=h-(small?15:30);
  const [u,t]=anchor(probe,v);
  const right=u>w*.65?-1:1;
  if(v.split>.05){
    const target=(floor,x,y)=>{
      const [dx,dz]=offset(floor,v);
      const p=v.screen(x,y,scene.floors[floor].base+dz);
      return [p[0]+dx,p[1]];
    };
    ctx.save();ctx.globalAlpha=v.split;
    ctx.setLineDash([3,5]);
    for(const a of [-30/70,30/70])for(const b of [-16/70,16/70])
      line(...target(0,a,b),...target(5,a,b),colors.light+"88");
    ctx.restore();
    if(!small)for(let i=0;i<scene.floors.length;i++){
      const [lo,down,hi,up]=scene.floors[i].bounds;
      const [a,b]=target(i,((Math.cos(v.yaw)>=0?lo:hi)-30)/70,
        (16-(Math.sin(v.yaw)>=0?down:up))/70);
      if(a<96||b<40||b>h-24||(b>h-146&&a<380))continue;
      const c=i===probe.floor?colors.spot:colors.ice;
      line(a-34,b,a,b,c+"ab");
      label(scene.floors[i].number,a-42,b+4,11,c,"right");
    }
  }
  dot(u,t,9,colors.spot,true);
  dot(u,t,4,black);dot(u,t,2.5,colors.spot);
  const tx=u+right*(small?20:42),ty=t-(small?32:55);
  line(u,t-9,u,ty+16,colors.spot);
  line(u,ty+16,tx,ty,colors.spot);
  const a=tx-(right>0?0:78);
  ctx.fillStyle=colors.spot;ctx.fillRect(a,ty-11,78,22);
  label(probe.tag,a+39,ty+4,12,black,"center");
  label(floor.name.toUpperCase(),left,bottom-(small?56:80),small?9:11,colors.ice);
  label(probe.tag,left,bottom-(small?23:35),small?25:41,white,"left",true);
  label("MOUNT  "+probe.mount.toFixed(2)+" m",left,bottom,small?10:11,gray);
  if(!small)label(probe.name+"   /   "+probe.zone,left,bottom-110,12,white);
  const max=Math.max(...scene.floors.map(f=>f.count));
  label("PLACEMENTS",x,y-10,small?9:10,gray);
  if(!small)label("BY LEVEL",x+bw,y-10,10,gray,"right");
  scene.floors.forEach((level,i)=>{
    const width=bw/scene.floors.length,barHeight=bh*level.count/max;
    const selected=i===probe.floor;
    ctx.fillStyle=colors.ink+"42";ctx.fillRect(x+i*width,y,width-4,bh);
    ctx.fillStyle=selected?colors.spot:colors.light;
    ctx.fillRect(x+i*width,y+bh-barHeight,width-4,barHeight);
    label(small?String(i+1):level.number,x+(i+.5)*width-2,y+bh+15,10,selected?white:gray,"center");
    if(!small)label(String(level.count),x+(i+.5)*width-2,y+15,10,barHeight>bh-15?black:white,"center");
  });
}
