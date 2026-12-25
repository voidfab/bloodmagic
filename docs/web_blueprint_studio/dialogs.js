import {local,units,distance,roles,project} from "./geometry.js";
import {dimension,norm} from "./render.js";
import {example} from "./example.js";

export class Dialogs{
  constructor(ui){
    this.ui=ui;
    const {$,show}=ui;
    this.dialog=$("dialog");this.body=$("dialogBody");
    this.generation=0;
    $("dismiss").onclick=()=>this.dialog.close();
    this.dialog.addEventListener("close",()=>{
      this.generation++;
      show("error",false);
      this.body.replaceChildren();
      if(this.afterClose)this.afterClose();
      this.afterClose=null;
    });
    $("file").onchange=()=>{
      const file=$("file").files[0];
      $("file").value="";
      if(file)this.read(file);
    };
    window.addEventListener("dragover",e=>{
      if(e.dataTransfer.types.includes("Files"))e.preventDefault();
    });
    window.addEventListener("drop",e=>{
      if(!e.dataTransfer.files.length)return;
      e.preventDefault();
      if(this.dialog.open||document.body.hasAttribute("data-facility"))return;
      this.open();this.read(e.dataTransfer.files[0]);
    });
  }
  // Markup here is static. File names and drawing labels are assigned via textContent.
  show(title,html){
    this.ui.interrupt();
    this.ui.set("dialogHeading",title);this.ui.show("error",false);
    this.body.innerHTML=html;
    if(!this.dialog.open)this.dialog.showModal();
    this.dialog.scrollTop=0;
  }
  confirm(action,reset=true,fit=true){
    if(this.ui.change(action,reset,fit))this.dialog.close();
  }
  scale(a,b){
    const {scene,$,drawTool,set}=this.ui,{reg}=scene.floor,u=scene.doc.units;
    const d=distance(local(reg,a),local(reg,b));
    this.show("Calibrate sheet",`<form>
      <p>Enter the real length between the two marks. This rescales this sheet and its traces around the level origin.</p>
      <label>Known length (${u})<input id="known" type="number" step="any" min="0" required></label>
      <p id="oldLength"></p>
      <button class="primary" type="submit">Set scale</button></form>`);
    set("oldLength","Current distance · "+dimension(d,u,4));
    $("known").value=norm(d/units[u]);$("known").focus();$("known").select();
    this.afterClose=()=>drawTool("select");
    this.body.querySelector("form").onsubmit=e=>{
      e.preventDefault();
      this.confirm(()=>{
        const scale=scene.kernel.scale(a,b,$("known").valueAsNumber*units[u]);
        scene.update({reg:{...reg,scale},calibrated:true});
      });
    };
  }
  layers(){
    const {scene}=this.ui;
    const layers=scene.floor.layers.map(l=>({...l}));
    this.show("Drawing layers",`<p>Hide reference marks or set one profile for an entire source layer. Source keeps individual line profiles.</p>
      <div id="layerList"></div><button id="applyLayers" class="primary">Apply layers</button>`);
    const {$}=this.ui;
    for(const layer of layers){
      const row=document.createElement("div"),label=document.createElement("label"),check=document.createElement("input");
      check.type="checkbox";check.checked=layer.visible;check.onchange=()=>layer.visible=check.checked;
      label.append(check,document.createTextNode(layer.name));
      const select=document.createElement("select");
      select.setAttribute("aria-label",layer.name+" profile");
      for(const role of ["source",...roles])select.add(new Option(role[0].toUpperCase()+role.slice(1),role));
      select.value=layer.role;select.onchange=()=>layer.role=select.value;
      row.append(label,select);$("layerList").append(row);
    }
    $("applyLayers").onclick=()=>this.confirm(()=>scene.update({layers}));
  }
  help(){
    this.show("Blueprint tools",`<p><strong>G · Site</strong><br>Place a plan on the map using one point and a bearing, or match two points. Choose 3D to orbit the structure. Export a site PNG or GeoJSON. Select a path first to map a specific feature.</p><p><strong>V · Select</strong><br>Pick a path in either view, then drag its square handles in plan. Drag empty space to pan. Drag the wireframe to orbit or hold Shift to pan it.</p>
      <p><strong>C · Scale &nbsp; A · Align</strong><br>Pick a known length and enter its size. Set the same origin and positive X direction on each floor. The elevations are independent.</p>
      <p><strong>T · Trace &nbsp; M · Measure</strong><br>Pick a profile in Linework. Click points, then Enter to finish or L to close. Hold Shift for an axis or Alt to bypass snapping. S toggles snapping.</p>
      <p><strong>History and views</strong><br>Esc cancels a tool. Backspace removes a draft point or selected path. Ctrl or ⌘ Z undoes an edit. Add Shift to redo. Use 1, 2 or 3 for views and Home to fit.</p>
      <p class="rule">Export a project before leaving to keep changes. Files stay in this tab. <a href="../guides/?read=blueprints" target="_blank" rel="noopener">Open guide ↗</a></p>`);
  }
  open(){
    this.show("Open drawing",`<p>Open a local plan or drop one on the workspace. Use a vector drawing for direct linework, or trace over a scan.</p>
      <button id="browse" class="choice primary">Choose file<span>SVG · DXF · PDF · Image · JSON</span></button>
      <label>Plan destination<select id="destination"><option value="project">Start a new project</option><option value="add">Add a level above</option><option value="replace">Replace active sheet</option></select></label>
      <p>Opening a saved project restores its full stack. Undo returns to the previous drawing.</p>
      <button id="station" class="choice">Cascade 17<span>3D site · Doors and devices</span></button>
      <p class="rule"><strong>Pump annex</strong> · Practice sheets</p>
      <div class="row"><button id="samplePDF">Trace a PDF</button><button id="sampleDXF">Import DXF</button></div>
      <button class="choice" id="placedPDF">Open placed example<span>3 PDF sheets · Map</span></button>
      <div class="row rule"><button id="blank">Blank project</button><button id="example">Pier 09 sample</button></div>`);
    const {$,scene}=this.ui;
    $("browse").onclick=()=>$("file").click();
    for(const ext of ["pdf","dxf"])$("sample"+ext.toUpperCase()).onclick=async()=>{
      const name="pump-annex."+ext,generation=++this.generation;
      try{
        const r=await fetch("samples/"+name);
        if(!r.ok)throw Error("Could not load the example.");
        const file=new File([await r.blob()],name);
        if(this.dialog.open&&generation===this.generation)await this.read(file);
      }catch(e){if(this.dialog.open&&generation===this.generation)this.ui.warn(e.message);}
    };
    $("station").onclick=async()=>{
      const version=this.generation;
      try{
        const {station}=await import("./station.js");
        if(version!==this.generation||!this.dialog.open)return;
        if(this.ui.change(()=>scene.commit(station()),true,true)){
          this.dialog.close();this.ui.openFacility();
        }
      }catch(e){this.ui.warn(e.message);}
    };
    $("placedPDF").onclick=()=>this.annex();
    $("blank").onclick=()=>this.confirm(()=>scene.commit(project()));
    $("example").onclick=()=>this.confirm(()=>scene.commit(example()));
  }
  async read(file){
    const {warn,$}=this.ui;
    const destination=$("destination").value,generation=++this.generation;
    try{
      const {openFile}=await import("./files.js");
      if(this.dialog.open&&generation===this.generation)await openFile(this,file,destination);
    }catch(e){if(this.dialog.open&&generation===this.generation)warn(e.message);}
  }
  async annex(initial=false){
    const {set,scene,change,warn}=this.ui;
    const request=new AbortController(),{signal}=request;
    this.show("Pump annex",'<p id="annexProgress" role="status">Opening the practice PDF…</p><p>The three sheets have editable example traces and a sample location on the Seattle waterfront.</p>');
    this.afterClose=()=>request.abort();
    const alive=()=>!signal.aborted&&this.dialog.open;
    try{
      const [{annexSheets},{annex},{placement}]=await Promise.all([
        import("./pdf.js"),import("./annex.js"),import("./site.js")
      ]);
      if(!alive())return;
      const levels=await annexSheets(scene.images,signal,i=>{
        if(alive())set("annexProgress","Preparing sheet "+i+" of 3…");
      });
      if(!alive())return;
      const doc=annex(scene.kernel,levels);
      if(change(()=>initial?scene.install(doc):scene.commit(doc),true,true))placement(this,"plan");
    }catch(e){
      if(alive()){set("annexProgress","Unable to prepare the practice sheets.");warn(e.message);}
    }
  }
  async site(view="plan"){
    const version=this.generation;
    try{
      const {placement}=await import("./site.js");
      if(version===this.generation)placement(this,view);
    }catch(e){this.ui.warn(e.message);}
  }
  async exports(){
    try{
      const {exportMenu}=await import("./export.js");
      exportMenu(this);
    }catch(e){this.ui.warn(e.message);}
  }
}
