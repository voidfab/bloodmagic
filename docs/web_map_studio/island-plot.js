import {context,mono,number} from "./atlas.js";
import {contours} from "./terrain.js";
import {raster} from "./island-grid.js";

const signal="#ff7643",white="#f3f1ec",black="#0b1014";
function line(c,path,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.stroke(path);
}
function label(c,text,x,y){
  c.textAlign="center";c.textBaseline="middle";c.lineWidth=3;
  c.strokeStyle="#0c1115d4";c.strokeText(text,x,y);c.fillStyle=white;c.fillText(text,x,y);
}

export function makeSurface(s){
  const {grid,sea,interval,mode,el}=s;
  const {w,h}=grid;
  const {data,land,stops}=raster(grid,s);
  s.land=land;
  const canvas=s.texture,g=canvas.getContext("2d");
  canvas.width=w;canvas.height=h;
  g.putImageData(new ImageData(data,w,h),0,0);
  s.text("dry",number(land*100/(w*h),1)+" %");
  s.text("area",number(land*grid.cell**2/1e6,1)+" km²");
  const show=el.contours.checked;
  if(show){
    if(s.lastInterval!==interval){
      s.lines=contours(grid.z,interval,w,h,2).map(({level,segments})=>{
        const path=new Path2D();
        for(let i=0;i<segments.length;i+=4){
          path.moveTo(segments[i],segments[i+1]);path.lineTo(segments[i+2],segments[i+3]);
        }
        return {level,path};
      });
      s.lastInterval=interval;
    }
    for(const {level,path} of s.lines){
      if(level<sea&&!el.bathy.checked)continue;
      const major=level%(interval*5)===0;
      line(g,path,level<sea?"#a8d8df42":major?"#191610ad":"#1d241c66",major?1.15:.68);
    }
  }
  if(mode===0){
    if(s.coastSea!==sea||!s.coast){
      const coast=new Path2D();
      for(const {level,segments:a} of contours(Float32Array.from(grid.z,v=>v-sea),12000,w,h,1)){
        if(level!==0)continue;
        for(let i=0;i<a.length;i+=4){
          coast.moveTo(a[i],a[i+1]);coast.lineTo(a[i+2],a[i+3]);
        }
      }
      s.coast=coast;s.coastSea=sea;
    }
    line(g,s.coast,"#c4f2efba",1.1);
  }
  el.key.hidden=!stops;
  if(stops){
    const min=stops[0][0],max=stops.at(-1)[0];
    el.ramp.style.background="linear-gradient(90deg,"+stops.map(([v,r,g,b])=>
      "rgb("+r+","+g+","+b+") "+(v-min)/(max-min)*100+"%").join(",")+")";
    s.text("low",mode===0?number(min+sea)+" m":s.band===3&&mode===2?"−40 °C":String(min));
    s.text("high",mode===0?number(max+sea)+" m":mode===1?max+"°":s.band===3?"45 °C":String(max));
  }
  s.surfaceDirty=false;
}

export function mapOverlay(s,c,v){
  const {grid,texture,tilted,el,current,profile,station}=s;
  const {w,h,k,screen}=v;
  if(!tilted){
    c.save();const [x,y]=screen(0,0,0);
    c.fillStyle="#060a0e";c.fillRect(0,0,w,h);
    c.drawImage(texture,x,y,k*grid.w,k*grid.h);
    if(el.grid.checked){
      const spacing=(k>3?1000:5000)/grid.cell;
      const path=new Path2D();c.font="10px "+mono;
      for(let i=spacing;i<grid.w;i+=spacing){
        const px=x+i*k;path.moveTo(px,y);path.lineTo(px,y+grid.h*k);
        if(px>169&&px<w-155)label(c,number(i*grid.cell/1000)+" E",px,Math.max(12,y+12));
      }
      for(let i=spacing;i<grid.h;i+=spacing){
        const py=y+(grid.h-i)*k;path.moveTo(x,py);path.lineTo(x+grid.w*k,py);
        if(py>83&&py<h-110)label(c,number(i*grid.cell/1000)+" N",Math.max(27,x+27),py);
      }
      line(c,path,"#e1f3f739",.8);
    }
    c.restore();
  }
  if(el.transect.checked){
    const path=new Path2D();
    for(const p of profile.rows)path.lineTo(...screen(p.x,p.y,p.z));
    line(c,path,"#091012be",4);line(c,path,"#f0e8db",1.65);
    c.font="600 12px "+mono;
    for(const [i,p] of [profile.rows[0],profile.rows.at(-1)].entries()){
      const [x,y]=screen(p.x,p.y,p.z);
      c.fillStyle=black;c.fillRect(x-11,y-11,22,22);
      c.strokeStyle=white;c.lineWidth=1.4;c.strokeRect(x-11,y-11,22,22);
      label(c,"AB"[i],x,y);
    }
  }
  const p=station==null?current:profile.rows[station];
  if(p){
    const [x,y]=screen(p.x,p.y,p.z);
    c.beginPath();c.arc(x,y,7,0,2*Math.PI);
    c.fillStyle=signal;c.fill();c.lineWidth=2;c.strokeStyle=black;c.stroke();
    c.fillStyle=black;c.fillRect(x-1,y-4,2,8);c.fillRect(x-4,y-1,8,2);
  }
  if(!tilted){
    const px=grid.cell/k;
    const step=[10,25,50,100,250,500,1000,2000,5000,10000,20000].filter(v=>v/px<=110).at(-1)??10;
    const size=step/px;
    c.fillStyle="#04090eca";c.fillRect(w-size-30,h-49,size+20,35);
    c.font="10px "+mono;label(c,step<1000?step+" m":step/1000+" km",w-size/2-20,h-36);
    c.strokeStyle=white;c.lineWidth=1.25;c.beginPath();
    c.moveTo(w-size-20,h-26);c.lineTo(w-size-20,h-21);c.lineTo(w-20,h-21);c.lineTo(w-20,h-26);c.stroke();
  }
}

export function section(s){
  const {c,w,h}=context(s.el.plot);
  if(!w||!h)return;
  const {rows,length}=s.profile;
  const lo=Math.floor(Math.min(s.sea,...rows.map(p=>p.z))/500)*500;
  const hi=Math.max(lo+500,Math.ceil(Math.max(s.sea,...rows.map(p=>p.z))/500)*500);
  const left=49,dx=w-left-12,top=10,dy=h-34;
  const X=i=>left+dx*i/(rows.length-1),Y=z=>top+dy*(hi-z)/(hi-lo);
  const sea=Y(s.sea);
  c.font="10px "+mono;c.fillStyle="#aebdc6";c.textBaseline="middle";
  const ticks=w<540?3:6;
  for(let i=0;i<=ticks;i++){
    const x=left+dx*i/ticks;
    c.fillStyle="#283238";c.fillRect(x,top,1,dy);c.fillStyle="#aebdc6";
    c.textAlign=!i?"left":i===ticks?"right":"center";
    c.fillText(number(length/1000*i/ticks,1)+(i===ticks?" km":""),x,h-7);
  }
  c.textAlign="right";
  for(const z of [lo,hi])c.fillText(number(z),left-8,Y(z));
  c.fillStyle="#4e859d44";c.fillRect(left,sea,dx,top+dy-sea);
  c.fillStyle="#82bacd";c.fillRect(left,sea,dx,1);
  const path=new Path2D();
  rows.forEach((p,i)=>path.lineTo(X(i),Y(p.z)));
  line(c,path,"#ff965f",1.6);
  path.lineTo(left+dx,top+dy);path.lineTo(left,top+dy);path.closePath();
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,"#ff743375");g.addColorStop(1,"#492d1838");
  c.fillStyle=g;c.fill(path);
  if(s.station!=null){
    const i=s.station,x=X(i);
    c.fillStyle=white;c.fillRect(x,top,1,dy);c.fillRect(x-3,Y(rows[i].z)-3,6,6);
  }
}
