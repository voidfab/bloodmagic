import {download,mono,display} from "../web_map_studio/atlas.js";
import {planSVG,wireSVG,visible,objModel,dxfModel,basename} from "./linework.js";
import {pack} from "./project.js";
import {viewport,drawPlan,drawWire,dimension} from "./render.js";
import {code,limit,clamp} from "./geometry.js";

// Re-render vector geometry at the requested resolution. Screen zoom, UI
// overlays and unfinished strokes never crop or mark a saved sheet.
export async function printPNG(scene,opts,cam,isWire,size){
  const {doc,current,floor}=scene,b=current.bounds;
  const aspect=isWire?1.35:clamp((b[2]-b[0])/(b[3]-b[1]||1),.58,1.68);
  const w=Math.round(1250*Math.min(1,aspect)),h=Math.round(1250/Math.max(1,aspect));
  const d=Math.min(size/1250,Math.sqrt(limit.pixels/(w*h)));
  const canvas=document.createElement("canvas");
  canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d);
  const c=canvas.getContext("2d"),v=viewport();
  const settings={...opts,selected:-1,datum:false};
  c.setTransform(d,0,0,d,0,0);
  c.fillStyle="#0e1216";c.fillRect(0,0,w,h);
  c.fillStyle="#f3f2eb";c.font="600 21px "+display;
  const sheet=isWire?"WIREFRAME":code(doc.active)+"   /   "+floor.name.toUpperCase();
  c.fillText(doc.title.toUpperCase(),24,35,w*.56-32);
  c.textAlign="right";c.fillStyle="#c4dae5";c.fillText(sheet,w-24,35,w*.41-22);
  const height=h-94;
  c.save();c.translate(0,56);c.beginPath();c.rect(0,0,w,height);c.clip();
  if(isWire)drawWire(c,w,height,scene,v,cam,settings);
  else drawPlan(c,w,height,scene,v,settings);
  c.restore();
  c.textBaseline="middle";c.fillStyle="#b6c7cd";c.font="12px "+mono;
  const floors=visible(scene,opts.solo);
  const calibrated=isWire?floors.every(({l})=>l.calibrated):floor.calibrated;
  const desc=isWire?floors.length+" LEVELS    /    DISPLAY GAP "+dimension(cam.gap,doc.units):
    "Z "+dimension(floor.z,doc.units)+"    /    HEIGHT "+dimension(floor.height,doc.units);
  c.fillText(desc,w-24,h-19,w*.54);
  c.textAlign="left";
  c.fillText(calibrated?"BLOODMAGIC    /    BLUEPRINT":"APPROXIMATE SCALE",24,h-19,w*.4);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  canvas.width=canvas.height=1;
  if(!blob)throw Error("Choose a smaller image size for this browser.");
  return blob;
}

export function exportMenu(dialog){
  const {scene,opts,cam,$,warn}=dialog.ui;
  const {doc,current}=scene;
  const rows=visible(scene,opts.solo),name=basename(doc),plan=name+"-"+code(doc.active);
  const calibrated=rows.every(({l})=>l.calibrated);
  const svg="image/svg+xml";
  dialog.show("Export drawing",`<button id="project" class="choice primary">Save project<span>JSON · All levels</span></button>
    <p>Includes source linework, calibrations and embedded reference images.</p>
    <div class="pair rule">
      <label>PNG long edge<select id="size"><option>2048</option><option selected>4096</option><option>6144</option></select></label>
      <label>SVG print scale<select id="ratio"><option value="25">1∶25</option><option value="50">1∶50</option><option value="100" selected>1∶100</option><option value="200">1∶200</option><option value="500">1∶500</option></select></label>
    </div>
    <div class="row"><button id="planPNG">Plan PNG</button><button id="planSVG">Plan SVG</button></div>
    <div class="row"><button id="wirePNG">Wireframe PNG</button><button id="wireSVG">Wireframe SVG</button></div>
    <p>PNG includes the visible underlay. SVG contains vector linework. Wireframe images use the current angle and separation.</p>
    <div class="row rule"><button id="obj">3D OBJ</button><button id="dxf">3D DXF</button></div>
    <p id="outInfo"></p>
    <button id="outSite" class="choice">Site placement<span>Map · GeoJSON</span></button>
    <p id="siteInfo"></p>`);
  $("outSite").onclick=()=>dialog.site();
  $("siteInfo").textContent=doc.site?"The saved project includes site coordinates. Image and CAD exports use local space.":"Set a site to export geographic coordinates.";
  const rowsCount=rows.length+" visible level"+(rows.length===1?"":"s");
  let message=rowsCount+" · 3D lines in metres, Z up, at true elevation.";
  if(!calibrated)message="Set a scale on every visible level to enable 3D model export.";
  if(!rows.length)message="Show at least one level with structural linework for 3D export.";
  if(!scene.floor.calibrated)message+=" The active plan uses an approximate scale.";
  $("outInfo").textContent=message;
  function save(id,filename,create,type,enabled=true){
    const button=$(id);
    button.disabled=!enabled;
    button.onclick=async()=>{
      button.disabled=true;
      const generation=dialog.generation;
      try{
        const data=await create();
        if(generation!==dialog.generation||!dialog.dialog.open)return;
        download(filename,data,type);
        dialog.dialog.close();
      }catch(e){if(dialog.generation===generation)warn(e.message);}
      finally{button.disabled=!enabled;}
    };
  }
  save("project",name+".blueprint.json",()=>pack(doc),"application/json");
  save("planPNG",plan+".png",()=>printPNG(scene,opts,cam,false,+$("size").value),"image/png");
  save("wirePNG",name+"-wire.png",()=>printPNG(scene,opts,cam,true,+$("size").value),"image/png",rows.length>0);
  save("planSVG",plan+".svg",()=>planSVG(scene,+$("ratio").value),svg,current.paths.length>0);
  save("wireSVG",name+"-wire.svg",()=>wireSVG(scene,cam,rows,+$("ratio").value),svg,rows.length>0);
  save("obj",name+".obj",()=>objModel(rows),"text/plain",calibrated&&rows.length>0);
  save("dxf",name+".dxf",()=>dxfModel(rows),"application/dxf",calibrated&&rows.length>0);
}
