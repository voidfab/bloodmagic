import {arc,height as elevation} from "../web_map_studio/spherical.js";
import {unpack} from "../web_map_studio/pmtiles.js";
import {clamp,mix,Stream,tau,random} from "./geometry.js";
import {profileBox} from "./plate.js";

async function asset(path,signal){
  const r=await fetch(new URL("../web_map_studio/"+path,import.meta.url),{signal});
  if(!r.ok)throw Error("Could not read the Map Atlas night sample.");
  return r;
}

async function night(response){
  const bitmap=await createImageBitmap(await response.blob());
  const c=document.createElement("canvas");
  const w=c.width=bitmap.width,h=c.height=bitmap.height;
  const ctx=c.getContext("2d");
  ctx.drawImage(bitmap,0,0);bitmap.close();
  return {w,h,data:ctx.getImageData(0,0,w,h).data};
}

export async function relay(kernel,signal){
  const [world,image,grid,module]=await Promise.all([
    asset("data/globe/world.json",signal).then(r=>r.json()),
    asset("data/globe/night.jpg",signal).then(night),
    asset("data/globe/height.i16.gz",signal).then(r=>r.arrayBuffer()).then(async buffer=>{
      const b=new Uint8Array(buffer);
      const result=await unpack(b,b[0]===31&&b[1]===139?2:1,4665600);
      if(result.length!==4665600)throw Error("Incomplete relief profile.");
      return new Int16Array(result.buffer,result.byteOffset,result.byteLength/2);
    }),
    asset("map_atlas_studio.wasm",signal).then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b,{}))
  ]);
  signal.throwIfAborted();
  return worldPlate(module.instance.exports,world,image,grid);
}

// Coordinates in the vertex streams are longitude turns east, latitude
// turns south, radial offset and brightness. Keep both map seams separate.
function shell(nx=360){
  const ny=nx/2,points=new Stream((nx+1)*(ny+1));
  const indices=new Uint32Array(nx*ny*6);
  let i=0;
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    points.vertex(x/nx-.5,y/nx-.25,0,0);
    if(x===nx||y===ny)continue;
    const k=y*(nx+1)+x;
    for(const j of [k,k+nx+1,k+1,k+1,k+nx+1,k+nx+2])indices[i++]=j;
  }
  return {role:"sphere",type:"mesh",vertices:points.array(),indices,preview:()=>shell(120)};
}

function earth({data,w,h},grid){
  const land=new Stream(480000),light=new Stream(72000),halo=new Stream(12000),towers=new Stream(42000);
  const rng=random(124);
  // Historical Black Marble JPEG. Emphasize bright, warm pixels. This
  // transfer curve is for print separation and conveys no physical units.
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=4*(j*w+i),red=data[k],blue=data[k+2];
    if(red<39||red<blue-4)continue;
    const x=(i+.5)/w-.5,y=(j+.5)/h*.5-.25;
    const v=Math.sqrt(clamp((red-36)/219));
    light.vertex(x,y,.0004,.25+v*.81);
    if(v>.72)halo.vertex(x,y,.0005,v*.47);
    if(v>.51)towers.line([x,y,0],[x,y,.075*v**4],.1+v*.27);
  }
  // Above-datum ETOPO cells give the continents a much finer grain than
  // outlines alone. Correct the density of dots near the poles.
  for(let j=0;j<1080;j++){
    const c=Math.cos((j/1080-.5)*Math.PI);
    for(let i=0;i<2160;i++){
      const a=grid[j*2160+i];
      if(a<=0||rng()>c*.92)continue;
      const dx=grid[j*2160+(i+1)%2160]-a;
      const dy=grid[Math.min(1079,j+1)*2160+i]-a;
      const q=clamp((dx*.66+dy*.4+6)/Math.hypot(10,dx,dy));
      const tone=(.18+.22*rng()+.27*q)*(.64+clamp(a/180)*.5);
      land.vertex((i+rng())/2160-.5,(j+rng())/2160-.25,.0004,tone);
    }
  }
  return [
    {role:"land",type:"points",vertices:land.array()},
    {role:"spires",type:"lines",vertices:towers.array()},
    {role:"cities",type:"points",vertices:light.array()},
    {role:"haze",type:"points",vertices:halo.array()}
  ];
}

export function worldPlate(wasm,{places,borders},image,grid){
  const sites=places.slice(0,68).map(([name,country,lon,lat])=>({name,country,ll:[lon,lat]}));
  const lines=new Stream();
  for(const row of borders)for(let j=2;j<row.length;j+=2){
    if(Math.abs(row[j]-row[j-2])<=18000)
      lines.line([row[j-2]/36000,-row[j-1]/36000,.0005],[row[j]/36000,-row[j+1]/36000,.0005],.28);
  }
  const sky=new Stream();
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]])sky.vertex(x,y,0,1);
  const groups=[{role:"atmosphere",type:"faces",vertices:sky.array()},shell(),
    {role:"frontiers",type:"lines",vertices:lines.array()},...earth(image,grid)];
  const lights=groups.find(g=>g.role==="cities").vertices.length/4;
  return {earth:true,title:"Relay",id:"relay",number:"05",subtitle:"Earth at night",source:"NASA 2016",
    details:"Illustrative routes between Natural Earth places. The distance and initial bearing follow a spherical great circle. Arc lifts separate lines on the print. The lights and spires stylize the NASA Earth Observatory Black Marble 2016 mosaic. They do not measure population or traffic. The profile samples NOAA ETOPO 2022, about 10 arc minutes per cell. Tap a destination, use ← → for the destination or ↑ ↓ to choose the origin.",
    stats:sites.length+" places · "+lights.toLocaleString("en-US")+" light samples · EGM2008 profile",
    sites,groups,wasm,grid,route,cycle,selectSite,drawRelay,chooseRoute,palette:"blue",yaw:-.28,pitch:.69};
}

export function route(scene,start="London",end="New York"){
  const {sites,wasm,grid}=scene;
  const from=sites.find(a=>a.name===start)??sites[16];
  let to=sites.find(a=>a.name===end)??sites[1];
  if(to===from)to=sites[(sites.indexOf(from)+1)%sites.length];
  const rays=sites.filter(d=>d!==from).map(d=>{
    const part=arc(wasm,from.ll,d.ll,d===to?360:80);
    return {...part,to:d};
  });
  const active=rays.find(a=>a.to===to);
  const samples=active.points.map(([lon,lat])=>elevation(grid,lon,lat));
  return {from,to,active,rays,samples,index:Math.floor(samples.length*.5)};
}


// Draw on a fixed 2:1 chart so a route on the far side of the globe
// remains visible before its camera transition.
function locator(canvas,scene,probe,colors){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w/2,h/2);
  ctx.beginPath();
  for(let j=-5;j<6;j++) {ctx.moveTo(j*w/12,-h/2);ctx.lineTo(j*w/12,h/2);}
  for(let j=-2;j<3;j++) {ctx.moveTo(-w/2,j*w/12);ctx.lineTo(w/2,j*w/12);}
  ctx.lineWidth=1;ctx.strokeStyle="#24323b";ctx.stroke();
  const b=scene.groups.find(g=>g.role==="frontiers").vertices;
  ctx.beginPath();
  for(let i=0;i<b.length;i+=8){
    ctx.moveTo(b[i]*w,b[i+1]*w);ctx.lineTo(b[i+4]*w,b[i+5]*w);
  }
  ctx.lineWidth=1.7;ctx.strokeStyle="#46525b";ctx.stroke();
  for(const site of scene.sites){
    const [lon,lat]=site.ll;
    ctx.fillStyle=colors.light;ctx.fillRect(lon*w/360-2,-lat*w/360-2,4,4);
  }
  ctx.beginPath();
  let last;
  for(const [lon,lat] of probe.active.points){
    if(last===undefined||Math.abs(last-lon)>180)ctx.moveTo(lon*w/360,-lat*w/360);
    else ctx.lineTo(lon*w/360,-lat*w/360);
    last=lon;
  }
  ctx.lineWidth=4;ctx.strokeStyle=colors.spot;ctx.stroke();
  for(const site of [probe.from,probe.to]){
    const [lon,lat]=site.ll;
    ctx.beginPath();ctx.arc(lon*w/360,-lat*w/360,9,0,tau);
    ctx.fillStyle=site===probe.from?"#040608":colors.spot;
    ctx.fill();ctx.stroke();
  }
  ctx.restore();
}

function chooseRoute(dialog,scene,probe,colors,commit){
  const get=id=>dialog.querySelector("#"+id);
  const start=get("origin"),end=get("dest");
  const ordered=scene.sites.slice().sort((a,b)=>a.name.localeCompare(b.name,"en"));
  function update(from,to){
    probe=route(scene,from,to);
    for(const [control,selection,other] of [[start,probe.from,probe.to],[end,probe.to,probe.from]]){
      control.replaceChildren(...ordered.map(d=>new Option(d.name,d.name,false,d===selection)));
      for(const option of control.options)option.disabled=option.value===other.name;
    }
    locator(get("locator"),scene,probe,colors);
    const km=Math.round(probe.active.metres/1000).toLocaleString("en-US");
    const az=String(Math.round(probe.active.bearing)%360).padStart(3,"0");
    get("journey").textContent=km+" km\nInitial bearing "+az+"°";
  }
  start.onchange=end.onchange=()=>update(start.value,end.value);
  get("swap").onclick=()=>update(end.value,start.value);
  get("plot").onclick=()=>{dialog.close();commit(probe);};
  dialog.onclose=()=>{
    start.onchange=end.onchange=get("swap").onclick=get("plot").onclick=null;
    dialog.onclose=null;
  };
  update(probe.from.name,probe.to.name);
  dialog.showModal();
}

export function cycle(scene,probe,dx,dy){
  const {sites}=scene;
  const move=(site,other,d)=>{
    const choices=sites.filter(s=>s!==other);
    return choices[(choices.indexOf(site)+d+choices.length)%choices.length].name;
  };
  return dy?route(scene,move(probe.from,probe.to,dy),probe.to)
           :route(scene,probe.from.name,move(probe.to,probe.from,dx));
}

export function globePoint(v,[lon,lat],lift=0){
  const {plan,screen,camera}=v,curl=1-plan;
  if(curl<.001){
    const [x,y]=screen(lon/360,lift,lat/360);
    return {x,y,visible:true};
  }
  const a=lon*tau/360*curl,b=lat*tau/360*curl;
  const r=mix(.5,1/tau,plan);
  const x=Math.sin(a)*Math.cos(b),y=Math.cos(a)*Math.cos(b),z=Math.sin(b);
  const d=r/curl+lift;
  const [u,t]=screen(x*d,y*d+r*curl-r/curl,z*d);
  const facing=x*camera[6]+y*camera[7]+z*camera[8];
  const visible=facing>=0||d*Math.sqrt(Math.max(0,1-facing*facing))>=r/curl;
  return {x:u,y:t,visible};
}

export function selectSite(scene,probe,v,x,y){
  let best=24,site;
  for(const d of scene.sites){
    const q=globePoint(v,d.ll);
    const distance=Math.hypot(x-q.x,y-q.y);
    if(q.visible&&distance<best){best=distance;site=d;}
  }
  if(!site)return probe;
  if(site===probe.from||site===probe.to)return route(scene,probe.to.name,probe.from.name);
  return route(scene,probe.from.name,site.name);
}

// Lift paths just enough to distinguish crossings. Hide the far side of
// the globe and break at the seam in the equirectangular projection.
function ray(ctx,v,path,active,index,colors,pen){
  const {points,metres}=path;
  const height=(.035+.15*metres/20000000)*(1+.55*v.split)*(1-v.plan);
  let previous,marker;
  ctx.beginPath();
  for(let i=0;i<points.length;i++){
    const point=points[i],u=i/(points.length-1);
    const p=globePoint(v,point,Math.sin(Math.PI*u)*height);
    if(!previous?.visible||!p.visible||v.plan>0&&Math.abs(point[0]-points[i-1][0])>180)
      ctx.moveTo(p.x,p.y);
    else ctx.lineTo(p.x,p.y);
    if(i===index)marker=p;
    previous=p;
  }
  if(active){
    pen.path(colors.spot+"29",6);
    pen.path(colors.spot,1.7);
    if(marker?.visible){
      pen.dot(marker.x,marker.y,5,"#050609");
      pen.dot(marker.x,marker.y,3.2,colors.ice);
    }
  }else pen.path(colors.light,.9);
}

function profile(ctx,v,p,colors,{line,label,dot,path}){
  const {samples,index}=p;
  const {x,y,w,h,small}=profileBox(v.width,v.height);
  const high=Math.max(50,...samples),low=Math.min(-50,...samples);
  const py=z=>y+h*(high-z)/(high-low);
  const px=i=>x+i*w/(samples.length-1);
  label(w<235?"EGM2008":"ROUTE PROFILE   /   EGM2008",x,y-10,small?9:10,"#9eabb5");
  label(Math.round(samples[index])+" m",x+w,y-10,small?9:10,colors.ice,"right");
  line(x,y,x+w,y,"#55637375");line(x,y+h,x+w,y+h,"#55637375");
  line(x,py(0),x+w,py(0),colors.light);
  ctx.beginPath();
  for(let i=0;i<samples.length;i++)ctx.lineTo(px(i),py(samples[i]));
  path(colors.ice,1.25);
  ctx.lineTo(x+w,py(0));ctx.lineTo(x,py(0));ctx.closePath();
  ctx.fillStyle=colors.light+"55";ctx.fill();
  const a=px(index),b=py(samples[index]);
  line(a,y-2,a,y+h,colors.spot);dot(a,b,4,"#040608");dot(a,b,2.5,colors.spot);
  label("0",x,y+h+16,10,"#9eabb5");
  label(Math.round(p.active.metres/1000)+" km",x+w,y+h+16,10,"#9eabb5","right");
}

function drawRelay(ctx,v,scene,p,colors,pen,show,shade){
  const {width:w,height:h,split,plan}=v;
  const {dot,line,label}=pen;
  const {small}=profileBox(w,h);
  const ink="#eff5f8",muted="#93a5b1",m=small?16:32;
  ctx.save();
  for(const [i,part] of p.rays.entries()){
    if(part===p.active)continue;
    const weight=i%4?clamp(split+plan):1;
    if(weight===0)continue;
    ctx.globalAlpha=(.13+.47*split+.24*plan)*weight;
    ray(ctx,v,part,false,-1,colors,pen);
  }
  ctx.globalAlpha=1;
  for(const d of scene.sites){
    const {x,y,visible}=globePoint(v,d.ll);
    if(visible){
      dot(x,y,3.4,colors.light+"52");
      dot(x,y,1.2,colors.ice);
    }
  }
  ray(ctx,v,p.active,true,p.index,colors,pen);
  for(const d of [p.from,p.to]){
    const {x,y,visible}=globePoint(v,d.ll);
    if(!visible)continue;
    dot(x,y,7,colors.spot,true);dot(x,y,4,"#010408");dot(x,y,2.6,colors.spot);
    if(!show||small)continue;
    const dir=x<v.x?-1:1,b=x+dir*23,a=y-27;
    ctx.font='400 11px "JetBrains Mono"';
    const width=ctx.measureText(d.name.toUpperCase()).width+14;
    if(a<20||a>h-18||b+dir*width>w-12||b+dir*width<12)continue;
    line(x,y-7,b,a,colors.spot);
    ctx.fillStyle="#06080ce6";ctx.fillRect(b,a-11,width*dir,22);
    label(d.name.toUpperCase(),b+dir*7,a+4,11,colors.ice,dir>0?"left":"right");
  }
  ctx.restore();
  if(!show)return;
  shade(ctx,0,0,small?208:370,small?123:227);
  shade(ctx,0,h,small?206:440,small?120:238);
  shade(ctx,w,h,small?240:475,small?120:204);
  const head=small?28:43,size=small?29:clamp(w*.041,44,70);
  label("PLATE  "+scene.number,m,head,small?10:11,colors.ice);
  for(let i=0;i<6;i++)line(m+82+i*5,head,m+86+i*5,head-9,colors.light,2);
  label(scene.title.toUpperCase(),m,head+size,size,ink,"left",true);
  label("EARTH AT NIGHT  /  2016",m,head+size+(small?18:25),small?9:11,muted);
  if(!small)label("NASA   /   NATURAL EARTH",m,head+size+50,11,colors.ice);
  const distance=(p.active.metres/1000).toFixed(0);
  const bearing=String(Math.floor(p.active.bearing+.5)%360).padStart(3,"0");
  const base=h-(small?15:30);
  ctx.font='400 12px "JetBrains Mono"';
  const text=(p.from.name+" → "+p.to.name).toUpperCase();
  if(small){
    label(p.from.name.toUpperCase(),m,base-66,10,colors.ice);
    label("→ "+p.to.name.toUpperCase(),m,base-51,10,ink);
  }else label(text,m,base-84,12,colors.ice);
  label(distance,m,base-(small?19:34),small?29:46,ink,"left",true);
  label("km",m+ctx.measureText(distance).width+7,base-(small?19:34),small?12:18,muted);
  label((small?"AZ  ":"INITIAL BEARING  ")+bearing+"°",m,base,small?10:12,muted);
  label(plan>.5?"PLATE CARRÉE":"GREAT CIRCLE",w-m,head,small?9:11,muted,"right");
  label("ILLUSTRATIVE",w-m,head+18,small?9:11,colors.ice,"right");
  profile(ctx,v,p,colors,pen);
}
