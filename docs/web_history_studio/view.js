import {clamp} from "../web_strata_studio/geometry.js";

export function reset(series,plan=series.kind==="image"){
  return {plan,yaw:series.yaw??-.58,pitch:series.pitch??.65,dx:0,dy:0,mag:1};
}

// Fit the union of every revision, including any separation between
// levels. Scrubbing only changes visibility. It never reframes the site.
function siteFit(series,camera,separation){
  const {vertices,levels}=series,[a,b,c,d,e,f]=camera;
  const middle=(levels.length-1)/2;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let k=0;k<vertices.length;k+=9){
    const lift=(vertices[k+6]-middle)*separation;
    for(let i=k;i<=k+3;i+=3){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2]+lift;
      const u=a*x+b*y+c*z,v=d*x+e*y+f*z;
      x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);
    }
  }
  return {x:(x0+x1)/2,y:(y0+y1)/2,width:Math.max(.1,x1-x0),height:Math.max(.1,y1-y0)};
}

export function projection(kernel,series,pose,w,h,ratio,explode=false){
  const flat=pose.plan,span=series.step*(series.n-1);
  const yaw=flat?0:pose.yaw,pitch=flat?Math.PI/2:pose.pitch;
  const camera=kernel.camera(yaw,pitch);
  const mobile=w<720||h<405,stacked=w<720&&h>w;
  const heights=series.kind==="surface";
  const space=stacked?Math.max(100,h-144):h;
  let zoom=pose.mag*(flat
    ?Math.min(w*(mobile?.94:.78),space*(mobile?.90:.887))
    :Math.min(w*(stacked?.707:.665),space*(heights?.865:1)));
  let cx=w*(.5+pose.dx),cy=h*(.5+pose.dy)+(stacked?-18:0)
    +(flat?(mobile?0:h*.027):zoom*Math.min(.19,(series.lift??.115))*camera[8]);
  if(series.kind==="building"){
    const gap=!flat&&explode?.22/Math.max(1,series.levels.length-1):0;
    const fit=siteFit(series,camera,gap);
    const clearance=mobile?0:58;
    zoom=pose.mag*Math.min(w*(stacked?.925:flat?.71:.69)/fit.width,
      Math.max(90,space-clearance)*(mobile?.80:.88)/fit.height);
    cx=w*(.5+pose.dx)-fit.x*zoom;
    cy=h*(.5+pose.dy)-fit.y*zoom+clearance*.43+(stacked?-14:0);
  }
  const [a,b,c,d,e,f]=camera;
  const zScale=(series.exaggeration??1)/span,base=series.zero??0;
  const screen=(u,v,z=base)=>[cx+zoom*(a*(u-.5)+b*(v-.5)+c*(z-base)*zScale),
    cy+zoom*(d*(u-.5)+e*(v-.5)+f*(z-base)*zScale)];
  const point=(i,j,z)=>screen(i/(series.n-1),j/(series.n-1),z);
  return {w,h,ratio,cx,cy,zoom,camera,yaw,pitch,zScale,base,span,screen,point,mobile,stacked,flat};
}

export function magnify(pose,v,amount,x=v.cx,y=v.cy){
  const mag=clamp(pose.mag*amount,.4,10),f=1-mag/pose.mag;
  pose.dx=clamp(pose.dx+(x-v.cx)*f/v.w,-6,6);
  pose.dy=clamp(pose.dy+(y-v.cy)*f/v.h,-6,6);
  pose.mag=mag;
}

export function pick(kernel,v,series,frame,x,y){
  const a=(x-v.cx)/v.zoom,b=(y-v.cy)/v.zoom;
  let u=a+.5,t=b+.5;
  if(!v.flat){
    const z=frame.z.map(h=>(h-v.base)*v.zScale);
    kernel.setGrid(series.n,series.n,z);
    const world=kernel.pick(v.yaw,v.pitch,a,b);
    if(!world)return null;
    u=world[0]+.5;t=world[1]+.5;
  }
  if(u<0||u>1||t<0||t>1)return null;
  return [Math.round(u*(series.n-1)),Math.round(t*(series.n-1))];
}
