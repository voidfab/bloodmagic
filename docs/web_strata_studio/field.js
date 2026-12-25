import {indexTerrain,overview,windowPlate} from "./terrain.js";
import {clamp} from "./geometry.js";

// Small shaded locator. Never use a TIFF overview or its colours for the
// geometry, the physical scale, the section or the exported vector paths.
export function shading({width:w,height:h,values:z}){
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(w,h);
  let low=Infinity,high=-Infinity;
  for(const height of z)if(Number.isFinite(height)){
    low=Math.min(low,height);high=Math.max(high,height);
  }
  const range=high-low||1;
  for(let i=0;i<z.length;i++){
    if(!Number.isFinite(z[i]))continue;
    const left=i%w?z[i-1]:z[i],up=i>=w?z[i-w]:z[i];
    const slope=clamp((z[i]*2-left-up)*w/(range*5)||0,-1,1);
    const value=clamp(.18+(z[i]-low)/range*.64+slope*.24);
    image.data[i*4]=8+158*value**2;
    image.data[i*4+1]=15+183*value;
    image.data[i*4+2]=23+208*value;
    image.data[i*4+3]=255;
  }
  ctx.putImageData(image,0,0);
  return canvas;
}

const $=id=>document.getElementById(id);

export function localTerrain({pause,commit,clear}){
  const dialog=$("field"),file=$("elevation"),canvas=$("crop"),ctx=canvas.getContext("2d");
  const unit=$("unit"),title=$("field-name"),side=$("side"),column=$("column"),row=$("row");
  const frame=$("framing"),apply=$("compose"),forget=$("forget");
  let sheet,chart,operation,sample=false;

  function note(text="",error=false){
    $("file-note").textContent=text;
    $("file-note").classList.toggle("error",error);
  }
  function cancel(){operation?.abort();operation=undefined;}
  function begin(){
    cancel();
    operation=new AbortController();
    return operation.signal;
  }
  function geometry(){
    const {width,height}=sheet.meta;
    const px=(canvas.width-32)/Math.max(width,height);
    return {px,left:(canvas.width-px*width)/2,top:(canvas.height-px*height)/2};
  }
  function options(){
    return {x:column.valueAsNumber,y:row.valueAsNumber,n:side.valueAsNumber,
      unit:Number(unit.value),title:title.value};
  }
  function centre(u,v){
    const {width,height}=sheet.meta;
    const n=side.valueAsNumber;
    if(!Number.isInteger(n)||n<2||n>sheet.n)return;
    column.value=clamp(Math.round(u-n/2),0,width-n);
    row.value=clamp(Math.round(v-n/2),0,height-n);
  }
  function redraw(){
    if(!sheet)return;
    const {width,height}=sheet.meta;
    const {x,y,n}=options();
    const valid=[x,y,n].every(Number.isInteger)&&n>=2&&n<=sheet.n&&x>=0&&y>=0&&x+n<=width&&y+n<=height;
    column.max=width-(n||2);row.max=height-(n||2);
    apply.disabled=!valid||!unit.value||!!operation;
    $("extent").textContent=valid?Number(((n-1)*sheet.dx).toPrecision(7))+" m between edge samples":
      "Use a whole window up to "+sheet.n+" px";
    const {px,left,top}=geometry();
    const w=px*width,h=px*height;
    ctx.fillStyle="#05070a";ctx.fillRect(0,0,720,720);
    if(chart)ctx.drawImage(chart,left,top,w,h);
    ctx.strokeStyle="#aac4d534";ctx.lineWidth=1.6;
    for(let i=0;i<10;i++)for(let j=0;j<10;j++)
      ctx.strokeRect(left+w*i/10,top+h*j/10,w/10,h/10);
    if(!valid)return;
    const a=left+x*px,b=top+y*px,d=n*px;
    ctx.fillStyle="#040509ad";ctx.beginPath();
    ctx.rect(0,0,720,720);ctx.rect(a,b,d,d);ctx.fill("evenodd");
    ctx.strokeStyle="#ff803d";ctx.lineWidth=4;ctx.strokeRect(a,b,d,d);
    ctx.fillStyle="#ff803d";
    for(const [x,y] of [[a,b],[a+d,b],[a,b+d],[a+d,b+d]])ctx.fillRect(x-6,y-6,12,12);
    ctx.fillRect(a+d/2-14,b+d/2-2,28,4);ctx.fillRect(a+d/2-2,b+d/2-14,4,28);
  }
  function place(e){
    const r=canvas.getBoundingClientRect(),{px,left,top}=geometry();
    centre(((e.clientX-r.left)*720/r.width-left)/px,((e.clientY-r.top)*720/r.height-top)/px);
    redraw();
  }
  function empty(){
    cancel();sheet=chart=null;
    file.value="";title.value="Field study";
    column.value=row.value=side.value=unit.value="";
    $("source-grid").textContent=$("extent").textContent="";
    frame.hidden=forget.hidden=true;
    ctx.clearRect(0,0,720,720);note();
  }
  async function read(input){
    // Keep the last usable crop until a replacement has passed registration.
    file.value="";
    const signal=begin(),isSample=!input;
    apply.disabled=true;
    note("Reading the elevation index…");
    try{
      if(isSample){
        const r=await fetch(new URL("../web_map_studio/data/rim-elevation.tif",import.meta.url),{signal});
        if(!r.ok)throw Error("Could not read the crater sample.");
        input=await r.blob();
      }
      const next=await indexTerrain(input,signal);
      const raster=await overview(next,signal).catch(()=>null);
      signal.throwIfAborted();
      chart=raster?shading(raster):null;
      sheet=next;sample=isSample;
      const {width,height,epsg}=sheet.meta;
      title.value=sample?"Crater study":"Field study";
      unit.value=String(sheet.unit||(sample?9001:""));unit.disabled=!!sheet.unit||sample;
      side.max=sheet.n;side.value=sample?769:sheet.n;
      centre(width/2,height/2);
      $("source-grid").textContent=width+" × "+height+"   /   EPSG "+epsg+"   /   "+Number(sheet.dx.toPrecision(6))+" m";
      frame.hidden=forget.hidden=false;
      note((chart?"Drag to frame a square.":"Extent only. No small overview.")+
        " Columns and rows start at zero in the northwest corner.");
    }catch(e){
      if(!signal.aborted)note(e.message+(sheet?" Previous selection retained.":""),true);
    }finally{if(!signal.aborted){operation=undefined;redraw();}}
  }
  async function draw(){
    if(apply.disabled||!sheet)return;
    const signal=begin();
    apply.disabled=true;note("Building the surface at native resolution…");
    try{
      const plate=await windowPlate(sheet,options(),signal);
      signal.throwIfAborted();
      if(sample)plate.credit="USGS 3DEP   /   ST. HELENS   /   NAVD88";
      commit(plate);
      dialog.close();
    }catch(e){if(!signal.aborted)note(e.message,true);}
    finally{if(!signal.aborted){operation=undefined;redraw();}}
  }
  function open(input){
    pause();
    if(!dialog.open)dialog.showModal();
    if(input)read(input);
  }
  $("local").onclick=()=>open();
  $("choose").onclick=()=>file.click();
  $("field-sample").onclick=()=>read(null);
  forget.onclick=()=>{empty();clear();};
  dialog.onclose=()=>{cancel();note();redraw();};
  file.onchange=()=>{if(file.files.length)read(file.files[0]);};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);place(e);};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))place(e);};
  column.oninput=row.oninput=unit.onchange=redraw;
  side.oninput=()=>{
    centre(column.valueAsNumber+side.valueAsNumber/2,row.valueAsNumber+side.valueAsNumber/2);
    redraw();
  };
  apply.onclick=draw;
  dialog.onkeydown=e=>{if(e.key==="Enter"&&e.target.matches("input")){e.preventDefault();draw();}};
  document.addEventListener("dragover",e=>{
    if(!e.dataTransfer.types.includes("Files"))return;
    e.preventDefault();
    $("stage").classList.add("dropping");
  });
  document.addEventListener("dragleave",e=>{if(!e.relatedTarget)$("stage").classList.remove("dropping");});
  document.addEventListener("drop",e=>{
    $("stage").classList.remove("dropping");
    if(!e.dataTransfer.files.length)return;
    e.preventDefault();
    if(!document.querySelector("dialog[open]")||dialog.open)open(e.dataTransfer.files[0]);
  });
}
