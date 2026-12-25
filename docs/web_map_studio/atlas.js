// Shared layout for the atlas views. Only the active chart may schedule
// frames. Assets and user edits survive switching tabs within the studio.
import {clamp} from "./cartography.js";

export const mono='"JetBrains Mono",monospace', display='"IBM Plex Sans Condensed",sans-serif';
export const number=(v,places=0)=>v.toLocaleString("en-US",{maximumFractionDigits:places,minimumFractionDigits:places});
export const ratio=()=>Math.min(window.devicePixelRatio || 1, 2);

export function context(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=ratio();
  if(canvas.width!==Math.round(w*d) || canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const c=canvas.getContext("2d");
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h,d};
}

export function download(name,bytes,type="application/octet-stream"){
  const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function table(rows){
  return "<dl>"+rows.map(([key,id])=>`<div><dt>${key}</dt><dd data-id="${id}">—</dd></div>`).join("")+"</dl>";
}

export function checks(rows){
  return '<div class="chart-checks">'+rows.map(([label,id,on])=>`<label><input type="checkbox" data-id="${id}" ${on?"checked":""}>${label}</label>`).join("")+"</div>";
}

export function slider(label,id,min,max,step=1){
  return `<label class="chart-range">${label}<input type="range" data-id="${id}" min="${min}" max="${max}" step="${step}"><output data-id="${id}-value"></output></label>`;
}

export function group(name,items){
  return `<div role="group" aria-label="${name}" class="chart-group">${items.map(([id,label])=>`<button type="button" data-id="${id}" aria-pressed="false">${label}</button>`).join("")}</div>`;
}

export const zoomTools=`<div class="chart-zoom">
  <button data-id="in" aria-label="Zoom in" title="Zoom in (+)">+</button>
  <button data-id="out" aria-label="Zoom out" title="Zoom out (−)">−</button>
  <button data-id="fit" aria-label="Fit view" title="Fit view (Home)"><svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3H8 M12 3H17V8 M17 12V17H12 M8 17H3V12"/></svg></button>
</div>`;

// Local coordinates for mouse, touch and pen. A pinch never ends in a tap.
export function gestures(canvas,chart){
  const fingers=new Map();
  const local=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const pinch=()=>{
    const [a,b]=fingers.values();
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))];
  };
  let start,prev,moved=false;
  canvas.onpointerdown=e=>{
    if(e.button!==0||!chart.ready)return;
    canvas.setPointerCapture(e.pointerId);
    const p=local(e);fingers.set(e.pointerId,p);
    chart.interrupt?.();
    start=p;prev=fingers.size>1?pinch():p;moved=fingers.size>1;
    chart.start?.(...p,e);
  };
  canvas.onpointermove=e=>{
    const p=local(e);
    if(!fingers.has(e.pointerId)){if(chart.ready)chart.hover?.(...p,e);return;}
    fingers.set(e.pointerId,p);
    const next=fingers.size>1?pinch():p;
    if(!moved && Math.hypot(next[0]-start[0],next[1]-start[1])<4)return;
    moved=true;
    if(next[2])chart.zoom(next[2]/prev[2],...next);
    chart.drag(next[0]-prev[0],next[1]-prev[1],next,e,!!next[2]);prev=next;
  };
  function end(e){
    if(!fingers.delete(e.pointerId))return;
    if(fingers.size){prev=fingers.size>1?pinch():fingers.values().next().value;return;}
    if(e.type==="pointerup"&&!moved)chart.pick(...local(e),e);
    chart.end?.(moved,e);
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
  canvas.onpointerleave=()=>{if(!fingers.size)chart.leave?.();};
  canvas.addEventListener("wheel",e=>{
    if(!chart.ready)return;
    e.preventDefault();chart.interrupt?.();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    chart.zoom(Math.exp(clamp(-delta*0.002,-.7,.7)),...local(e));
  },{passive:false});
  canvas.onkeydown=e=>{
    if(!chart.ready||e.metaKey||e.altKey||e.ctrlKey)return;
    chart.interrupt?.();
    if(["+","=","-","_"].includes(e.key))chart.zoom(["+","="].includes(e.key)?1.28:1/1.28);
    else if(e.key==="Home")chart.fit();
    else if(!chart.key?.(e))return;
    e.preventDefault();
  };
}

export class Chart {
  constructor(wasm,{id,title,description,plate="",panel,plot="",help,credit,guide="cartography",canvasId=id+"-map"}){
    this.wasm=wasm;this.id=id;this.title=title;this.ready=false;this.active=false;
    this.root=document.createElement("main");
    this.root.id=id;this.root.hidden=true;this.root.setAttribute("aria-label",title);
    this.root.className="chart"+(plot?" with-plot":"");
    // Only static application templates go through innerHTML. All feature
    // names, layer labels and imported values use textContent.
    this.root.innerHTML=`<section class="chart-plate">
      <canvas data-id="base" aria-hidden="true"></canvas>
      <canvas data-id="map" id="${canvasId}" tabindex="0" aria-label="${description}"></canvas>
      ${plate}${zoomTools}
      <div role="status" class="chart-message" data-id="notice">Loading ${title.toLowerCase()}…</div>
      </section>
      <aside class="chart-panel" aria-label="${title} tools">${panel}</aside>
      ${plot?'<section class="chart-plot">'+plot+'</section>':""}`;
    this.footer=document.createElement("footer");this.footer.hidden=true;this.footer.className="chart-foot";
    this.footer.innerHTML=`<span>${help}</span><span>${credit} · <a href="../guides/?read=${guide}" target="_blank" rel="noopener">Guide ↗</a></span>`;
    document.getElementById("atlas").append(this.root,this.footer);
    this.el=Object.fromEntries([...this.root.querySelectorAll("[data-id]")].map(el=>[el.dataset.id,el]));
    this.canvas=this.el.map;
    gestures(this.canvas,this);
    for(const [id,action] of [["in",()=>this.zoom(1.35)],["out",()=>this.zoom(1/1.35)],["fit",()=>this.fit()]]){
      this.el[id].onclick=()=>{if(this.ready){this.interrupt?.();action();}};
    }
    this.resize=new ResizeObserver(()=>this.invalidate());
    this.resize.observe(this.canvas);
    this.root.querySelectorAll(".chart-plot canvas").forEach(c=>this.resize.observe(c));
    window.addEventListener("studio-motion",()=>{if(StudioUI.reduced)this.interrupt?.();});
  }
  text(key,value){
    if(this.el[key].textContent!==String(value))this.el[key].textContent=value;
  }
  message(value){
    this.el.notice.hidden=!value;
    this.text("notice",value || "");
  }
  select(key,active){
    this.el[key].setAttribute("aria-pressed",String(!!active));
  }
  range(key,v,suffix="",places=0){
    this.el[key].value=v;
    this.text(key+"-value",number(v,places)+suffix);
  }
  show(on){
    this.active=on;
    this.root.hidden=this.footer.hidden=!on;
    if(!on){this.interrupt?.();return;}
    if(!this.ready&&!this.loading)this.initialize();
    this.invalidate();
  }
  async initialize(){
    this.loading=true;this.root.inert=true;
    try{
      await this.load();this.ready=true;this.message("");this.invalidate();
    }catch(error){
      this.message("Could not open "+this.title+". "+error.message+" Select this view again to retry.");
      console.error(error);
    }finally{this.loading=false;this.root.inert=false;}
  }
  invalidate(){
    if(this.frame||!this.active||!this.ready)return;
    this.frame=requestAnimationFrame(now=>{
      this.frame=0;
      if(this.active&&this.canvas.clientWidth&&this.canvas.clientHeight)this.draw(now);
    });
  }
  exportDialog(){
    if(!this.ready)return;
    const dialog=document.getElementById("chart-export"), list=dialog.querySelector("div");
    dialog.querySelector("h2").textContent="Export "+this.title;
    list.replaceChildren();
    for(const [title,format,save,disabled=false] of this.files()){
      const button=document.createElement("button"), span=document.createElement("span");
      button.textContent=title;span.textContent=format;button.append(span);button.disabled=disabled;
      button.onclick=async()=>{
        dialog.close();
        try{await save();}catch(e){this.message(e.message);}
      };
      list.append(button);
    }
    dialog.showModal();
  }
  async image(name=this.id,credit=""){
    // Re-render now for a fresh WebGL drawing buffer and align all layers
    // at the export resolution, even on high-density displays.
    this.draw(performance.now());
    const out=document.createElement("canvas");
    out.width=this.canvas.width;out.height=this.canvas.height;
    const c=out.getContext("2d");
    c.fillStyle="#05080c";c.fillRect(0,0,out.width,out.height);
    for(const source of this.root.querySelectorAll(".chart-plate > canvas:not([hidden])"))c.drawImage(source,0,0,out.width,out.height);
    if(credit){
      c.font=11*ratio()+"px "+mono;c.fillStyle="#080c10de";
      c.fillRect(0,out.height-25*ratio(),out.width,25*ratio());
      c.fillStyle="#e6e8ec";c.fillText(credit,10*ratio(),out.height-9*ratio(),out.width-20*ratio());
    }
    const blob=await new Promise(resolve=>out.toBlob(resolve));
    if(!blob)throw Error("This canvas is too large for PNG export on this device.");
    download(name+".png",blob);
  }
}
