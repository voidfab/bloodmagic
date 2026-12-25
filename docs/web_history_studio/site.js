import {selected} from "./revisions.js";
import {separation} from "./wire.js";
import {pen,header,cover,profileBox,ice,warm,dim,white,grid,interval,number} from "./marks.js";
import {clamp} from "../web_strata_studio/geometry.js";

function point(v,s,d){
  const {origin,span,levels,rank}=s.data;
  const [x,y,z]=d.anchor;
  const level=rank.get(d.level);
  return v.screen(.5+(x-origin[0])/span,.5-(y-origin[1])/span,
    z-origin[2]+span*separation(s,v)*(level-(levels.length-1)/2));
}

function visible(v,s,act){
  for(const [key,item] of s.result.changes){
    const {before,after,status}=item;
    const mark=(d,early,color)=>{
      if(!d||v.flat&&s.data.rank.get(d.level)!==s.y)return;
      const [x,y]=point(v,s,d);
      if(s.view==="wipe"&&((x<v.w*s.split)!==early))return;
      if(x>=0&&x<=v.w&&y>=0&&y<=v.h)act(d,key,x,y,color,early);
    };
    if(s.view==="wipe"){mark(before,true,ice);mark(after,false,warm);}
    if(s.view==="single")mark(after,false,warm);
    if(s.view==="change"){
      if(status==="Removed"||status==="Revised")mark(before,true,ice);
      mark(after,false,status==="Unchanged"?"#bcced4":warm);
    }
  }
}

export function place(s,key,prior=false){
  const item=s.result.changes.get(key);
  const d=(prior?item?.before:item?.after)??item?.after??item?.before??s.data.originals.get(key);
  if(!d)return;
  s.prior=!!item&&d===item.before&&d!==item.after;
  s.x=s.data.items.indexOf(key);
  s.y=s.data.rank.get(d.level);
}

export function selectLevel(s,level){
  s.y=clamp(level,0,s.data.levels.length-1);
  const floor=s.data.levels[s.y].id;
  const key=s.data.items.find(k=>{
    const d=s.result.changes.get(k);
    return d?.after?.level===floor||d?.before?.level===floor;
  });
  if(key)place(s,key,s.result.changes.get(key).after?.level!==floor);
  else s.x=s.data.items.findIndex(k=>!s.result.changes.has(k)&&s.data.originals.get(k).level===floor);
}

export function stepSite(s,dx,dy){
  if(dy){selectLevel(s,s.y-Math.sign(dy));return;}
  if(!dx)return;
  const {data}=s;
  const floor=data.levels[s.y].id;
  const list=data.items.filter(k=>{
    const item=s.result.changes.get(k);
    return item?.after?.level===floor||item?.before?.level===floor;
  });
  if(list.length){
    const pos=list.indexOf(data.items[s.x]);
    const key=list[(Math.max(0,pos)+Math.sign(dx)+list.length)%list.length];
    place(s,key,s.result.changes.get(key).after?.level!==floor);
  }
}

export function inspectSite(s,v,x,y){
  const bar=profileBox(v);
  if(s.notes&&x>=bar.x&&x<=bar.x+bar.w&&y>=bar.y-7&&y<=bar.y+bar.h+7){
    selectLevel(s,Math.floor((bar.y+bar.h-y)/bar.h*s.data.levels.length));
    return;
  }
  let best=20;
  visible(v,s,(item,key,u,t,color,early)=>{
    const d=Math.hypot(x-u,y-t);
    if(d<best){best=d;place(s,key,early);}
  });
}

function floors(c,v,s,sub){
  const {levels,frames}=s.data,p=profileBox(v);
  const {text,box,line}=pen(c);
  const row=p.h/levels.length,small=row<4;
  const a=frames[s.a],b=frames[s.b];
  const count=(f,l)=>Array.from(f.items.values()).filter(d=>d.level===l).length;
  const counts=levels.map(l=>[count(a,l.id),count(b,l.id)]);
  const maximum=Math.max(1,...counts.flat());
  const x=p.x+(v.mobile?3:23),w=p.w-(v.mobile?32:73);
  cover(c,p.x-33,p.y-33,p.w+65,p.h+62,true);
  if(v.h>=365){
    text(s.data.items.length?"PLACEMENTS":"LEVELS",p.x,p.y-14,sub);
    text("A / B",p.x+p.w,p.y-14,sub,dim,"right");
    text(levels[s.y].name.toUpperCase().slice(0,v.mobile?20:32),p.x,p.y+p.h+17,sub,white);
  }
  for(const [i,l] of levels.entries()){
    const y=p.y+p.h-(i+.5)*row;
    if(i===s.y)box(p.x-5,y-row/2,p.w+10,row,"#899fb635");
    if(!v.mobile&&row>=11)text(String(i+1).padStart(2,"0"),p.x,y+3,9,dim);
    line(x,y,x+w,y,grid,.8);
    const [u,t]=counts[i],thick=small?.6:clamp(row*.22,.75,4);
    if(a.levels.has(l.id))box(x,y-thick,Math.max(3,w*u/maximum),thick,ice);
    if(b.levels.has(l.id))box(x,y+.5,Math.max(3,w*t/maximum),thick,warm);
    if(row>=10)text(v.mobile?String(t):u+" / "+t,p.x+p.w,y+3,9,i===s.y?white:dim,"right");
  }
}

export function siteMarks(c,v,s){
  const {line,box,text,ring}=pen(c),{data,result,a,b}=s;
  const {floor,device,status}=selected(s);
  let cross;
  visible(v,s,(d,key,x,y,color)=>{
    if(device===d||status==="Unchanged"&&data.items[s.x]===key&&floor.id===d.level)cross=[x,y];
    const active=s.y===data.rank.get(d.level);
    const side=active?4:2.5;
    if(active)box(x-side/2-1,y-side/2-1,side+2,side+2,"#040709dd");
    box(x-side/2,y-side/2,side,side,active?color:color+"c6");
  });
  if(cross){
    const [x,y]=cross;
    ring(x,y,10,"#04090c");ring(x,y,9,white);
    for(const sign of [-1,1]){
      line(x+sign*8,y,x+sign*14,y,white);
      line(x,y+sign*8,x,y+sign*14,white);
    }
    if(!v.mobile){
      const left=x>v.w*.68?-1:1,dx=x+left*43,dy=y>v.h*.35?y-46:y+46;
      line(x+left*6,y+(dy<y?-6:6),dx,dy,white);
      const tag=device?.tag??data.items[s.x],w=Math.min(tag.length,22)*6.7+16;
      const corner=left===1?dx:dx-w;
      box(corner,dy-12,w,24,white);text(tag.slice(0,22),corner+7,dy+1,11,"#0a1115");
    }
  }
  const {m,top,sub,tiny}=header(c,v,s),r=v.w-m;
  if(s.pose.mag>1.1||v.flat)cover(c,r-(v.mobile?90:285),0,v.mobile?118:333,v.mobile?83:226,true);
  text("LEVELS",r,top,sub,dim,"right");
  text(data.frames[a].levels.size+" → "+data.frames[b].levels.size,r,top+(v.mobile?25:37),
    v.mobile?23:35,white,"right",true);
  if(!tiny)text(interval(s),r,top+(v.mobile?41:59),sub,dim,"right");
  if(!v.mobile){
    text("PLACEMENTS",r,top+96,sub,dim,"right");
    text(data.frames[a].items.size+" → "+data.frames[b].items.size,r,top+126,27,white,"right",true);
    for(const [i,color,label,value] of [[0,warm,"ADDED",result.added],[1,ice,"REMOVED",result.removed],[2,white,"REVISED",result.revised]]){
      const y=top+151+i*18;
      text(label+"    "+value,r-15,y,10,dim,"right");box(r-7,y-7,7,7,color);
    }
    text(number(data.frames[b].edges)+" EDGES AT B",r,top+222,10,dim,"right");
  }
  const y=v.h-(tiny?20:v.mobile?29:43);
  const name=(device?.tag??floor.name).toUpperCase(),width=v.mobile?v.w*.39:Math.min(.36*v.w,370);
  const size=Math.min(v.mobile?25:45,Math.max(14,width/(name.length*.63)));
  cover(c,0,y-size-58,width+m+38,size+108);
  text(device?status.toUpperCase():"FLOOR "+(s.y+1),m,y-size-7,sub,device?warm:dim);
  text(name.slice(0,v.mobile?15:30),m-1,y-10,size,white,"left",true);
  if(device&&!tiny){
    text(device.name.toUpperCase().slice(0,v.mobile?20:35),m,y+10,sub,dim);
    text((device.mount+" m"+(device.zone?"   /   "+device.zone:"")).slice(0,v.mobile?21:46),m,y+25,sub,dim);
  }
  floors(c,v,s,sub);
}
