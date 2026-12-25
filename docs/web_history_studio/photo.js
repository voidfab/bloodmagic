import {at,pen,profileBox,header,cover,ice,warm,dim,white,number} from "./marks.js";
import {names,lightness,snowAt} from "./satellite.js";
import {clamp} from "../web_strata_studio/geometry.js";

function texture(frame,previous,result,classified){
  const {rgba,codes}=frame,n=Math.sqrt(rgba.length/4);
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=n;
  const c=canvas.getContext("2d"),image=c.createImageData(n,n),pixels=image.data;
  if(!previous&&!classified)pixels.set(rgba);
  else for(let i=0,k=0;i<n*n;i++,k+=4){
    if(!rgba[k+3]||previous&&!previous.rgba[k+3])continue;
    const v=lightness(rgba,i);
    let r,g,b;
    if(classified){
      const before=previous?.codes[i]===11,after=codes[i]===11;
      // A class change sets the hue. Keep B's relief and texture
      // visible with one luminance curve across all observations.
      const l=clamp((v-24)/214);
      if(previous&&before!==after){
        if(before){r=85+234*l;g=22+121*l+79*l*l;b=10+34*l+62*l*l;}
        else {r=12+71*l;g=65+130*l;b=148+136*l;}
      }else if(after){
        r=55+151*l;g=71+152*l;b=79+154*l;
      }else{r=10+.30*v;g=14+.32*v;b=17+.35*v;}
    }else{
      const dist=result.diff[i];
      const t=Math.sqrt(clamp((dist-result.threshold)/(256-result.threshold)));
      if(dist<=result.threshold){r=6+v*.22;g=9+v*.24;b=13+v*.26;}
      else{r=101+t*219;g=29+t*169;b=11+t*t*128;}
    }
    pixels[k]=r;pixels[k+1]=g;pixels[k+2]=b;pixels[k+3]=255;
  }
  c.putImageData(image,0,0);
  return canvas;
}

export function imageMap(c,v,s){
  const {a,b,data,view,split,classification,result}=s;
  const {n,frames}=data;
  const span=v.zoom*n/(n-1),x=v.cx-span*.5,y=v.cy-span*.5;
  const side=(id,left,right)=>{
    if(left>=right)return;
    const frame=frames[id],prev=view==="change"?frames[a]:null;
    let tex=frame.tex;
    if(!tex||tex.prev!==prev||tex.classification!==classification||tex.threshold!==result.threshold){
      tex=frame.tex={prev,classification,threshold:result.threshold,image:texture(frame,prev,result,classification)};
    }
    c.save();
    c.beginPath();c.rect(left,0,right-left,v.h);c.clip();
    c.fillStyle="#0b1116";c.fillRect(x,y,span,span);
    c.save();c.beginPath();c.rect(x,y,span,span);c.clip();
    c.beginPath();
    for(let pos=-v.h;pos<v.w;pos+=10){c.moveTo(pos,v.h);c.lineTo(pos+v.h,0);}
    c.strokeStyle="#28323a";c.lineWidth=1;c.stroke();c.restore();
    c.imageSmoothingEnabled=span/n<1;
    c.drawImage(tex.image,x,y,span,span);
    c.restore();
  };
  if(view==="wipe")side(a,0,v.w*split);
  side(b,view==="wipe"?v.w*split:0,v.w);
  const {line}=pen(c);
  for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
    const u=x+i*span,t=y+j*span;
    line(u,t,u+(i?-11:11),t,white);line(u,t,u,t+(j?-11:11),white);
  }
}

export function photoMarks(c,v,s){
  const {data,a,b,result,classification,view}=s,{n,frames}=data;
  const {line,text,ring,box}=pen(c);
  const [px,py]=v.point(s.x,s.y);
  const k=at(s),d=result.diff[k];
  const x0=v.cx-v.zoom*.5;
  if(py>0&&py<v.h){
    line(x0,py,x0+v.zoom,py,"#05080dd9",2);
    line(x0,py,x0+v.zoom,py,"#fff4dbb5",.8);
    ring(px,py,8,"#030609");ring(px,py,7,white);
    box(px-2,py-2,4,4,warm);
  }
  const {top,sub,tiny,m}=header(c,v,s);
  const right=v.w-m;
  if(!v.mobile||s.pose.mag>1.12)cover(c,v.w-(v.mobile?125:290),0,v.mobile?125:290,top+(v.mobile?42:155),true);
  text("OVERLAP",right,top,sub,dim,"right");
  text((result.coverage*100).toFixed(1)+"%",right,top+(v.mobile?24:37),v.mobile?23:35,white,"right",true);
  const count=x=>result.measured?(100*x/result.measured).toFixed(1)+"%":"—";
  if(!v.mobile){
    if(classification){
      const {gain,loss,stable}=result.snow;
      text("SNOW / ICE    A → B",right,top+76,sub,dim,"right");
      text(count(stable+loss)+" → "+count(stable+gain),right,top+104,25,white,"right",true);
      if(view==="change"){
        text("CLASS LOST    "+count(loss),right,top+131,sub,warm,"right");
        text("CLASS GAINED    "+count(gain),right,top+151,sub,ice,"right");
      }
    }else{
      text("RGB DISTANCE > "+s.threshold,right,top+76,sub,dim,"right");
      text(count(result.changed),right,top+104,26,white,"right",true);
      text(number(result.measured)+" PIXELS PAIRED",right,top+131,sub,dim,"right");
    }
  }
  const y=v.h-(tiny?12:v.mobile?29:42),big=tiny?22:v.mobile?31:50;
  cover(c,0,y-big-60,v.mobile?v.w*.49:328,big+100);
  if(classification){
    text("SNOW / ICE    A → B",m,y-big-8,sub);
    const label=snowAt(s);
    text(label.toUpperCase(),m-1,y-11,Math.min(big,.063*v.w),label==="Lost"?warm:label==="Gained"?ice:white,"left",true);
  }else{
    text("RGB DISTANCE",m,y-big-8,sub);
    text(Number.isFinite(d)?d.toFixed(1):"—",m-1,y-11,big,white,"left",true);
  }
  const name=f=>{
    if(!f.rgba[k*4+3])return f.originalCodes?.[k]?"MASKED · "+(f.originalCodes[k]===2?"SHADOW":"OTHER"):"NO DATA";
    return s.classification?names[f.codes[k]].toUpperCase():Array.from(f.rgba.subarray(4*k,4*k+3)).join(" ");
  };
  if(!tiny){
    text("A   "+name(frames[a]),m,y+7,sub,ice);
    text("B   "+name(frames[b]),m,y+22,sub,warm);
  }
  const p=profileBox(v);
  cover(c,p.x-38,p.y-30,p.w+54,p.h+53,true);
  if(!tiny){
    text(classification&&!v.mobile?"W—E   /   LUMA + SNOW":"W—E   /   LUMA",p.x,p.y-10,sub);
    text("255",p.x+p.w,p.y-10,sub,dim,"right");
    text("0",p.x,p.y+p.h+(classification?23:16),sub);
    text(v.span+" m",p.x+p.w,p.y+p.h+(classification?23:16),sub,dim,"right");
  }
  for(let i=0;i<=4;i++)line(p.x+i*p.w/4,p.y,p.x+i*p.w/4,p.y+p.h,"#343b42");
  const axis=i=>p.x+p.w*i/(n-1);
  for(const [id,color] of [[a,ice],[b,warm]]){
    c.beginPath();
    let gap=true;
    for(let i=0;i<n;i++){
      const l=lightness(frames[id].rgba,s.y*n+i);
      if(!Number.isFinite(l)){gap=true;continue;}
      const t=p.y+p.h*(1-l/255);
      if(gap)c.moveTo(axis(i),t);else c.lineTo(axis(i),t);
      gap=false;
    }
    c.strokeStyle=color;c.lineWidth=1;c.stroke();
  }
  if(classification){
    // Two discrete snow strips align to the profile at sample centres.
    for(const [id,y,color] of [[a,p.y+p.h+2,ice],[b,p.y+p.h+6,warm]]){
      const codes=frames[id].codes,offset=s.y*n;
      for(let i=0;i<n;){
        const value=codes[offset+i],start=i++;
        while(i<n&&codes[offset+i]===value)i++;
        const lo=axis(Math.max(0,start-.5)),hi=axis(Math.min(n-1,i-.5));
        if(value)box(lo,y,hi-lo,3,value===11?color:"#20272d");
      }
    }
  }
  line(axis(s.x),p.y-4,axis(s.x),p.y+p.h+(classification?10:2),white);
}
