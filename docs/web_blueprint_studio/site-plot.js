// Civil plan in grid metres. The TIN follows the same diagonal, cell spacing
// and validity tests as the 3D survey mesh. Contours never bridge missing data.
import {code,centre,extend,distance} from "./geometry.js";
import {n,scale,short,path} from "./plot.js";
import {heightOn} from "./facility-field.js";
import {routeTypes} from "./routes.js";

const colour={water:"sensor",fibre:"network",power:"safety",utility:"smart",boundary:"ink"};
const tick=x=>{
  const p=10**Math.floor(Math.log10(x));
  return [1,2,5,10].map(n=>n*p).find(s=>s>=x);
};
export function contours(grid){
  const {w,h,cell,heights,zero,x,y}=grid;
  let min=Infinity,max=-Infinity,sum=0;
  const triangles=[];
  function add(a,b,c){
    if(!Number.isFinite(heights[a]+heights[b]+heights[c]))return;
    const ids=[a,b,c].sort((i,j)=>heights[i]-heights[j]);
    const lo=heights[ids[0]],hi=heights[ids[2]];
    min=Math.min(min,lo);max=Math.max(max,hi);
    if(hi===lo)return;
    sum+=hi-lo;triangles.push(ids);
  }
  for(let j=1;j<h;j++)for(let i=1;i<w;i++){
    const k=j*w+i,a=k-w-1;
    add(a,k-w,k);add(a,k,k-1);
  }
  const lines=[];
  if(!Number.isFinite(min))return {lines};
  // Bound the number of isolines for steep or highly variable input.
  const step=tick(Math.max(.1,cell*.6,(max-min)/80,sum/45000));
  const xy=i=>[x+(i%w)*cell,y+Math.floor(i/w)*cell];
  function cross(i,j,t){
    const p=xy(i),q=xy(j);
    const a=(t-heights[i])/(heights[j]-heights[i]);
    return p.map((v,k)=>v+(q[k]-v)*a);
  }
  for(const [a,b,c] of triangles){
    // Inclusive low edge and exclusive high edge prevent division by zero
    // on flat tops and keep crossings at common vertices deterministic.
    const low=Math.ceil((zero+heights[a])/step),high=Math.ceil((zero+heights[c])/step);
    if(!Number.isSafeInteger(low)||!Number.isSafeInteger(high))continue;
    for(let k=low;k<high;k++){
      const t=Math.max(heights[a],k*step-zero);
      if(t>=heights[c])continue;
      const u=cross(a,c,t);
      const v=heights[b]>t?cross(a,b,t):cross(b,c,t);
      if(distance(u,v)>1e-8)lines.push({u,v,height:k*step,major:k%5===0});
    }
  }
  return {lines,step,min:zero+min,max:zero+max};
}

function plotGround(p,grid,pt){
  const info=contours(grid),pens=["",""];
  for(const {u,v,major} of info.lines)pens[+major]+=path([pt(u),pt(v)]);
  p.draw(pens[0],"fine",.19);p.draw(pens[1],"mid",.42);
  return info;
}

export function sitePlan(p,scene,sheet){
  const {text,head,line,rect,disc,draw}=p;
  const {index,routes,grid}=sheet,g=scene.parts[index],l=scene.doc.levels[index],site=scene.doc.site;
  const b=g.bounds.slice();
  for(const r of routes)for(const point of r.points)extend(b,point);
  if(site)extend(b,[site.x,site.y]);
  const [cx,cy]=centre(b),den=Math.max(1,scale(b[2]-b[0],586),scale(b[3]-b[1],374));
  const k=1000/den,pt=([x,y])=>[348+k*(x-cx),275-k*(y-cy)];
  const step=tick(38/k),xs=[],ys=[];
  for(let i=Math.ceil((cx-310/k)/step);i<=(cx+310/k)/step;i++)xs.push(i*step);
  for(let i=Math.ceil((cy-215/k)/step);i<=(cy+215/k)/step;i++)ys.push(i*step);
  for(const x of xs){
    const u=pt([x,cy])[0];line(u,52,u,498,"grid",.17,"2.5 1.8");
    text(u,49,n(x),3.15,"mid","middle");
  }
  for(const y of ys){
    const v=pt([cx,y])[1];line(29,v,667,v,"grid",.17,"2.5 1.8");
    text(26,v+1,n(y),3.15,"mid","end","mono",0,12);
  }
  // Do not leak the extent of a large external survey beyond the map frame.
  p.out('<svg x="29" y="52" width="638" height="446" viewBox="29 52 638 446" overflow="hidden">');
  const terrain=grid?plotGround(p,grid,pt):null;
  for(const q of g.paths)if(q.role==="deck")draw(path(q.points.map(pt)),"mid",.33,"","panel");
  const ink=["",""];
  for(const q of g.paths){
    if(q.overhead||q.role==="guide")continue;
    if(q.role==="post"){
      for(const pos of q.points)disc(...pt(pos),.56,"ink","ink");
    }else ink[+!q.detail]+=path(q.points.map(pt));
  }
  draw(ink[0],"fine",.135);draw(ink[1],"ink",.32);
  for(const d of g.devices)if(d.type.group==="opening")for(const q of d.plan)draw(path(q.map(pt)),"opening",.32);
  for(const [i,r] of routes.entries()){
    const boundary=r.kind==="boundary",color=colour[r.kind];
    const pts=r.points.map(pt),[x,y]=pts[0];
    draw(path(pts),color,boundary?.61:.84,boundary?"6 2 1 2":"");
    if(!boundary)disc(...pts.at(-1),1.25,"panel",color,.44);
    disc(x,y,4.34,"background",color,.64);
    text(x,y+1.23,String(i+1).padStart(2,"0"),3.48,color,"middle","mono",0,6.3);
  }
  if(site){
    const [x,y]=pt([site.x,site.y]);
    disc(x,y,3.7,"background","accent",.55);
    line(x-6,y,x+6,y,"accent",.45);line(x,y-6,x,y+6,"accent",.45);
    rect(x+5,y-9,11,5.7,"panel");head(x+10.5,y-4.85,"TIE",3.4,"accent","middle");
  }
  const occupied=routes.map(r=>pt(r.points[0]));
  if(site)occupied.push(pt([site.x,site.y]));
  const [a,t]=pt(g.bounds),[c,d]=pt(g.bounds.slice(2));
  for(const x of xs)for(const y of ys){
    if(!grid)continue;
    const z=heightOn(grid,x,y);
    if(z==null)continue;
    const [u,v]=pt([x,y]);
    if(u>=a-20&&u<=c+3&&v<=t+6&&v>=d-6||u>645||v<60||v>493)continue;
    if(occupied.some(q=>distance(q,[u,v])<24))continue;
    occupied.push([u+9,v]);
    line(u-1.5,v,u+1.5,v,"sensor",.34);line(u,v-1.5,u,v+1.5,"sensor",.34);
    rect(u+2,v-4,16,4.7,"background");text(u+3,v-.6,(z+grid.zero).toFixed(1),2.9,"sensor","start","mono",0,14);
  }
  // Label long index segments where they clear the building, the spot
  // heights and the route reference marks. Keep numbers upright.
  const best=new Map();
  for(const seg of terrain?.lines??[]){
    if(!seg.major)continue;
    const [x,y]=pt(seg.u),[r,s]=pt(seg.v),u=(x+r)/2,v=(y+s)/2;
    if(u<48||u>644||v<64||v>480||u>a-13&&u<c+13&&v>d-12&&v<t+12)continue;
    const length=Math.hypot(x-r,y-s);
    if(length<(best.get(seg.height)?.length??1.6))continue;
    if(occupied.some(q=>distance(q,[u,v])<19))continue;
    const angle=(Math.atan2(y-s,x-r)*180/Math.PI+270)%180-90;
    best.set(seg.height,{u,v,length,angle});
  }
  const printed=[];
  for(const [z,{u,v,angle}] of best){
    if(printed.some(q=>distance(q,[u,v])<38))continue;
    printed.push([u,v]);
    p.out(`<g transform="translate(${n(u)} ${n(v)}) rotate(${n(angle)})">`);
    rect(-7,-2.8,14,5.6,"background");
    text(0,1.1,n(z),3.1,"mid","middle","mono",0,12);p.out("</g>");
  }
  p.out("</svg>");
  rect(29,52,638,446,"none","mid",.34);
  text(29,39,"+Y  /  m      "+code(index)+"   "+l.name.toUpperCase(),3.75,"mid","start","mono",0,450);
  text(667,39,"LOCAL GRID    /    +X  →",3.6,"mid","end");
  text(29,515,"SITE PLAN    /    "+(terrain?.step?"CONTOURS AND SPOT HEIGHTS IN SURVEY METRES":"NO SURFACE SHOWN"),3.2,"mid");
  sidebar(p,site,routes,grid,terrain);
  return den;
}

function sidebar(p,site,routes,grid,terrain){
  const {text,head,line,rect,disc}=p;
  const row=(y,s,col="mid")=>text(691,y,s,3.2,col,"start","mono",0,130);
  const title=(y,s)=>{
    head(691,y,s,5.25,"accent");line(691,y+3.3,821,y+3.3,"mid",.32);
  };
  rect(683,27,146,500,"panel","ink",.3);
  title(40,"Control and orientation");
  if(site){
    row(55,site.sample?"EXAMPLE   /   WGS 84":"REGISTERED   /   WGS 84","ink");
    row(65,"LAT   "+site.lat.toFixed(7)+"°");
    row(74,"LON   "+site.lon.toFixed(7)+"°");
    row(83,"TIE   X "+n(site.x)+"    Y "+n(site.y)+" m");
    row(92,"+Y    "+site.bearing.toFixed(4)+"° from north");
  }else row(55,"LOCAL COORDINATES   /   NO MAP TIE","ink");
  title(112,"Elevation surface");
  if(terrain?.step){
    row(127,grid.sample?"USGS 3DEP   /   2018":"Local elevation model","ink");
    row(137,grid.sample?"NAVD88   /   GEOID12B":grid.vertical?"Vertical EPSG "+grid.vertical:"Vertical datum not declared");
    row(147,"Project zero   "+n(grid.zero)+" m");
    row(157,"Grid spacing   "+n(grid.cell)+" m");
    row(167,"Interval       "+n(terrain.step)+" m");
    row(177,"Index every    "+n(terrain.step*5)+" m");
    row(187,"Range in the survey window");
    row(197,terrain.min.toFixed(2)+" to "+terrain.max.toFixed(2)+" m","ink");
  }else{
    row(127,"NO SURFACE SHOWN","ink");
    row(137,"Load elevation and enable relief");
    row(147,"before opening the drawing set.");
  }
  title(222,"Site routes");
  row(236,"REF   NAME                       DEPTH");
  for(const [i,r] of routes.slice(0,15).entries()){
    const y=247+i*13.8,ink=colour[r.kind];
    disc(695,y,3.8,"background",ink,.42);
    text(695,y+1.1,String(i+1).padStart(2,"0"),3,ink,"middle");
    text(702,y,short(r.name||routeTypes[r.kind].label,38),3.26,"ink","start","mono",0,86);
    text(702,y+4.5,routeTypes[r.kind].label.toUpperCase(),2.83,ink);
    text(820,y,r.kind==="boundary"?"—":n(r.depth)+" m",3.26,ink,"end","mono",0,30);
  }
  if(!routes.length)row(249,"No routes shown");
  if(routes.length>15)row(458,"First 15 listed. See the route export.");
  title(476,"Reading the plan");
  row(490,"Depth below ground where available,");
  row(499,"otherwise below project zero.");
  row(508,"Spot heights are interpolated.");
  row(517,"Confirm utility locations separately.","ink");
}
