import {anchor,deviceAt} from "./station.js";
import {clamp,mix} from "./geometry.js";

// A strand is one real placement in this document. The two sides are
// classifications of the same item, never inferred wiring or traffic.
const categories=[
  ["opening","Openings"],["security","Security"],["smart","Smart"],
  ["sensor","Sensors"],["safety","Safety"],["network","Network"]
];

export function register(kernel,{devices,floors}){
  const groups=categories.filter(([kind])=>devices.some(d=>d.kind===kind))
    .map(([kind,label])=>({kind,label,count:devices.filter(d=>d.kind===kind).length}));
  const rows=floors.length,cols=groups.length;
  const buckets=Array.from({length:rows*cols},()=>[]);
  for(const d of devices){
    const group=groups.findIndex(g=>g.kind===d.kind);
    if(group<0)throw Error("Unknown placement group.");
    buckets[d.floor*cols+group].push(d);
  }
  const table=kernel.flow(buckets.map(a=>a.length),rows,cols);
  const bands=[];
  for(const [i,items] of buckets.entries())if(items.length){
    bands.push({row:Math.floor(i/cols),col:i%cols,items,
      start:table[3*i],end:table[3*i+1],width:table[3*i+2]});
  }
  return {groups,bands};
}

export function flowBox(w,h){
  const tall=w<770&&w<h*1.32;
  const small=w<1000||h<520;
  const tight=h<365;
  const m=small?16:32;
  const x0=tall?64:small?.395*w:.427*w;
  const x1=w-(small?81:Math.min(182,w*.14));
  const top=tall?h*.43:small?40:Math.min(112,h*.123);
  const bottom=h-(small?42:Math.min(110,h*.125));
  const gap=clamp((bottom-top)*.048,9,32);
  // The graphic travels with the same camera as the plan, so a selected
  // symbol stays visible as the register opens and closes.
  const cx=tall?w/2:w*.172,cy=tall?h*.224:h*.50;
  const size=tall?Math.min(w*.9,h*.474):Math.min(w*(small?.277:.326),h*.77);
  return {w,h,small,tall,tight,m,x0,x1,top,bottom,gap,cx,cy,size};
}

export function strands(scene,box){
  const {top,bottom,gap}=box;
  const {groups,bands}=scene.flow;
  const space=bottom-top-gap*(Math.max(scene.floors.length,groups.length)-1);
  return bands.map(b=>({...b,y0:top+space*b.start+b.row*gap,
    y1:top+space*b.end+b.col*gap,thickness:space*b.width}));
}

function labels(scene,bands){
  const {groups}=scene.flow;
  const positions=(items,left)=>items.map((item,i)=>{
    const list=bands.filter(b=>(left?b.row:b.col)===i);
    const size=list.reduce((s,b)=>s+b.thickness,0);
    const top=(left?list[0].y0:list[0].y1)-list[0].thickness*.5;
    return {item,top,size,center:top+size*.5};
  });
  return [positions(scene.floors,true),positions(groups,false)];
}

// Invert the monotone x(t) of the same cubic as the drawing. At crossings
// the nearest centre line wins, with the highlighted band drawn in front.
export function onFlow(scene,probe,v,x,y){
  const box=flowBox(v.width,v.height),{x0,x1,top,bottom,tall}=box;
  if(tall?y<top-22:x<x0-78)return deviceAt(scene,probe,v,x,y);
  if(y<top-10||y>bottom+10)return probe;
  const bands=strands(scene,box);
  if(x<x0||x>x1){
    const left=x<x0;
    const nodes=labels(scene,bands)[left?0:1];
    const found=nodes.find(n=>Math.abs(n.center-y)<=Math.max(n.size*.5,9));
    if(!found)return probe;
    const list=scene.devices.filter(d=>left?d.floor===nodes.indexOf(found):d.kind===found.item.kind);
    const index=list.indexOf(probe);
    return list[(index+1)%list.length];
  }
  let lo=0,hi=1;
  for(let k=0;k<14;k++){
    const t=(lo+hi)/2;
    if(mix(x0,x1,t*(1.5-1.5*t+t*t))<x)lo=t;
    else hi=t;
  }
  const f=lo*lo*(3-2*lo);
  let best=Infinity,hit=probe;
  for(const b of bands){
    const dy=y-mix(b.y0,b.y1,f);
    if(Math.abs(dy)>Math.max(2,b.thickness/2))continue;
    const score=Math.abs(dy)/b.thickness-(b.items.includes(probe)?.5:0);
    if(score<best){
      best=score;
      const index=clamp(Math.floor((dy/b.thickness+.5)*b.items.length),0,b.items.length-1);
      hit=b.items[index];
    }
  }
  return hit;
}

function ribbon(ctx,box,b,probe,colors,tint){
  const {x0,x1}=box,c=(x0+x1)*.5,{y0,y1,items,thickness}=b;
  const index=items.indexOf(probe);
  const selected=index>=0,active=items[0].floor===probe.floor||items[0].kind===probe.kind;
  const opacity=ctx.globalAlpha;
  const color=selected?colors.spot:tint;
  const brush=ctx.createLinearGradient(x0,0,x1,0);
  brush.addColorStop(0,selected?colors.spot:colors.light);
  brush.addColorStop(.52,color);
  brush.addColorStop(1,selected?colors.spot:tint);
  const t=thickness*.49;
  function path(k,reverse=false){
    if(reverse)ctx.bezierCurveTo(c,y1+k,c,y0+k,x0,y0+k);
    else{ctx.moveTo(x0,y0+k);ctx.bezierCurveTo(c,y0+k,c,y1+k,x1,y1+k);}
  }
  ctx.beginPath();path(-t);ctx.lineTo(x1,y1+t);path(t,true);ctx.closePath();
  ctx.fillStyle=brush;
  ctx.globalAlpha=opacity*(selected?.5:active?.21:.105);ctx.fill();
  const step=thickness/items.length;
  ctx.globalAlpha=opacity*(selected?.58:active?.37:.19);
  ctx.strokeStyle=brush;
  ctx.lineWidth=clamp(step*.39,.44,1.15);
  ctx.beginPath();
  for(let i=0;i<items.length;i++)path((i+.5-items.length/2)*step);
  ctx.stroke();
  ctx.globalAlpha=opacity;
  if(selected){
    const at=(index+.5-items.length/2)*step;
    ctx.beginPath();path(at);
    ctx.strokeStyle="#fffbec";ctx.lineWidth=1.3;ctx.stroke();
    for(const [x,y] of [[x0,y0+at],[x1,y1+at]]){
      ctx.fillStyle="#fffbec";ctx.fillRect(x-2,y-2,4,4);
    }
  }
}

export function drawFlow(ctx,v,scene,probe,colors,pen,annotated){
  const box=flowBox(v.width,v.height);
  const {w,h,x0,x1,small,tall,tight,m,top,bottom}=box;
  const bands=strands(scene,box);
  const [floors,groups]=labels(scene,bands);
  const {line,dot,label}=pen;
  const active=bands.find(b=>b.items.includes(probe));
  const palette=[colors.light,"#5c8eff","#9b92ff",colors.ice,"#f6b26c","#49d3be"];
  ctx.save();
  ctx.globalAlpha=clamp((v.flow-.44)/.56);
  for(const b of bands)if(b!==active)ribbon(ctx,box,b,probe,colors,palette[b.col]);
  ribbon(ctx,box,active,probe,colors);
  const [u,t]=anchor(probe,v);
  dot(u,t,9,colors.spot,true);dot(u,t,4,"#080b0e");dot(u,t,2.5,colors.spot);
  const muted="#a4b1bb",rule="#3b474f",paper="#f2f4f2";
  for(const [k,list] of [floors,groups].entries()){
    const left=k===0,x=left?x0:x1,sign=left?-1:1;
    for(const [i,{item,top:y,size,center}] of list.entries()){
      const selected=left?probe.floor===i:probe.kind===item.kind;
      const ink=selected?colors.spot:left?colors.light:palette[i];
      ctx.fillStyle=ink;ctx.fillRect(x+sign*3,y,sign*(small?2:5),size);
      if(!annotated)continue;
      const text=left?item.number:item.label.toUpperCase();
      const a=left?"right":"left";
      if(small){
        label(text,x+sign*10,center+(size<19?3:-1),10,selected?ink:paper,a);
        if(size>=19)label(String(item.count),x+sign*10,center+11,9,muted,a);
      }else{
        label(text,x+sign*19,center+4,12,selected?ink:paper,a);
        label(String(item.count),x+sign*(left?67:95),center+4,12,selected?ink:muted,a);
      }
    }
  }
  if(!annotated){ctx.restore();return;}
  // Marginal measurements belong to the floor plan on this projection.
  const floor=scene.floors[probe.floor];
  const group=groups[active.col].item;
  const size=small?10:11;
  label("LEVEL",x0,top-16,size,muted,"right");
  label("SYSTEM",x1,top-16,size,muted);
  if(x1-x0>160)label(scene.devices.length+" PLACEMENTS",(x0+x1)/2,top-16,size,muted,"center");
  const focus=floor.number+"  /  "+group.label.toUpperCase()+"   "+active.items.length+" OF "+group.count;
  line(x0,bottom+12,x1,bottom+12,rule);
  label(focus,(x0+x1)/2,bottom+(small?30:42),size,colors.spot,"center");
  if(tall){
    label(scene.title.toUpperCase(),m,30,21,paper,"left",true);
    label(probe.tag,w-m,29,17,colors.spot,"right",true);
    if(h>484){
      label(floor.name.toUpperCase(),m,48,9,muted);
      label(probe.name,w-m,48,10,muted,"right");
    }
  }else{
    const head=small?26:47;
    label("03   /   EQUIPMENT FLOW",m,head,small?10:12,colors.ice);
    label(scene.title.toUpperCase(),m,head+(small?28:58),small?clamp(w*.033,19,30):clamp(w*.033,34,60),paper,"left",true);
    const base=h-(small?16:40);
    label(floor.name.toUpperCase(),m,base-(small?47:78),size,colors.ice);
    label(probe.tag,m,base-(small?20:36),small?24:43,colors.spot,"left",true);
    label(probe.name,m,base,small?10:14,paper);
    if(!tight&&!small)label(probe.zone+"   /   "+probe.mount.toFixed(2)+" m",m,base-110,12,muted);
  }
  ctx.restore();
}
