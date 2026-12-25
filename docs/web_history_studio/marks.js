import {clamp} from "../web_strata_studio/geometry.js";

export const ice="#6cc6ff",warm="#ff9956",white="#f1f2ed",dim="#a0acb6",grid="#475059";
const base="#05080a";
const months="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const unitFormat=new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
export const number=n=>unitFormat.format(n);
export function label(date){
  const [y,m,d]=date.split("-");
  return ((d?d+" ":"")+months[Number(m)-1]+" "+y).toUpperCase();
}
export const signed=(n,d=1)=>Number.isFinite(n)?(n>=.5*10**-d?"+":"")+Number(n.toFixed(d)).toFixed(d).replace("-","−"):"—";
export const value=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):"—";
export const at=s=>s.y*s.data.n+s.x;
export function interval(s){
  const a=s.data.frames[s.a],b=s.data.frames[s.b],d=b.first-a.last,h=b.last-a.first;
  return number(d)+(d===h?"":"–"+number(h))+(h===1?" DAY":" DAYS");
}

export function pen(c){
  const text=(s,x,y,size,color=dim,align="left",face=false)=>{
    c.fillStyle=color;c.textAlign=align;
    c.font=face?'600 '+size+'px "IBM Plex Sans Condensed",sans-serif':size+'px "JetBrains Mono",monospace';
    c.fillText(s,x,y);
    return c.measureText(s).width;
  };
  const box=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
  const line=(x,y,a,b,fill,width=1)=>{
    c.strokeStyle=fill;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
  };
  const ring=(x,y,r,fill)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.strokeStyle=fill;c.lineWidth=1.2;c.stroke();
  };
  return {text,box,line,ring};
}

export function cover(c,x,y,w,h,right=false){
  const shade=c.createLinearGradient(x,0,x+w,0);
  shade.addColorStop(right?1:0,"#030507ff");
  shade.addColorStop(right?.25:.75,"#030507c9");
  shade.addColorStop(right?0:1,"#03050700");
  c.fillStyle=shade;c.fillRect(x,y,w,h);
}

export function header(c,v,s){
  const {w,h,mobile,stacked}=v,{data}=s;
  const {text,line,box}=pen(c);
  const tiny=h<365,m=mobile?14:Math.round(clamp(.024*w,24,49));
  const top=tiny?14:mobile?20:m+2;
  const title=tiny?21:mobile?32:Math.round(clamp(w*.038,36,74));
  const sub=tiny?8:mobile?9:11;
  const short=tiny||mobile&&w<375;
  if(v.flat||s.pose.mag>1.12||stacked)cover(c,0,0,Math.min(.62*w,470),top+title+54);
  const name=data.subtitle.toUpperCase();
  const length=text(name,m,top,sub,dim);
  for(let i=0;i<5;i++){
    const x=m+length+14+i*5;
    line(x,top-1,x+3,top-8,warm,1.6);
  }
  text(data.title.toUpperCase(),m-1,top+title+3,Math.min(title,(mobile?w*.59:w*.37)/(.61*data.title.length)),white,"left",true);
  const prior=data.frames[s.a].spacing,now=data.frames[s.b].spacing;
  const gridName=data.kind==="building"?(v.flat?"FLOOR PLAN":"REGISTERED WIREFRAME"):
    data.strict?(s.classification?"20 m SCL":"10 m RGB")+"   /   STRICT MASK":
    s.classification?"20 m SCL   /   10 m GRID":data.datum+"   /   "+(prior&&now&&Math.abs(prior-now)>1e-6?
      Number(prior.toPrecision(4))+" → "+Number(now.toPrecision(4))+" m":
      Number(data.step.toPrecision(5))+" m GRID");
  if(!short)text(gridName,m,top+title+26,sub);
  if(!mobile){
    const proposed=v.span*135/v.zoom,p=10**Math.floor(Math.log10(proposed));
    const distance=([5,2,1].find(q=>q*p<=proposed)??1)*p;
    const scale=distance/v.span*v.zoom;
    const y=top+title+51;
    line(m,y,m+scale,y,dim);
    for(let i=0;i<=10;i++){
      const x=m+scale*i/10;
      line(x,y-3,x,y+(i%5?1:5),dim);
    }
    text(Number(distance.toPrecision(5))+" m",m+scale+12,y+3,10);
  }
  if(s.view==="wipe"){
    const x=w*s.split,y=h*(mobile?.36:.30);
    line(x,0,x,h,"#03050790",3);
    line(x,0,x,h,"#e9f5fcbb");
    if(!tiny){
      const width=mobile?20:100;
      if(x>width+6){box(x-width,y-12,width,24,ice);text(mobile?"A":data.frames[s.a].date,x-width/2,y+4,11,base,"center");}
      if(x<w-width-6){box(x,y-12,width,24,warm);text(mobile?"B":data.frames[s.b].date,x+width/2,y+4,11,base,"center");}
    }
    if(x>=17&&x<=w-17){
      const b=tiny?y:y+29;
      for(const d of [-1,1]){
        line(x+7*d,b,x+13*d,b-5,white,1.2);line(x+7*d,b,x+13*d,b+5,white,1.2);
      }
    }
  }
  if(!mobile){
    const y=h*.50,H=Math.min(250,h*.4);
    for(let i=0;i<41;i++){
      const t=y+H*(i/40-.5);
      line(w-4,t,w-(i%10===0?19:i%5===0?12:8),t,i%10===0?dim:grid);
    }
    box(w-20,y-1,16,2,warm);
  }
  return {m,top,sub,tiny};
}

export function profileBox(v){
  const {w,h,mobile}=v;
  const width=mobile?Math.min(w*.53,280):clamp(.235*w,240,455);
  const height=h<365?38:mobile?69:clamp(.114*h,66,116);
  const x=w-width-(mobile?15:Math.round(clamp(w*.024,24,49)));
  return {x,y:h-height-(h<365?16:mobile?29:45),w:width,h:height};
}

function trace(c,v,s){
  const {data,a,b,x,y}=s,{n,frames}=data;
  const p=profileBox(v),{text,line,box,ring}=pen(c);
  const start=y*n,r=frames[a].z.subarray(start,start+n),t=frames[b].z.subarray(start,start+n);
  let lo=Infinity,hi=-Infinity;
  for(const z of [r,t])for(const h of z)if(Number.isFinite(h)){lo=Math.min(lo,h);hi=Math.max(hi,h);}
  cover(c,p.x-42,p.y-27,p.w+62,p.h+52,true);
  if(!Number.isFinite(lo)){text("NO SECTION",p.x+p.w,p.y+p.h*.5,11,dim,"right");return;}
  const pos=i=>p.x+i*p.w/(n-1),val=z=>p.y+p.h-(z-lo)/Math.max(.01,hi-lo)*p.h;
  const size=v.mobile?9:10;
  const px=pos(x);
  if(v.h>=365){
    text(v.mobile?"W—E":"W — E    /    SECTION",p.x,p.y-11,size);
    text(value(hi,data.decimals)+" m",p.x+p.w,p.y-11,size,dim,"right");
    text("0",p.x,p.y+p.h+17,size);
    text(Number(v.span.toPrecision(6))+" m",p.x+p.w,p.y+p.h+17,size,dim,"right");
  }
  for(let i=0;i<=4;i++)line(pos((n-1)*i/4),p.y,pos((n-1)*i/4),p.y+p.h,"#30373d",.8);
  line(p.x,p.y+p.h,p.x+p.w,p.y+p.h,grid);
  const skip=Math.max(1,Math.round((n-1)/p.w));
  for(let i=0;i<n;i+=skip)if(Number.isFinite(r[i]+t[i])){
    line(pos(i),val(r[i]),pos(i),val(t[i]),t[i]>r[i]?"#ff925333":"#59baff36",1.6);
  }
  for(const [values,color] of [[r,ice],[t,warm]]){
    c.beginPath();
    let gap=true;
    for(let i=0;i<n;i++){
      if(!Number.isFinite(values[i])){gap=true;continue;}
      if(gap)c.moveTo(pos(i),val(values[i]));else c.lineTo(pos(i),val(values[i]));
      gap=false;
    }
    c.strokeStyle=color;c.lineWidth=v.mobile?1.1:1.45;c.stroke();
    if(Number.isFinite(values[x]))ring(px,val(values[x]),2.8,color);
  }
  line(px,p.y-2,px,p.y+p.h+1,"#eff4fbad");
}

function probe(c,v,s){
  const {data,a,b,x,y}=s,{n,frames}=data;
  const {line,ring,box}=pen(c);
  const k=at(s);
  const one=(id,color)=>{
    const z=frames[id].z,start=y*n;
    c.save();
    if(s.view==="wipe"){
      const cut=v.w*s.split;
      c.beginPath();c.rect(id===a?0:cut,0,id===a?cut:v.w-cut,v.h);c.clip();
    }
    c.beginPath();
    let gap=true;
    for(let i=0;i<n;i++){
      const h=z[start+i];
      if(!Number.isFinite(h)){gap=true;continue;}
      const [sx,sy]=v.point(i,y,h);
      if(gap)c.moveTo(sx,sy);else c.lineTo(sx,sy);
      gap=false;
    }
    c.strokeStyle="#020609b0";c.lineWidth=2.9;c.stroke();
    c.strokeStyle=color;c.lineWidth=1.15;c.stroke();
    if(Number.isFinite(z[k])){
      const [sx,sy]=v.point(x,y,z[k]);
      ring(sx,sy,7,"#06090c");ring(sx,sy,6,white);
      box(sx-2,sy-2,4,4,color);
      if(id===b&&!v.flat&&s.view==="change"&&Number.isFinite(frames[a].z[k])){
        const [u,t]=v.point(x,y,frames[a].z[k]);
        c.setLineDash([3,4]);line(sx,sy,u,t,"#f7f7f7ca",1.2);c.setLineDash([]);
        ring(u,t,3,ice);
      }
    }
    c.restore();
  };
  if(s.view==="wipe")one(a,ice);
  one(b,s.view==="change"?white:warm);
}

export function figure(c,v,s){
  const {data,result,a,b}=s,{frames}=data;
  const {text,box}=pen(c);
  probe(c,v,s);
  const {m,top,sub,tiny}=header(c,v,s);
  const right=v.w-m,k=at(s),h=v.h;
  const coverage=(result.coverage*100).toFixed(1)+"%";
  const b0=frames[a].z[k],b1=frames[b].z[k],delta=result.diff[k];
  const size=tiny?8:v.mobile?9:11;
  if(v.flat||s.pose.mag>1.12)cover(c,v.w-275,0,275,top+87,true);
  text(v.mobile?"OVERLAP":"COMMON AREA",right,top,sub,dim,"right");
  text(coverage,right,top+(v.mobile?24:37),v.mobile?23:35,white,"right",true);
  if(!tiny)text(interval(s),right,top+(v.mobile?42:59),sub,dim,"right");
  if(!v.mobile){
    const net=result.net;
    text("NET VOLUME",right,top+98,sub,dim,"right");
    text(net==null?"—":(net>0?"+":"")+number(net)+" m³",right,top+127,25,white,"right",true);
    if(s.view==="change"){
      for(const [i,color,name] of [[0,warm,"RISE"],[1,ice,"FALL"]]){
        const y=top+164+i*19;
        box(right-7,y-7,7,7,color);
        text(name+" > "+s.threshold+" m   "+number(i?result.fall:result.rise)+" m²",right-17,y+1,10,dim,"right");
      }
    }
  }
  const y=h-(tiny?15:v.mobile?24:36),big=tiny?22:v.mobile?31:clamp(.036*v.w,38,62);
  const available=Number.isFinite(delta);
  cover(c,0,y-big-63,v.mobile?v.w*.47:310,big+88);
  text(available?"B − A    /    PROBE":"NO PAIR",m,y-big-11,size);
  const change=signed(delta,data.decimals);
  const length=text(change,m-1,y-14,Math.min(big,.59*v.w/change.length),white,"left",true);
  if(available)text("m",m+length+6,y-14,size+3);
  if(!tiny){
    const left="A "+value(b0,data.decimals),right="B "+value(b1,data.decimals);
    const pt=Math.min(size,(v.w*.41-15)/(.62*(left.length+right.length)));
    const t=text(left,m,y+10,pt,ice);
    text(right,m+t+(v.mobile?9:17),y+10,pt,warm);
  }
  if(!v.mobile){
    const location=data.position?.(s.x,s.y)??("E "+(data.west+s.x*data.step).toFixed(0)+"    N "+(data.north-s.y*data.step).toFixed(0));
    text(location,m,y+29,size);
  }
  trace(c,v,s);
}
