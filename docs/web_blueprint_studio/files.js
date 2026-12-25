import {readSVG} from "./svg.js";
import {readDXF} from "./dxf.js";
import {check} from "./vector.js";
import {project} from "./geometry.js";
import {dimension} from "./render.js";
import {unpack,maxDocument} from "./project.js";
import {rasterLevel,restoreImages} from "./raster.js";

export async function openFile(dialog,file,destination){
  const {scene,$,set,show,drawTool,switchView}=dialog.ui;
  const task=dialog.generation;
  const alive=()=>dialog.generation===task&&dialog.dialog.open;
  const ext=file.name.split(".").at(-1).toLowerCase();
  const size=file.size,MiB=1024*1024;
  check(size>0,"Choose a nonempty drawing.");
  dialog.show("Reading drawing",'<p id="loading"></p>');
  set("loading",file.name);
  function install(floor,scale=false){
    if(!alive())return;
    const success=dialog.ui.change(()=>{
      if(destination==="project"){
        scene.commit({...project(floor.name),levels:[floor]});
      }else scene.insert(floor,destination);
    },true,true);
    if(success){
      if(dialog.ui.view==="wire")switchView("split");
      dialog.dialog.close();
      if(scale)drawTool("scale");
    }
  }
  if(ext==="json"){
    check(size<=maxDocument,"Choose a project of at most 128 MiB.");
    const doc=unpack(await file.text());
    if(!alive())return;
    await restoreImages(doc,scene.images);
    if(alive())dialog.confirm(()=>scene.commit(doc));
    return;
  }
  if(ext==="svg"||ext==="dxf"){
    check(size<=16*MiB,"Choose a vector drawing up to 16 MiB.");
    const text=await file.text();
    if(!alive())return;
    const result=(ext==="svg"?readSVG:readDXF)(text,file.name);
    const {floor,info,skipped,span,note}=result;
    dialog.show("Import linework",`<p id="filename"></p><p id="fileStats"></p>
      <label>Metres per source unit<input type="number" id="factor" step="any" min="0.0000000001" max="100000000" placeholder="Set with Scale after import"></label>
      <p id="fileSize"></p>
      <label>Line profile<select id="convert">
        <option value="source">Keep profiles · Default to frame</option>
        <option value="frame">Frame · Extrude</option><option value="deck">Deck · Flat</option>
        <option value="guide">Guide · Trace manually</option>
      </select></label>
      <p id="fileNotes" class="warning" hidden></p>
      <button id="import" class="primary">Import plan</button>`);
    set("filename",file.name);
    set("fileStats",info+" · "+floor.strokes.length.toLocaleString("en-US")+" paths · "+floor.layers.length+" layers");
    const update=()=>{
      const k=$("factor").valueAsNumber;
      set("fileSize",k>0?"Longest side · "+dimension(k*span,"m",4)+". Check against a known length.":
        "Scale is approximate. Pick two marks after import to calibrate.");
    };
    if(floor.calibrated)$("factor").value=floor.reg.scale;
    $("factor").oninput=update;update();
    if(skipped||note){
      set("fileNotes",[skipped?"Skipped "+skipped+".":"",note].filter(Boolean).join(" "));
      show("fileNotes",true);
    }
    $("import").onclick=()=>{
      const k=$("factor").valueAsNumber;
      if(!$("factor").reportValidity())return;
      if($("convert").value!=="source")for(const layer of floor.layers)layer.role=$("convert").value;
      floor.calibrated=k>0;
      if(floor.calibrated)floor.reg.scale=k;
      install(floor,!floor.calibrated);
    };
    return;
  }
  if(ext==="pdf"){
    check(size<=64*MiB,"Choose a PDF up to 64 MiB.");
    const {choosePage}=await import("./pdf.js");
    if(alive())await choosePage(file,dialog,alive,floor=>install(floor,true));
    return;
  }
  const floor=await rasterLevel(file,file.name,scene.images);
  install(floor,true);
}
