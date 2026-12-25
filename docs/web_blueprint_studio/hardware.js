// A detail uses the same metric linework as the site, including non-horizontal
// edges. Local sections isolate the adjacent construction around each mount.
import {clamp,code} from "./geometry.js";
import {nice,rad} from "./render.js";
import {mono,context,gestures} from "../web_map_studio/atlas.js";
import {symbol} from "./symbols.js";
import {disciplines} from "./fixtures.js";

const mm=x=>Math.round(x*1000)+" mm";
const pos=x=>Number(x.toFixed(4))+" m";
const degrees=r=>Math.round((r*180/Math.PI%360+360)%360)%360;

export function envelope(points){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(let j=0;j<points.length;j++){
    const k=j%3;
    lo[k]=Math.min(lo[k],points[j]);hi[k]=Math.max(hi[k],points[j]);
  }
  const span=hi.map((x,i)=>x-lo[i]),mid=hi.map((x,i)=>(x+lo[i])/2);
  return {span,mid,size:Math.max(.001,...span)};
}

export function surroundings(scene,d,center,radius){
  const planes=[];
  for(let i=0;i<3;i++){
    const v=[0,0,0];v[i]=1;
    planes.push([...v,center[i]+radius],[...v.map(x=>-x),radius-center[i]]);
  }
  const {xyz,mask}=scene.kernel.clip(scene.current.xyz,planes);
  const out=[];
  for(let i=0;i<mask.length;i++){
    if(mask[i]&&(i<d.first||i>=d.first+d.count))out.push(...xyz.subarray(i*6,i*6+6));
  }
  return Float64Array.from(out);
}

function diagram(scene,d,doorFix=false){
  const {span,mid,size}=envelope(d.xyz);
  const door=!!d.item.width;
  if(door&&doorFix){
    mid[0]=d.anchor[0];mid[1]=d.anchor[1];
  }
  return {az:d.heading+rad(door?32:52),el:rad(door?18:22),zoom:1,
    dx:0,dy:0,mid,span,size:door&&doorFix?Math.max(d.item.width*(d.item.kind==="slide"?1.62:1),d.item.rise+.42):size};
}

function render(scene,d,view,c,w,h,compact=false){
  const {az,el,mid,size,dx,dy}=view;
  const screen=array=>scene.kernel.project3d(array,az,el);
  const anchor=screen(Float64Array.from(mid));
  const k=view.zoom*Math.min(w*(compact?.76:.73),h*(compact?.74:d.item.kind==="camera"?.78:.63))/size;
  const a=w/2+dx-k*anchor[0],b=h/2+dy-k*anchor[1];
  c.save();c.fillStyle="#0a1116";c.fillRect(0,0,w,h);
  function rule(x,y,u,v,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  if(!compact){
    const step=nice(49/k)*k;
    for(let x=(w/2+dx)%step;x<w;x+=step)rule(x,0,x,h,"#1b2b35",.65);
    for(let y=(h/2+dy)%step;y<h;y+=step)rule(0,y,w,y,"#1b2b35",.65);
  }
  function wires(xyz,color,width){
    const p=screen(xyz);
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(let j=0;j<p.length;j+=6){
      c.moveTo(a+k*p[j],b+k*p[j+1]);c.lineTo(a+k*p[j+3],b+k*p[j+4]);
    }
    c.stroke();
  }
  if(view.context)wires(view.context,"#7ca3b085",.94);
  if(!compact)wires(d.xyz,"#080b0fd6",3.2);
  wires(d.xyz,d.type.color,compact?.8:1.17);
  if(!compact){
    const p=screen(Float64Array.from(d.anchor)),x=a+k*p[0],y=b+k*p[1];
    rule(x-6,y,x+6,y,"#fff",1.4);rule(x,y-6,x,y+6,"#fff",1.4);
    const axes=screen(Float64Array.of(1,0,0,0,1,0,0,0,1));
    c.font="10px "+mono;c.textAlign="center";c.textBaseline="middle";
    for(const [i,color] of ["#ff925d","#9edbc0","#8ccbf4"].entries()){
      const u=w-50,v=h-47,dx=axes[i*3],dy=axes[i*3+1];
      rule(u,v,u+dx*25,v+dy*25,color,1.3);
      c.fillStyle=color;c.fillText("XYZ"[i],u+dx*34,v+dy*34);
    }
    const step=nice(76/k),right=18+step*k;
    c.fillStyle="#0a1116da";c.fillRect(11,h-44,right+2,35);
    for(const [x,u] of [[18,right],[18,18],[right,right]])rule(x,h-16,u,h-16-(x===u?5:0),"#e0eef1");
    c.textAlign="left";c.fillStyle="#e2f0f4";c.fillText(step>=1?pos(step):mm(step),17,h-31);
    c.fillText(degrees(az)+"° AZ   /   "+Math.round(el*180/Math.PI)+"° EL",16,19);
  }
  c.restore();
}

export function thumbnail(scene,d){
  const canvas=document.createElement("canvas");canvas.width=220;canvas.height=152;
  canvas.setAttribute("aria-hidden","true");
  const c=canvas.getContext("2d");c.scale(2,2);
  render(scene,d,diagram(scene,d),c,110,76,true);
  return canvas;
}

export function detail(host,edit){
  host.stop();
  const {$,scene,chosen:d}=host;
  if(!d)return;
  const {item,type}=d,door=!!item.width;
  const index=scene.floor.fixtures.indexOf(item);
  host.modal(item.tag+"  /  "+type.name,`<div id="fac-hardware">
    <div class="fac-turntable">
      <canvas id="fac-object" tabindex="0" aria-label="Placement detail. Drag or use arrow keys to orbit. Scroll to zoom."></canvas>
      <div class="row"><button id="fac-context" aria-pressed="false" title="Show nearby structure and devices">Surroundings</button>
      <button id="fac-face">Front</button><button id="fac-above">Top</button><button id="fac-home">Fit</button></div>
    </div>
    <div class="fac-dossier">
      <h3 id="fac-discipline"></h3><p id="fac-location"></p>
      <dl class="fac-meta" id="fac-metrics"></dl>
      <div id="fac-travel">
        <label for="fac-travel-input">Opening <output id="fac-travel-value"></output></label>
        <input id="fac-travel-input" type="range" min="0" max="100" step="any">
        <p>Preview the travel here. Apply saves the opening to the model.</p>
        <button id="fac-travel-save" class="primary">Apply opening</button>
      </div>
      <p>Drag to orbit. Shift-drag to pan. Scroll to zoom. The cross marks the insertion point.</p>
      <button id="fac-edit-detail">Edit placement</button>
    </div></div>`);
  const canvas=$("object"),dialog=$("dialog");
  $("discipline").textContent=disciplines[type.group].name;
  $("discipline").style.color=type.color;
  $("location").textContent=[code(scene.doc.active),scene.floor.name,item.zone].filter(Boolean).join("   /   ");
  const [x,y,z]=d.anchor;
  const dimensions=envelope(symbol(item).edges).span;
  const meta=[["Grid X",pos(x)],["Grid Y",pos(y)],["Mount",pos(item.mount)],["Elevation",pos(z)],
    ["Angle from +X",degrees(d.heading)+"°"],["Edges",d.count]];
  if(door)meta.push(["Opening width",pos(item.width)],["Head height",pos(item.rise)]);
  else meta.push(["Local X × Y",dimensions.slice(0,2).map(v=>Math.round(1000*v)).join(" × ")+" mm"],["Body height",mm(dimensions[2])]);
  for(const [key,value] of meta){
    const box=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
    dt.textContent=key;dd.textContent=value;box.append(dt,dd);$("metrics").append(box);
  }
  const view=diagram(scene,d,true);
  let shown=d,contextLines,frame=0;
  const draw=()=>{
    frame=0;
    if(!dialog.open||!canvas.isConnected)return;
    const {c,w,h}=context(canvas);
    if(w&&h)render(scene,shown,view,c,w,h);
  };
  const redraw=()=>{if(!frame)frame=requestAnimationFrame(draw);};
  const resize=new ResizeObserver(redraw);resize.observe(canvas);
  dialog.addEventListener("close",()=>{resize.disconnect();cancelAnimationFrame(frame);},{once:true});
  const fit=()=>{Object.assign(view,diagram(scene,d,true));redraw();};
  const drag=(x,y)=>{
    view.az+=x*.009;view.el=clamp(view.el+y*.008,rad(-89),Math.PI/2);redraw();
  };
  gestures(canvas,{
    ready:true,drag:(x,y,p,e,pinch)=>{
      if(pinch||e.shiftKey){view.dx+=x;view.dy+=y;redraw();}else drag(x,y);
    },
    zoom:f=>{view.zoom=clamp(view.zoom*f,.18,9);redraw();},
    key:e=>{
      const delta={ArrowDown:[0,-15],ArrowUp:[0,15],ArrowLeft:[-15,0],ArrowRight:[15,0]}[e.key];
      if(delta)drag(...delta);
      return !!delta;
    },pick:()=>{},fit
  });
  $("home").onclick=fit;
  $("face").onclick=()=>{fit();view.az=d.heading+(door?0:Math.PI/2);view.el=0;};
  $("above").onclick=()=>{fit();view.az=0;view.el=Math.PI/2;};
  $("context").onclick=()=>{
    contextLines??=surroundings(scene,d,view.mid,Math.max(view.size*2,1.4));
    view.context=view.context?null:contextLines;
    $("context").setAttribute("aria-pressed",String(!!view.context));redraw();
  };
  $("travel").hidden=!door;
  if(door){
    const travel=$("travel-input"),apply=$("travel-save");
    travel.value=item.opening;
    const update=()=>{
      const opening=+Number(travel.value).toFixed(1);
      $("travel-value").textContent=opening+"%";
      shown=scene.kernel.mount(scene.floor,{...item,opening});
      $("metrics").children[5].lastChild.textContent=shown.xyz.length/6;
      apply.disabled=opening===item.opening;redraw();
    };
    travel.oninput=update;
    travel.onkeydown=e=>{
      if(["ArrowLeft","ArrowRight"].includes(e.key)){
        e.preventDefault();travel.value=Number(travel.value)+(e.key==="ArrowLeft"?-1:1);update();
      }
    };
    apply.onclick=()=>{
      if(host.commit(()=>scene.changeFixture(index,shown.item),item.tag))dialog.close();
    };
    $("travel-value").textContent=item.opening+"%";apply.disabled=true;
  }
  $("edit-detail").onclick=()=>{dialog.close();edit();};
  draw();
}
