import {sceneAddress,powell,exampleWindow,attribution} from "./cogs.js";
import {indexProjects,revisions} from "./revisions.js";
import {shading} from "../web_strata_studio/field.js";
import {overview} from "../web_strata_studio/terrain.js";
import {clamp} from "../web_strata_studio/geometry.js";
import {buildSeries,compatible,gridLimit,indexSources,reference} from "./registration.js";

const $=id=>document.getElementById(id);
const input=id=>$(id).valueAsNumber;
function locator(raster){
  if(raster.values)return shading(raster);
  const c=document.createElement("canvas");
  c.width=raster.width;c.height=raster.height;
  c.getContext("2d").putImageData(new ImageData(raster.rgba,c.width,c.height),0,0);
  return c;
}

// The dialog owns pending requests and file handles. Only commit a
// fully registered set. Closing a failed replacement restores the last
// good settings. Switching to a built-in example releases local data.
export function imports({clock,commit,clear}){
  const dialog=$("imports"),file=$("surveys"),canvas=$("crop"),ctx=canvas.getContext("2d");
  const side=$("side"),column=$("column"),row=$("row"),apply=$("compose");
  const units=[[0,"Select…"],[9001,"m"],[9002,"ft"],[9003,"US ft"]];
  let active,sheets=[],ref=0,chart,operation;
  function status(message="",error=false){
    $("import-note").textContent=message;
    $("import-note").classList.toggle("error",error);
  }
  function busy(on){
    apply.disabled=on;
    $("powell").disabled=$("browse").disabled=$("connect").disabled=on;
    $("workspace").inert=on;
    dialog.setAttribute("aria-busy",String(on));
  }
  function cancel(){
    operation?.abort();operation=null;busy(false);
  }
  async function run(f){
    cancel();
    operation=new AbortController();
    const {signal}=operation;
    busy(true);status();
    try{await f(signal);}
    catch(e){if(!signal.aborted)status(e.message||"Unable to read surveys.",true);}
    finally{if(!signal.aborted){operation=null;busy(false);}}
  }
  function options(){
    return {ref,x:input("column"),y:input("row"),n:input("side"),
      confirm:$("datum").checked,epoch:$("epoch").value?input("epoch"):null,
      title:$("local-name").value,credit:$("credit").value};
  }
  function geometry(){
    const {width,height}=sheets[ref].meta;
    const px=(canvas.width-32)/Math.max(width,height);
    return {px,left:(canvas.width-px*width)/2,top:(canvas.height-px*height)/2,width,height};
  }
  function draw(){
    if(!sheets.length)return;
    const {x,y,n}=options(),{px,left,top,width,height}=geometry();
    const w=width*px,h=height*px;
    column.max=width-n;row.max=height-n;
    ctx.fillStyle="#06090c";ctx.fillRect(0,0,canvas.width,canvas.height);
    if(chart)ctx.drawImage(chart,left,top,w,h);
    ctx.strokeStyle="#8cb1c84f";ctx.lineWidth=1.4;
    for(let j=0;j<8;j++)for(let i=0;i<8;i++)ctx.strokeRect(left+w*i/8,top+h*j/8,w/8,h/8);
    let grid;
    try{grid=reference(sheets,options());}catch(e){$("extent").textContent=e.message;return;}
    $("extent").textContent=Number(grid.span.toPrecision(7))+" m between sample centres";
    const a=left+x*px,b=top+y*px,d=n*px;
    ctx.fillStyle="#080c10ae";ctx.beginPath();ctx.rect(0,0,640,640);ctx.rect(a,b,d,d);ctx.fill("evenodd");
    ctx.strokeStyle="#ff9355";ctx.lineWidth=3;ctx.strokeRect(a,b,d,d);
    ctx.strokeStyle="#fbf4e5";ctx.lineWidth=5;
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
      const u=a+d*i,t=b+d*j,r=Math.min(20,d*.25);
      ctx.beginPath();ctx.moveTo(u+(i?-r:r),t);ctx.lineTo(u,t);ctx.lineTo(u,t+(j?-r:r));ctx.stroke();
    }
  }
  function centre(x,y){
    const {width,height}=sheets[ref].meta,n=input("side");
    if(n<2||n>+side.max||!Number.isInteger(n))return;
    column.value=clamp(Math.round(x-n/2),0,width-n);row.value=clamp(Math.round(y-n/2),0,height-n);
    draw();
  }
  async function frame(i,signal,previous){
    ref=i;chart=null;
    const sheet=sheets[ref],{width,height,epsg,dem}=sheet.meta;
    const n=gridLimit(sheet.meta,sheets.length);
    side.max=n;
    side.value=previous?.n??n;
    column.value=previous?.x??Math.floor((width-n)/2);
    row.value=previous?.y??Math.floor((height-n)/2);
    $("grid-info").textContent=(dem?"ELEVATION":"RGB")+"　/　EPSG "+epsg+"　/　"+width+" × "+height+"　/　"+
      Number(sheet.meta.transform[1].toPrecision(6))+" m";
    draw();
    status("Reading the reference preview…");
    const raster=await overview(sheet,signal).catch(()=>null);
    signal.throwIfAborted();
    chart=raster?locator(raster):null;
    draw();status(chart?"":"No small overview. Use the grid outline or enter a column and row.");
  }
  function setup(show){
    $("picker").hidden=show;
    $("setup").hidden=$("replace").hidden=apply.hidden=!show;
    $("forget").hidden=!active;
    $("file-actions").hidden=!show&&!active;
    dialog.classList.toggle("wide",show);
    dialog.classList.remove("projects");
    $("load-form").reset();
    $("addresses").value=file.value="";
    $("sheets").replaceChildren();
    $("urls").open=false;
    sheets=[];chart=null;status();
  }
  async function prepare(next,signal,previous){
    const projects=!!next[0].file;
    const {dem,missing}=projects?{dem:false,missing:true}:compatible(next);
    const valid=f=>gridLimit(f.meta,next.length)>=2;
    const index=projects?0:previous?.ref??next.findIndex(valid);
    if(index===-1)throw Error("Include one north-up raster with square pixels as a reference.");
    setup(true);sheets=next;
    dialog.classList.toggle("projects",projects);
    $("grid-controls").hidden=$("common-epoch").hidden=projects;
    for(const field of [side,column,row,$("epoch")])field.disabled=projects;
    $("date-prompt").textContent=projects?
      "Check each revision date. The comparison uses all traced layers and matches placements by tag.":
      "Check the acquisition dates. The selected survey sets the grid. Drag the square to choose a window.";
    $("date-tip").textContent=projects?"Underlays and routes are omitted.":"All files must already share a coordinate epoch where relevant.";
    $("check-frame").textContent=projects?"I verified the same origin, axes and floor names across projects.":
      "I verified a common height datum for untagged files.";
    $("local-name").placeholder=projects?"Revisions":"Field study";
    if(projects)$("grid-info").textContent="BLUEPRINT STUDIO　 /　 "+next.length+" REVISIONS";
    $("height-label").hidden=!dem;
    $("confirmation").hidden=!missing;
    $("datum").checked=previous?.confirm??false;
    $("local-name").value=previous?.title??"";
    $("credit").value=previous?.credit??attribution(next);
    $("epoch").value=previous?.epoch??"";
    const list=$("sheets");
    for(const [i,f] of sheets.entries()){
      const line=document.createElement("div"),name=document.createElement("span");
      const radio=document.createElement("input"),date=document.createElement("input");
      line.className="sheet";
      const filename=f.scene?.id??f.source.name;
      name.textContent=filename;name.title=filename;
      radio.type="radio";radio.name="grid";radio.checked=i===index;radio.disabled=projects||!valid(f);
      radio.setAttribute("aria-label","Reference grid for "+filename);
      radio.onchange=()=>run(signal=>frame(i,signal));
      date.type="text";date.maxLength=10;date.placeholder="YYYY-MM-DD";date.value=f.date;
      date.required=true;date.spellcheck=false;date.setAttribute("aria-label","Acquisition date for "+filename);
      date.oninput=()=>{f.date=date.value.trim();};
      line.append(radio,name,date);
      if(dem){
        const select=document.createElement("select");
        select.setAttribute("aria-label","Height units for "+f.source.name);
        for(const [value,text] of units)select.add(new Option(text,value));
        select.value=f.unit;select.disabled=!!f.meta.verticalUnit;
        select.onchange=()=>{f.unit=+select.value;};
        line.append(select);
      }
      list.append(line);
    }
    if(!projects)await frame(index,signal,previous);
  }
  function pick(files){
    run(async signal=>{
      const plans=files.filter(f=>f instanceof Blob&&/\.json$/i.test(f.name));
      if(plans.length&&plans.length!==files.length)throw Error("Select project revisions separately from raster surveys.");
      const next=plans.length?indexProjects(files):
        await indexSources(files,signal,(i,n)=>status("Reading header "+(i+1)+" of "+n+"…"));
      signal.throwIfAborted();
      // Use the earliest known acquisition when it has a suitable grid.
      next.sort((a,b)=>(a.date||"~").localeCompare(b.date||"~"));
      await prepare(next,signal,exampleWindow(next));
    });
  }
  $("browse").onclick=()=>file.click();
  file.onchange=()=>{if(file.files.length)pick(Array.from(file.files));file.value="";};
  const drop=$("drop");
  drop.ondragover=e=>{e.preventDefault();drop.classList.add("over");};
  drop.ondragleave=()=>drop.classList.remove("over");
  drop.ondrop=e=>{
    e.preventDefault();drop.classList.remove("over");
    if(!operation)pick(Array.from(e.dataTransfer.files));
  };
  $("powell").onclick=()=>{
    $("addresses").value=powell.map(sceneAddress).join("\n");
    status("Three Sentinel-2 images from 2023. Read headers to contact the public Sentinel COG archive on Amazon S3.");
  };
  $("connect").onclick=()=>pick($("addresses").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean));
  $("replace").onclick=()=>{cancel();setup(false);};
  $("forget").onclick=()=>{cancel();active=null;setup(false);dialog.close();clear();};
  $("local-close").onclick=()=>dialog.close();
  dialog.onclose=()=>{cancel();setup(false);};
  $("load-form").onsubmit=e=>{
    e.preventDefault();
    if(operation||apply.hidden)return;
    const params=options();
    run(async signal=>{
      const build=sheets[0].file?revisions:buildSeries;
      const data=await build(sheets,params,clock,signal,(i,n)=>status("Registering "+(i+1)+" of "+n+"…"));
      signal.throwIfAborted();
      commit(data);
      active={sheets,params};
      dialog.close();
    });
  };
  function drag(e){
    const {px,left,top}=geometry(),r=canvas.getBoundingClientRect();
    centre(((e.clientX-r.left)*640/r.width-left)/px,((e.clientY-r.top)*640/r.height-top)/px);
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag(e);};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))drag(e);};
  side.oninput=()=>{
    if(!sheets.length)return;
    const {width,height}=sheets[ref].meta,n=input("side");
    if(n>=2&&n<=+side.max){
      column.value=clamp(input("column")||0,0,width-n);row.value=clamp(input("row")||0,0,height-n);
    }
    draw();
  };
  column.oninput=row.oninput=draw;
  return {
    show(){
      setup(false);dialog.showModal();
      if(active)run(signal=>prepare(active.sheets.map(f=>({...f})),signal,active.params));
    },
    forget(){active=null;cancel();setup(false);}
  };
}
