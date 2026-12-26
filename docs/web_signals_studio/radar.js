import {$,bearing,clamp,date,dim,hot,scrub,surface,time,white} from "./drawing.js";
import {css,raster} from "./raster.js";
import {nearest,probe} from "./volume.js";

const rad=Math.PI/180;
export function radar(kernel,changed){
 let volume,slices,points,theta,dist,img,key,k;
 function inspect(){
   return {...probe(kernel,slices[k],theta,dist),k,theta,dist};
 }
 function draw(){
   if(!volume||!$("disc").clientWidth)return;
   const field=inspect();
   if(spatial){
     try{cloud.draw(volume,field)}
     catch(e){failed("3D unavailable. Showing the plan.");return}
   }else plan();
   readout(field);
   section();
   $("back").disabled=k===0;
   $("next").disabled=k===slices.length-1;
   $("sweep").value=k;
   changed(field);
 }
 function aim(a,m,i=k){
   theta=(a%360+360)%360;
   dist=clamp(m,0,150);
   k=clamp(Math.round(i),0,slices.length-1);
   draw();
 }
 function load(data,fix){
   volume=data;slices=data.slices;key=null;
   $("station").textContent=volume.station;
   $("sweep").replaceChildren(...slices.map((s,i)=>new Option(String(i+1).padStart(2,'0')+"  /  "+s.tilt.toFixed(2)+"°",i)));
   const same=slices.every(s=>s.step===slices[0].step);
   $("spec").textContent=slices.length+" TILTS"+(same?"　/　"+slices[0].step*1000+" M GATES":"");
   setSite(fix);
 }
 function setSite(fix){
   points=fix?[fix,...volume.points.filter(p=>Math.abs(p.b-fix.b)>.001||Math.abs(p.d-fix.d)>.001)]:volume.points;
   $("landmarks").replaceChildren(...points.map(p=>{
     const b=document.createElement("button");
     b.textContent=p.name;b.title="Aim at "+p.name;
     b.onclick=()=>aim(p.b,p.d,0);
     return b;
   }));
   const start=points[0]||{b:15,d:50};
   aim(start.b,start.d,0);
 }
 $("back").onclick=()=>aim(theta,dist,k-1);
 $("next").onclick=()=>aim(theta,dist,k+1);
 $("sweep").onchange=e=>aim(theta,dist,+e.target.value);
 scrub($("plan"),(x,y)=>{
   const {cx,cy,r}=planGeo;
   aim(Math.atan2(x-cx,cy-y)/rad,Math.hypot(x-cx,y-cy)*150/r);
 },d=>aim(theta+(d==="Left"?-1:d==="Right"?1:0),dist+(d==="Up"?1:d==="Down"?-1:0)));
 scrub($("slice"),(x,y,start)=>{
   const {cx,dx,dy,base}=sectionGeo,m=clamp((x-cx)/dx,-150,150);
   const a=(start+(m<0?180:0))%360;
   let best=Infinity,chosen=k;
   for(const [n,s] of slices.entries()){
     const f=probe(kernel,s,a,Math.abs(m));
     if(f.height===null||f.height>12)continue;
     const delta=Math.abs(f.height-(base-y)/dy);
     if(delta<best){best=delta;chosen=n}
   }
   aim(a,Math.abs(m),chosen);
 },d=>d==="Up"||d==="Down"?aim(theta,dist,k+(d==="Up"?1:-1)):aim(theta,dist+(d==="Left"?-1:1)),()=>theta);

 let cloud,spatial=false,planGeo,revision=0;
 function failed(message){
   $("volumeView").disabled=true;
   $("volumeView").title=message;
   toggle(false);
   $("hint").textContent=message;
 }
 function hint(){
   return spatial?"Drag to orbit. Scroll to zoom. Cut removes the near side of the section.":
     "Drag the radar to turn the section. Select a beam to change elevation.";
 }
 async function toggle(on){
   const current=++revision;
   if(on&&!cloud){
     try{
       const {cloudView}=await import("./cloud.js");
       if(current!==revision)return;
       cloud??=cloudView(kernel,failed);
     }catch(e){
       if(current!==revision)return;
       console.warn("Radar volume",e.message);
       failed("Volume view needs WebGL 2. The plan remains available.");
       return;
     }
   }
   spatial=on;
   $("plan").hidden=on;
   $("medLabel").textContent=on?"PROBE TILT":"MEDIAN ELEV.";
   $("axes").hidden=$("cloud").hidden=$("volumeTools").hidden=!on;
   $("volumeView").setAttribute("aria-pressed",String(on));
   $("flatView").setAttribute("aria-pressed",String(!on));
   $("hint").textContent=hint();
   draw();
 }
 $("flatView").onclick=()=>toggle(false);
 $("volumeView").onclick=()=>toggle(true);
 function readout(field){
  const s=slices[k];
  $('db').textContent=field.dbz===null?'—':field.dbz.toFixed(1);
  $('gate').textContent=field.gate===null?'OUT OF RANGE':field.dbz===null?'NO RETURN':'EL '+field.tilt.toFixed(2)+'°　/　'+field.slant.toFixed(1)+' KM';
  $('angle').textContent=(spatial?field.tilt:s.tilt).toFixed(2)+'°';
  $('sweepTime').textContent=time(field.time);
  $('ray').textContent=bearing(theta)+'　/　'+dist.toFixed(1)+' km';
  $('day').textContent=date(field.time);
  $('plan').setAttribute('aria-label','Radar at '+$('ray').textContent+', '+(field.dbz===null?$('gate').textContent:field.dbz+' dBZ')+'. Arrow keys change bearing and distance.');
 }

 function plan(target){
  const {w,h,c,d,line,box,ring,text}=surface(target??'plan'),s=slices[k],small=w<540;
  const r=Math.max(8,Math.floor(Math.min(w-(small?31:72),h-(small?156:118))/2)),cx=w/2,cy=h/2-8;
  const size=2*r,side=Math.min(2048,Math.round(size*d)),stamp=side+'-'+k;
  if(!target)planGeo={r,cx,cy};
  if(key!==stamp){
    img=document.createElement('canvas');img.width=img.height=side;
    img.getContext("2d").putImageData(new ImageData(raster(s,side),side,side),0,0);
    key=stamp;
  }
  c.drawImage(img,cx-r,cy-r,size,size);
  const pt=(a,dist)=>[cx+dist*Math.sin(rad*a),cy-dist*Math.cos(rad*a)];
  for(let i=0;i<360;i++){
    const is=i%30===0;
    line(...pt(i,r+3),...pt(i,r+(is?12:i%5?5:8)),is?white:i%5?'#38515f':dim);
    if(is){
      line(cx,cy,...pt(i,r),'#02142150');
      if(!small||i%90===0)text(i===0?'N':String(i).padStart(3,'0'),...pt(i,r+(small?19:24)),i?dim:white,'center',small?9:11);
    }
  }
  for(let i=1;i<=6;i++){
    ring(cx,cy,i*r/6,i===6?'#809caa':'#04182177');
    if(i%2===0&&i<6){
     const [x,y]=pt(270,i*r/6);box(x-13,y-9,26,16,'#08131edb');text(i*25,x,y,white,'center');
    }
  }
  const pos=pt(theta,r*dist/150);
  line(...pt(theta+180,r+11),...pt(theta,r+11),'#070d17af',3);
  line(...pt(theta+180,r+11),...pt(theta,r+11),hot,1.2);
  for(const a of [theta,theta+180])ring(...pt(a,r+3),3,hot,1,hot);
  ring(cx,cy,4,white,1,'#050a0e');
  for(const [idx,p] of points.entries()){
    const [x,y]=pt(p.b,p.d*r/150);
    ring(x,y,4,white,1.1,'#03070b');
    const w=6*p.name.length+12;
    const left=clamp(idx===0?x-w-12:x+10,0,2*cx-w);
    box(left,y-10,w,19,'#091316ed');text(p.name.toUpperCase(),left+6,y,white,'left',9.8);
  }
  ring(...pos,10,'#061017',3.5);ring(...pos,10,hot,1.6);
  const bw=Math.min(w*.34,235),x=cx-bw/2,y=cy+r+(small?33:37);
  for(let i=0;i<=100;i++)box(x+i*bw/100,y,bw/100+.5,6,css[66+i]);
  for(let i=0;i<=5;i++)text(i*10,x+i*bw/5,y+17,dim,'center',9);
 }
 let sectionGeo;
 function section(target){
  const {c,w,h,line,box,text,ring}=surface(target??'slice'),cx=(w+19)/2,dx=(w-49)/300,dy=(h-33)/12;
  const base=h-22,axis=m=>cx+m*dx,level=z=>base-dy*z;
  if(!target)sectionGeo={cx,dx,base,dy};
  for(let i=-150;i<=150;i+=50){line(axis(i),10,axis(i),base);text(i===0?volume.station:Math.abs(i),axis(i),h-7,i?dim:white,'center')}
  for(let a=0;a<=12;a+=3){line(36,level(a),w-7,level(a));text(a,21,level(a),dim,'right')}
  c.save();c.beginPath();c.rect(34,level(12),w-49,base-level(12));c.clip();
  for(const dir of [-1,1]){
    for(const [u,s] of slices.entries()){
      const i=nearest(s,theta+(dir<0?180:0));
      const pos=kernel.beam(s.el[i],s.offset,s.step,s.cols);
      for(let j=0;j<s.cols;j++){
        const z0=pos[2*j+1];if(z0>12)break;
        const v=s.codes[i*s.cols+j],x=axis(dir*pos[2*j]),y=level(z0);
        if(v)box(x-1,y-(u===k?2:1),1.65,u===k?4:2.3,css[v]);
        else if(j%6===0)box(x-1,y,1,1,'#455664');
      }
    }
  }
  c.restore();
  const zz=probe(kernel,slices[k],theta,dist).height??NaN;
  line(axis(dist),level(12),axis(dist),base,hot);
  if(zz>=0&&zz<=12)ring(axis(dist),level(zz),5,hot,1.5,'#070b0b');
  $('alt').textContent=Number.isFinite(zz)?'BEAM '+(zz>=0?'+':'')+zz.toFixed(2)+' KM':'OUT OF RANGE';
  $('bearing').textContent=bearing((theta+180)%360)+' — '+bearing(theta);
 }
 return {load,draw,inspect,aim,setSite,hint,section,plan:target=>spatial?cloud.print(target):plan(target),
   camera:()=>spatial?cloud.report():null,toggle};
}
