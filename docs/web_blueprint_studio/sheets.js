import {n,plot,scale,short,key,frame,mm,sign,path} from "./plot.js";
import {code,box,extend,local,centre} from "./geometry.js";
import {envelope} from "./hardware.js";
import {symbol} from "./symbols.js";
import {sitePlan} from "./site-plot.js";

const ratio=(bounds,w,h)=>Math.max(scale(bounds[2]-bounds[0],w),scale(bounds[3]-bounds[1],h));
const axesAt=l=>l.axes&&l.reg.axis[0]===1&&l.reg.axis[1]===0?
  {x:l.axes.x.map(v=>(v-l.reg.origin[0])*l.reg.scale),
    y:l.axes.y.map(v=>(v-l.reg.origin[1])*l.reg.scale)}:null;

function dimension(p,a,b,c,v,vertical=false,base=null){
  if(b-a<.2)return;
  const marker=vertical?-1:1;
  const rule=(x,y,u,w,width=.23)=>vertical?p.line(y,x,w,u,"mid",width):p.line(x,y,u,w,"mid",width);
  rule(a,c,b,c);
  for(const x of [a,b]){
    rule(x,c-2.4,x,base??c+2.4,.16);
    rule(x-1.3,c+marker*1.3,x+1.3,c-marker*1.3,.4);
  }
  if(b-a>10){
    const k=(a+b)/2,args=[mm(Math.abs(v)),3.05,"mid","middle","mono",vertical?-90:0,b-a-3];
    if(vertical)p.text(c-1.4,k,...args);
    else p.text(k,c-1.4,...args);
  }
}
function axes(p,l,g,pt){
  const axes=axesAt(l),{text,disc,line}=p;
  const xs=axes?.x??[g.bounds[0],g.bounds[2]],ys=axes?.y??[g.bounds[1],g.bounds[3]];
  if(xs.length<2||ys.length<2)return;
  const [left,bottom]=pt([xs[0],ys[0]]),[right,top]=pt([xs.at(-1),ys.at(-1)]);
  const [bx,by]=pt(g.bounds);
  const topEdge=Math.min(top,pt(g.bounds.slice(2))[1]);
  const rightEdge=Math.max(right,pt(g.bounds.slice(2))[0]);
  function bubble(x,y,s){
    disc(x,y,4.3,"panel","mid",.28);text(x,y+1.14,s,3.1,"ink","middle");
  }
  let prev=-Infinity;
  xs.forEach((v,i)=>{
    const [x]=pt([v,0]);
    if(x-prev<10)return;
    prev=x;
    line(x,by+12,x,topEdge-12,"grid",.19,"5 1.6 .8 1.6");
    if(axes)bubble(x,topEdge-12,i<26?String.fromCharCode(65+i):String(i+1));
    if(i)dimension(p,pt([xs[i-1],0])[0],x,by+12,v-xs[i-1]);
  });
  prev=Infinity;
  ys.forEach((v,i)=>{
    const y=pt([0,v])[1];
    if(prev-y<10)return;
    prev=y;
    line(bx-12,y,rightEdge+12,y,"grid",.19,"5 1.6 .8 1.6");
    if(axes)bubble(rightEdge+12,y,i+1);
    if(i)dimension(p,y,pt([0,ys[i-1]])[1],bx-12,v-ys[i-1],true);
  });
  dimension(p,left,right,by+23,xs.at(-1)-xs[0],false,by+12);
  dimension(p,top,bottom,bx-23,ys.at(-1)-ys[0],true,bx-12);
}
function planTraces(p,g,pt){
  const lines=["","","",""];
  for(const item of g.paths){
    if(item.overhead)continue;
    if(item.role==="post"){
      for(const q of item.points)p.disc(...pt(q),.55,"ink","ink");
      continue;
    }
    const index=item.role==="guide"?0:item.detail?1:item.role==="deck"?2:3;
    lines[index]+=path(item.points.map(pt));
  }
  for(const [i,s] of lines.entries())p.draw(s,["fine","mid","mid","ink"][i],[.16,.22,.35,.46][i]);
}
function annotations(p,l,g,pt){
  const used=[];
  const free=(x,y,w,h)=>used.every(([a,b,u,v])=>Math.abs(x-a)>w+u||Math.abs(y-b)>h+v);
  for(const label of l.labels){
    const [x,y]=pt(local(l.reg,[label.x,label.y]));
    const width=Math.min(42,label.text.length*(label.small?.86:1.1)+2);
    if(x-width/2<15||y<33||x+width/2>679||y>520||!free(x,y,width/2,2.6))continue;
    used.push([x,y,width/2,2.6]);
    p.rect(x-width/2,y-2.6,width,5,"background");
    p.head(x,y+1.1,label.text,label.small?3.1:3.9,"ink","middle",width-1.5);
  }
  for(const d of g.devices){
    const [x,y]=pt(d.anchor),ink=d.type.group;
    used.push([x,y,2,2]);
    for(const q of d.plan)p.draw(path(q.map(pt)),ink,ink==="opening"?.34:.2);
    if(ink!=="opening"){
      if(ink==="security"||ink==="network")p.rect(x-1.25,y-1.25,2.5,2.5,"background",ink,.38);
      else p.disc(x,y,1.27,"background",ink,.38);
      p.disc(x,y,.43,ink,ink,.09);
    }
  }
  // Greedy leader placement. Leave a marker without text at extreme density.
  // Every tag still appears on the coordinate schedule.
  let placed=0;
  for(const d of g.devices){
    const [x,y]=pt(d.anchor),tag=d.item.tag,ink=d.type.group;
    const hw=Math.min(19,tag.length*.81+1.15);
    outer:for(const r of [4.8,9.6,14.4,19.2,24])for(const [u,v] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,1],[0,-1],[1,0],[-1,0]]){
      const a=x+u*(hw+r*.7),b=y+v*r;
      if(a-hw<17||b<34||a+hw>676||b>515||!free(a,b,hw+.55,2.15))continue;
      p.line(x,y,a-u*hw,b,ink,.21);
      p.rect(a-hw,b-1.98,hw*2,3.96,"background",ink,.18);
      p.text(a,b+.92,tag,2.58,ink,"middle","mono",0,2*hw-1.35);
      used.push([a,b,hw+.55,2.15]);placed++;break outer;
    }
  }
  return placed;
}

const counts=devices=>devices.reduce((out,d)=>{const k=d.type.group;out[k]=(out[k]||0)+1;return out;},{});
function projection(scene,indices,az,el,planes=[]){
  const bounds=box(),parts=[];
  for(const i of indices){
    const g=scene.parts[i];
    const {xyz,mask}=planes.length?scene.kernel.clip(g.xyz,planes):g;
    const points=scene.kernel.project3d(xyz,az,el);
    for(let j=0;j<points.length;j+=3){
      if(mask&&!mask[Math.floor(j/6)])continue;
      extend(bounds,[points[j],points[j+1]]);
    }
    parts.push({g,points,i,mask});
  }
  if(!Number.isFinite(bounds[0]))return null;
  return {bounds,parts};
}
function wires(p,view,scene,x,y,w,h,options={}){
  if(!view)return;
  const {bounds:b,parts}=view;
  const [cx,cy]=centre(b);
  const k=options.scale?1000/options.scale:Math.min(w/Math.max(.001,b[2]-b[0]),h/Math.max(.001,b[3]-b[1]));
  const dx=x+w/2-cx*k,dy=y+h/2-cy*k;
  for(const {g,points:pts,i,mask} of parts){
    const pens={fine:"",mid:"",ink:""};
    for(let j=0;j<pts.length;j+=6){
      if(mask&&!mask[j/6])continue;
      const owner=g.owners[j/6],l=scene.doc.levels[i];
      const path=l.strokes[owner],device=g.devices[owner-l.strokes.length];
      const color=device?device.type.group:path.detail?path.overhead?"fine":"mid":"ink";
      if(options.small&&path?.detail&&path.overhead)continue;
      pens[color]=(pens[color]??"")+"M"+n(dx+pts[j]*k)+","+n(dy+pts[j+1]*k)+"L"+n(dx+pts[j+3]*k)+","+n(dy+pts[j+4]*k);
    }
    for(const [key,lines] of Object.entries(pens)){
      const widths=options.small?[.09,.115,.16]:[.12,.17,.265];
      p.draw(lines,key,key==="fine"?widths[0]:key==="mid"?widths[1]:widths[2]);
    }
  }
  return {dx,dy,k};
}
function sidebar(p,scene,sheet,indices,top,summary){
  const {head,text,line,rect}=p,{doc}=scene;
  const devices=indices.flatMap(i=>scene.parts[i].devices);
  rect(683,27,146,500,"panel","ink",.3);
  head(691,40,top,5.1,"accent","start",130);
  key(p,691,178,130,counts(devices));
  line(691,252,821,252,"grid",.3);
  summary.forEach((s,j)=>text(691,262+j*7.3,s,3.1,"mid","start","mono",0,130));
  head(691,303,"Storey index",5);
  line(691,306,821,306,"mid",.32);
  const start=sheet.index==null?0:Math.max(0,Math.min(doc.levels.length-10,sheet.index-5));
  const levels=doc.levels.map((l,i)=>({l,i})).slice(start,start+10).reverse();
  for(const [k,{l,i}] of levels.entries()){
    const y=317+k*9;
    if(sheet.index===i)rect(689,y-5.8,133,8.5,"shading");
    const color=sheet.index===i?"accent":"ink";
    text(691,y,code(i),3.2,color);text(705,y,l.name,3.2,color,"start","mono",0,82);
    text(820,y,sign(l.z),3.2,color,"end");
  }
  head(691,417,"Site control",5);line(691,420,821,420,"mid",.32);
  const tie=doc.site;
  if(tie){
    text(691,431,"WGS 84    /    "+(tie.sample?"EXAMPLE":"REGISTERED"),3.25,"mid");
    text(691,442,"LAT     "+tie.lat.toFixed(7)+"°",3.4);
    text(691,450,"LON     "+tie.lon.toFixed(7)+"°",3.4);
    text(691,458,"GRID    X "+n(tie.x)+"    Y "+n(tie.y),3.4,"ink","start","mono",0,130);
    text(691,466,"+Y      "+tie.bearing.toFixed(4)+"° from north",3.4);
    text(691,474,"H       "+(tie.height==null?"Not supplied":n(tie.height)+" m ellipsoid"),3.4);
  }else text(691,431,"Local grid    /    No map tie",3.25,"mid");
  line(691,490,821,490,"mid",.32);
  head(691,502,"Linework",4,"mid");
  text(691,512,"Visible drawing layers. Raster references",3);
  text(691,519,"are omitted from these vector sheets.",3);
}
function floorPlan(p,scene,sheet){
  const i=sheet.index,l=scene.doc.levels[i],g=scene.parts[i];
  const b=g.bounds.slice();
  if(axesAt(l)){
    const {x,y}=axesAt(l);
    if(x.length&&y.length){extend(b,[x[0],y[0]]);extend(b,[x.at(-1),y.at(-1)]);}
  }
  const den=ratio(b,610,417),k=1000/den,[cx,cy]=centre(b);
  const pt=([x,y])=>[353+(x-cx)*k,273-(y-cy)*k];
  axes(p,l,g,pt);
  planTraces(p,g,pt);
  const placed=annotations(p,l,g,pt);
  sidebar(p,scene,sheet,[i],code(i)+"   /   Level overview",[
    placed+" of "+g.devices.length+" tags shown here.",
    "See placement schedule for every point.",
    "Base "+sign(l.z)+"    /    Storey "+n(l.height)+" m",
    g.edges.toLocaleString("en-US")+" model edges"
  ]);
  wires(p,projection(scene,[i],.47,.53),scene,690,49,132,109,{small:true});
  p.text(691,163,"AXONOMETRIC   /   NTS",2.9,"mid");
  p.text(22,41,"PLAN   /   "+code(i)+"     "+sign(l.z),3.7,"mid");
  p.text(22,516,"GRID +Y UP    /    "+(l.source?"SOURCE   "+short(l.source,85):"PROJECT GEOMETRY"),3.3,"mid");
  return den;
}
function elevation(p,scene,sheet,indices){
  const {axis,station:t,width}=sheet,x=axis==="x";
  const planes=x?[[1,0,0,t+width/2],[-1,0,0,-t+width/2]]:[[0,1,0,t+width/2],[0,-1,0,-t+width/2]];
  const view=projection(scene,indices,x?Math.PI/2:0,0,planes);
  const den=view?ratio(view.bounds,586,408):null;
  sidebar(p,scene,sheet,indices,"Section location",[
    "Centre  "+axis.toUpperCase()+" = "+n(t)+" m",
    "Band  "+n(width)+" m    /    ±"+n(width/2)+" m",
    "Elevation from project zero.",
    "Structural projection. Terrain omitted."
  ]);
  const b=box();
  for(const i of indices){
    const q=scene.parts[i].bounds;extend(b,q);extend(b,q.slice(2));
  }
  const [cx,cy]=centre(b);
  const k=Math.min(122/Math.max(.001,b[2]-b[0]),94/Math.max(.001,b[3]-b[1]));
  const pt=([a,b])=>[756+(a-cx)*k,100-(b-cy)*k];
  for(const i of indices)for(const q of scene.parts[i].paths){
    if(!q.detail&&!q.overhead)p.draw(path(q.points.map(pt)),"mid",.16);
  }
  const [u,v]=pt([t,t]);
  if(x&&u>=689&&u<=822)p.line(u,49,u,152,"accent",.6,"4 2");
  if(!x&&v>=49&&v<=152)p.line(690,v,822,v,"accent",.6,"4 2");
  p.text(691,163,"KEY PLAN   /   NTS",2.9,"mid");
  if(!view){p.head(350,272,"No geometry inside this section",6,"mid","middle");return null;}
  const {dy,k:scale}=wires(p,view,scene,53,64,586,408,{scale:den});
  const seen=[];
  for(const i of indices){
    const z=scene.doc.levels[i].z,y=dy-z*scale;
    if(y<50||y>500||seen.some(v=>Math.abs(y-v)<6))continue;
    seen.push(y);
    p.line(37,y,649,y,"mid",.18,"4 2 1 2");
    p.text(22,y+1,code(i),3.2,"mid");
    p.text(677,y+1,sign(z),3.2,"mid","end","mono",0,27);
  }
  p.text(22,516,axis.toUpperCase()+"   /   "+n(t)+" m     BAND    "+n(width)+" m",3.3,"mid");
  return den;
}

function cover(p,scene,sheet,indices){
  const v=projection(scene,indices,.484,.46);
  const den=v?ratio(v.bounds,627,437):null;
  sidebar(p,scene,sheet,indices,"Volume study",[
    indices.length+" levels in the drawing set.",
    indices.reduce((a,i)=>a+scene.parts[i].edges,0).toLocaleString("en-US")+" model edges",
    "Orthographic projection with true levels.",
    "Scale applies to the projection plane."
  ]);
  const active=indices.includes(scene.doc.active)?scene.doc.active:indices[0];
  wires(p,projection(scene,[active],0,Math.PI/2),scene,690,49,132,108,{small:true});
  p.text(691,163,code(active)+"   /   ACTIVE PLAN   /   NTS",2.9,"mid");
  if(!v){p.head(350,272,"No visible model edges",6,"mid","middle");return null;}
  wires(p,v,scene,34,57,627,437,{scale:den});
  p.text(22,41,"AXONOMETRIC   /   COMBINED MODEL",3.7,"mid");
  p.text(22,516,"PROJECT ELEVATIONS   /   LEVEL DISPLAY GAPS REMOVED",3.3,"mid");
  return den;
}

const angle=r=>n((r*180/Math.PI%360+360)%360);
const block=44;
function schedule(p,scene,sheet){
  const {text,line,rect,head}=p;
  head(21,42,"Placement schedule   /   "+sheet.rows.length+" items",6);
  text(821,42,"X, Y, Z AND MOUNT ABOVE FLOOR IN METRES    /    ROTATION FROM GRID +X",3.5,"mid","end");
  for(let j=0;j<2;j++){
    const x=21+j*405;
    const rows=sheet.rows.slice(j*block,(j+1)*block);
    if(!rows.length)continue;
    rect(x,51,394,10,"shading");
    const spans=[33,22,61,71,39,39,39,33,23,34];
    const cells=(data,y,header=false,group="ink")=>{
      let a=x;
      data.forEach((value,k)=>{
        const width=spans[k],right=k>=4;
        text(right?a+width-2:a+2,y,value,header?3:3.25,header?"mid":k===0?group:"ink",right?"end":"start","mono",0,width-4);
        a+=width;
      });
    };
    cells(["TAG","LEVEL","FIXTURE","ROOM OR ZONE","GRID X","GRID Y","Z","MOUNT","TURN","OPEN"],57.8,true);
    for(const [i,{d,l}] of rows.entries()){
      const y=61+i*10;
      if(i%2===1)rect(x,y,394,10,"panel");
      rect(x,y+1,.9,8,d.type.group);
      cells([d.item.tag,code(l),d.type.name,d.item.zone||"—",...d.anchor.map(n),n(d.item.mount),angle(d.heading)+"°",
        d.item.width?n(d.item.opening)+"%":"—"],y+6.55,false,d.type.group);
      line(x,y+10,x+394,y+10,"grid",.125);
    }
  }
  text(21,517,"TAGS MATCH THE PLAN AND EXPORTED DEVICE TABLE. OPEN IS THE MODELED DOOR POSITION.",3.4,"mid");
  return null;
}

function partView(p,scene,d,x,y,w,h,az,el,k){
  const pts=scene.kernel.project3d(d.xyz,az,el);
  const {mid,span}=envelope(pts);
  const z=Math.min(w/(span[0]||1),h/(span[1]||1));
  const u=x+w/2-mid[0]*z,v=y+h/2-mid[1]*z;
  let a="";
  for(let j=0;j<pts.length;j+=6){
    a+="M"+n(pts[j]*z+u)+","+n(pts[j+1]*z+v)+"L"+n(pts[j+3]*z+u)+","+n(pts[j+4]*z+v);
  }
  p.draw(a,k,k==="ink"?.24:.34);
}
function details(p,scene,sheet){
  const {text,line,rect,head}=p;
  head(21,42,"Component register   /   Representative placements",6);
  text(821,42,"LOCAL X × Y × Z    /    ENVELOPE IN MILLIMETRES    /    INDIVIDUAL VIEWS NTS",3.5,"mid","end");
  for(const [i,{d,l,qty}] of sheet.rows.entries()){
    const x=21+(i%4)*201,y=52+Math.floor(i/4)*153;
    const {item,type,heading}=d,key=type.group;
    rect(x,y,196,147,"none","grid",.3);rect(x,y,196,14,"panel");
    rect(x,y,1.3,14,key);head(x+6,y+9.6,type.name,6.2,"ink","start",141);
    text(x+191,y+9.2,"QTY "+qty,3.6,key,"end");
    const front=heading+(item.width?0:Math.PI/2);
    partView(p,scene,d,x+9,y+24,107,84,heading+(item.width?.51:.94),.4,key);
    line(x+124,y+21,x+124,y+113,"grid",.22);
    partView(p,scene,d,x+131,y+24,58,31,front,0,"ink");
    partView(p,scene,d,x+131,y+73,58,30,heading,Math.PI/2,"ink");
    text(x+160,y+63,"FRONT",2.9,"mid","middle");
    text(x+160,y+111,"TOP",2.9,"mid","middle");
    const {span}=envelope(symbol(item).edges);
    line(x,y+119,x+196,y+119,"grid",.3);
    text(x+5,y+130,code(l)+"   /   "+item.tag,3.7,key,"start","mono",0,119);
    text(x+191,y+130,"MOUNT   "+n(item.mount)+" m",3.5,"mid","end");
    text(x+5,y+140,span.map(v=>Math.round(v*1000)).join(" × ")+" mm",3.65);
    text(x+191,y+140,"ROT   "+angle(d.heading)+"°",3.5,"mid","end");
  }
  text(21,517,"EACH VIEW USES THE INDICATED TAG. OPENING POSITIONS AND HEAD HEIGHTS MAY DIFFER BETWEEN DOORS.",3.4,"mid");
  return null;
}

export function sheets(scene,state={}){
  const levels=scene.doc.levels,indices=levels.map((l,i)=>i).filter(i=>levels[i].visible);
  if(!indices.length)throw Error("Show at least one level before plotting.");
  if(indices.some(i=>!levels[i].calibrated))throw Error("Calibrate the visible levels before plotting at scale.");
  const pages=[{id:"G-001",kind:"site",title:"General arrangement"}];
  const routes=(scene.doc.context??[]).filter(r=>r.kind==="boundary"?state.parcel!==false:state.services!==false);
  const surface=state.ground?.grid;
  const grid=state.terrain&&surface?.heights&&Number.isFinite(surface.zero)?surface:null;
  if(routes.length||grid){
    const index=indices.reduce((a,i)=>Math.abs(levels[i].z)<Math.abs(levels[a].z)?i:a);
    pages.push({id:"C-101",kind:"civil",title:"Site plan   /   Ground and services",index,routes,grid});
  }
  for(const i of indices){
    const l=levels[i];
    const source=l.source?.match(/(?:^|\s+\/\s+)([A-Z]-1\d\d)$/)?.[1];
    let id=source??"A-"+(101+i);
    if(pages.some(p=>p.id===id))id="P-"+(101+i);
    pages.push({id,title:code(i)+"   /   "+l.name,kind:"plan",index:i});
  }
  const axis=state.axis==="x"?"x":"y",b=scene.current.bounds;
  const station=state.axis===axis&&Number.isFinite(state.station)?state.station:centre(b)[axis==="y"?1:0];
  pages.push({id:"A-201",title:"Building section   /   "+axis.toUpperCase()+" "+n(station)+" m",kind:"section",axis,station,width:state.width??6});
  const items=indices.flatMap(l=>scene.parts[l].devices.map(d=>({d,l})));
  const types=new Map();
  for(const item of items){
    const key=item.d.item.kind;
    if(!types.has(key))types.set(key,{...item,qty:0});
    types.get(key).qty++;
  }
  const sort=(a,b)=>a.d.item.tag.localeCompare(b.d.item.tag,"en",{numeric:true});
  const groups=[...types.values()].sort((a,b)=>a.d.type.group.localeCompare(b.d.type.group,"en")||sort(a,b));
  for(let j=0;j<groups.length;j+=12)pages.push({id:"D-"+(101+j/12),kind:"details",title:"Doors and devices   /   "+(1+j/12),rows:groups.slice(j,j+12)});
  items.sort((a,b)=>a.l-b.l||sort(a,b));
  const capacity=block*2;
  for(let j=0;j<items.length;j+=capacity)pages.push({id:"E-"+(101+j/capacity),kind:"schedule",title:"Placement schedule   /   "+(1+j/capacity),rows:items.slice(j,j+capacity)});
  return pages.map((page,i)=>({...page,svg:(dark=false)=>{
    const p=plot(scene.doc.title+" / "+page.title,dark);
    const paint={plan:floorPlan,site:cover,civil:sitePlan,section:elevation,details,schedule}[page.kind];
    const scale=paint(p,scene,page,indices);
    frame(p,scene,page,scale,i+1,pages.length);
    return p.finish();
  }}));
}
