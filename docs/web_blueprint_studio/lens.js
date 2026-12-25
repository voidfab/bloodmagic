// A geometric preview of a mounted device. There is no stream or sensor
// connection. The camera and the CAD symbol use the same lens pivot.
import {angle,opticalAxis} from "./fixtures.js";
import {clamp,code} from "./geometry.js";
import {drawEye} from "./eye-view.js";
import {rad} from "./render.js";
import {context,gestures,download,mono} from "../web_map_studio/atlas.js";

const degrees=a=>a*180/Math.PI;
const decimal=n=>Number(n.toFixed(2));
export function mountedEye(d,heading=angle(degrees(d.aim)),tilt=d.item.tilt,fov=d.item.fov){
  const {origin:[x,y,z],pitch,dir}=opticalAxis(d,rad(heading),tilt);
  return {source:d.item.tag,x,y,height:z-d.anchor[2]+d.item.mount,yaw:Math.PI/2-dir,pitch,fov};
}
export function aim(d,heading,tilt,fov){
  const pan=angle(heading-degrees(d.heading)+180)-180;
  return {...d.item,pan,tilt,fov};
}

function reticle(c,w,h,eye){
  const scale=clamp(w/940,.7,2.6),inset=17*scale,tick=19*scale;
  c.save();
  c.lineWidth=scale;c.strokeStyle="#a9d0daab";
  c.beginPath();
  for(const x of [inset,w-inset])for(const y of [inset,h-inset]){
    c.moveTo(x+(x>w/2?-tick:tick),y);c.lineTo(x,y);c.lineTo(x,y+(y>h/2?-tick:tick));
  }
  for(const k of [-1,1]){
    c.moveTo(w/2+k*4*scale,h/2);c.lineTo(w/2+k*13*scale,h/2);
    c.moveTo(w/2,h/2+k*4*scale);c.lineTo(w/2,h/2+k*13*scale);
  }
  c.stroke();
  c.font=11*scale+"px "+mono;c.textAlign="left";c.textBaseline="middle";
  const text=eye.source+"   /   SIMULATION";
  const length=Math.min(w-4*inset,c.measureText(text).width+20*scale);
  c.fillStyle="#060a0fea";c.fillRect(inset*1.5,inset*1.5,length,22*scale);
  c.fillStyle="#ff9c69";c.fillText(text,inset*1.5+9*scale,inset*1.5+11*scale,length-18*scale);
  c.restore();
}
export function preview(c,w,h,scene,state,eye,markers=false,xray=false){
  const s={...state,group:"",active:null,eye,markers,xray};
  drawEye(c,w,h,scene,s,{});
  reticle(c,w,h,eye);
}

function plan(canvas,scene,eye){
  const {c,w,h}=context(canvas);
  c.fillStyle="#081016";c.fillRect(0,0,w,h);
  const k=Math.min(w/28,h/18),p=Math.sin(eye.yaw),q=Math.cos(eye.yaw);
  const x=w*.5-4.7*k*p,y=h*.5+4.7*k*q;
  const u=a=>x+k*(a-eye.x),v=b=>y-k*(b-eye.y);
  c.save();
  for(const detail of [true,false]){
    c.strokeStyle=detail?"#27404d":"#618497";c.lineWidth=detail?.7:1;
    c.beginPath();
    for(const path of scene.current.paths){
      if(!!path.detail!==detail||scene.floor.strokes[path.id].overhead)continue;
      const [[a,b],...points]=path.points;
      c.moveTo(u(a),v(b));
      for(const [r,s] of points)c.lineTo(u(r),v(s));
    }
    c.stroke();
  }
  const theta=eye.yaw-Math.PI/2,spread=rad(eye.fov/2);
  c.fillStyle="#ff844d30";c.strokeStyle="#ff9259";c.lineWidth=1.2;
  c.beginPath();c.moveTo(x,y);c.arc(x,y,k*11,theta-spread,theta+spread);c.closePath();
  c.fill();c.stroke();
  c.beginPath();c.moveTo(x,y);c.lineTo(x+p*k*12,y-q*k*12);c.stroke();
  c.beginPath();c.arc(x,y,3.7,0,Math.PI*2);c.fillStyle="#fff0d6";c.fill();
  c.restore();
}

// Aim is staged. Applying it replaces one placement in the editor history.
// Rendering a preview does not move the bracket or change the walking camera.
export function lens(host){
  const {$,chosen:d,scene,state}=host,{item}=d;
  const index=scene.floor.fixtures.indexOf(item);
  const control=(id,title,lo,hi)=>`<label><span>${title}<output for="fac-${id}" id="fac-${id}-value"></output></span>
    <input type="range" min="${lo}" max="${hi}" step=".1" id="fac-${id}"></label>`;
  host.modal(item.tag+"  /  Lens preview",`<div id="fac-optics">
    <div class="fac-feed">
      <div class="fac-viewfinder"><canvas id="fac-lens-view" tabindex="0" aria-label="Simulated lens. Drag or use arrow keys to aim. Use the wheel to change field of view."></canvas></div>
      <div class="row">
        <button id="fac-lens-tags" aria-pressed="false">Tags</button>
        <button id="fac-lens-xray" aria-pressed="false">X-ray</button>
        <span class="spring"></span>
        <button id="fac-lens-png">Save 4K PNG</button>
      </div>
      <p>Drag to aim. Scroll or pinch to change the lens. The wireframe simulates a view from the mount. Open linework can stay visible through other objects.</p>
    </div>
    <div class="fac-lens-panel">
      <h3 id="fac-lens-place"></h3>
      <canvas id="fac-lens-plan" aria-label="Plan and horizontal lens angle"></canvas>
      <p id="fac-lens-height"></p>
      ${control("heading","Direction from +X",0,360)}
      ${control("tilt","Tilt",-85,85)}
      ${control("field","Horizontal field of view",20,130)}
      <div class="row"><button id="fac-lens-reset">Reset</button>
        <button class="primary" id="fac-lens-apply">Apply aim</button></div>
    </div>
  </div>`);
  const dialog=$("dialog"),canvas=$("lens-view"),mini=$("lens-plan");
  const names=["heading","tilt","field"];
  const defaults=[angle(degrees(d.aim)),item.tilt,item.fov];
  const values=defaults.slice();
  let frame=0,markers=false,xray=false;
  const current=()=>mountedEye(d,...values);
  const paint=()=>{
    frame=0;
    if(!dialog.open||!canvas.isConnected)return;
    const eye=current(),{c,w,h}=context(canvas);
    if(!w||!h)return;
    preview(c,w,h,scene,state,eye,markers,xray);
    plan(mini,scene,eye);
    $("lens-height").textContent="Lens centre "+decimal(eye.height)+" m above floor · Z "+decimal(scene.floor.z+eye.height)+" m";
  };
  const draw=()=>{if(!frame)frame=requestAnimationFrame(paint);};
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);resize.observe(mini);
  dialog.addEventListener("close",()=>{resize.disconnect();cancelAnimationFrame(frame);},{once:true});
  $("lens-place").textContent=code(scene.doc.active)+"  /  "+(item.zone||scene.floor.name);
  function update(i,value){
    const el=$(names[i]);
    values[i]=clamp(value,+el.min,+el.max);el.value=values[i];
    $(names[i]+"-value").textContent=decimal(values[i])+"°";
    $("lens-apply").disabled=values.every((v,j)=>v===defaults[j]);
    draw();
  }
  for(const [i,id] of names.entries())$(id).oninput=()=>update(i,$(id).valueAsNumber);
  const reset=()=>defaults.forEach((v,i)=>update(i,v));
  const drag=(dx,dy)=>{
    const deg=values[2]/Math.max(1,canvas.clientWidth);
    update(0,angle(values[0]-dx*deg));update(1,values[1]-dy*deg);
  };
  gestures(canvas,{
    ready:true,drag:(dx,dy,p,e,pinch)=>{if(!pinch)drag(dx,dy);},
    key:e=>{
      const step=e.shiftKey?5:1;
      if(e.key==="ArrowLeft"||e.key==="ArrowRight")update(0,angle(values[0]+(e.key==="ArrowLeft"?step:-step)));
      else if(e.key==="ArrowUp"||e.key==="ArrowDown")update(1,values[1]+(e.key==="ArrowUp"?step:-step));
      else return false;
      return true;
    },pick:()=>{},fit:reset,zoom:f=>update(2,degrees(2*Math.atan(Math.tan(rad(values[2]/2))/f)))
  });
  $("lens-reset").onclick=reset;
  $("lens-tags").onclick=e=>{markers=!markers;e.currentTarget.setAttribute("aria-pressed",String(markers));draw();};
  $("lens-xray").onclick=e=>{xray=!xray;e.currentTarget.setAttribute("aria-pressed",String(xray));draw();};
  $("lens-apply").onclick=()=>{
    const updated=aim(d,...values);
    if(host.commit(()=>scene.changeFixture(index,updated),item.tag))dialog.close();
  };
  $("lens-png").onclick=async e=>{
    const btn=e.currentTarget;btn.disabled=true;
    try{
      const out=document.createElement("canvas");out.width=4096;out.height=2304;
      const ctx=out.getContext("2d");ctx.scale(4,4);
      preview(ctx,1024,576,scene,state,current(),markers,xray);
      const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
      if(!blob)throw Error("The browser could not create this image.");
      download(item.tag.replace(/[^a-z0-9_-]/gi,"_")+"-simulation.png",blob,"image/png");
    }catch(error){host.fail(error.message);}
    finally{btn.disabled=false;}
  };
  reset();
}
