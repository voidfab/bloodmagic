// Load the worker only for a local PDF. Rasterize just the selected page,
// preserving that reference in the project even when the source is absent.
import * as pdfjs from "./vendor/pdfjs/pdf.min.mjs";
import {rasterLevel} from "./raster.js";
import {limit} from "./geometry.js";
import {check} from "./vector.js";

const url=p=>new URL("./vendor/pdfjs/"+p,import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc=url("pdf.worker.min.mjs");

export async function choosePage(file,dialog,alive,install){
  const {$,set,warn,scene}=dialog.ui;
  const data=new Uint8Array(await file.arrayBuffer());
  if(!alive())return;
  const job=pdfjs.getDocument({data,enableXfa:false,stopAtErrors:true,
    cMapUrl:url("cmaps/"),cMapPacked:true,standardFontDataUrl:url("standard_fonts/"),
    iccUrl:url("iccs/"),wasmUrl:url("wasm/"),maxImageSize:limit.pixels,useWorkerFetch:true});
  let task=null,generation=0;
  dialog.afterClose=()=>{
    generation++;task?.cancel();
    job.destroy().catch(()=>{});
  };
  let pdf;
  try{pdf=await job.promise;}catch(e){
    if(e.name==="PasswordException")throw Error("Open an unlocked copy of this PDF.");
    throw Error("Could not read this PDF. Try a flattened copy.");
  }
  if(!alive())return;
  dialog.show("Choose a PDF sheet",`<p id="pdfName"></p>
    <div class="pair">
      <label id="pageLabel">Page<input id="page" type="number" min="1" value="1" step="1" required></label>
      <label>Long edge<select id="resolution"><option>2048</option><option selected>4096</option><option>6144</option><option>8192</option></select></label>
    </div>
    <div class="pagePreview"><canvas id="thumbnail" aria-label="PDF page preview"></canvas></div>
    <p id="pdfSize"></p>
    <p>Trace over this sheet and calibrate it against a known length. Only the rendered page is stored in the project.</p>
    <button id="importPage" class="primary" disabled>Use page</button>`);
  set("pdfName",file.name+" · "+pdf.numPages+" page"+(pdf.numPages===1?"":"s"));
  $("page").max=String(pdf.numPages);
  async function render(full){
    const id=++generation;
    task?.cancel();task=null;
    if(!$("page").reportValidity()){$("importPage").disabled=true;return;}
    const index=$("page").valueAsNumber;
    $("importPage").disabled=true;
    $("page").disabled=$("resolution").disabled=full;
    try{
      const page=await pdf.getPage(index);
      if(id!==generation||!alive())return;
      const {width,height}=page.getViewport({scale:1});
      const factor=Math.min(+$("resolution").value/Math.max(width,height),
        Math.sqrt((limit.pixels-2*limit.side)/(width*height)));
      check(Number.isFinite(factor)&&factor>0,"Invalid page size.");
      const scale=full?factor:Math.min(620/width,420/height);
      const viewport=page.getViewport({scale});
      const canvas=full?document.createElement("canvas"):$("thumbnail");
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      set("pdfSize",(full?"Rendering · ":"Output · ")+Math.ceil(width*factor)+" × "+Math.ceil(height*factor)+" px");
      task=page.render({canvasContext:canvas.getContext("2d"),viewport,annotationMode:pdfjs.AnnotationMode.DISABLE});
      await task.promise;
      if(!full||id!==generation||!alive())return;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      check(blob,"Page exceeds the browser canvas limit. Choose a smaller size.");
      if(!alive())return;
      const name=file.name.replace(/\.pdf$/i,"")+" · "+index;
      const floor=await rasterLevel(blob,name,scene.images);
      floor.source="PDF · "+name.slice(0,90);
      if(alive())install(floor);
    }catch(e){
      if(alive()&&id===generation)warn(e.message);
    }finally{
      if(alive()&&id===generation){
        task=null;$("importPage").disabled=false;
        $("page").disabled=$("resolution").disabled=false;
      }
    }
  }
  $("page").onchange=$("resolution").onchange=()=>render(false);
  $("importPage").onclick=()=>render(true);
  await render(false);
}
