import {GRID,SAMPLE} from "./survey.js";

const $=id=>document.getElementById(id);
const message=(value,error=false)=>{
  $("file-message").textContent=value;
  $("file-message").toggleAttribute("data-error",error);
};

// Keep at most one local survey plus a photo overlay per area. File objects
// and URL inputs are never written to storage, the address bar or exports.
export class Sources {
  constructor(survey,module) {
    this.owner=survey;
    this.module=module;
    this.sample={frame:SAMPLE};
    this.current=this.sample;
    this.bind();
  }
  bind() {
    for (const key of ["raster","image","archive"]) {
      const picker=$(key+"-file");
      $("open-"+key).onclick=()=>picker.click();
      picker.onchange=()=>{
        if(picker.files.length)this.read([...picker.files]);
        picker.value="";
      };
    }
    $("fetch-archive").onclick=()=>{
      let url;
      try {
        url=new URL($("file-url").value);
        if(url.username || url.password || (url.protocol!=="https:" && url.origin!==location.origin))throw new Error();
      } catch(_){message("Use an HTTPS archive URL without embedded credentials.",true);return;}
      this.read([],url.href);
    };
    $("data-dialog").onclose=()=>{
      this.stop();$("file-url").value="";
      const lidar=this.owner.lidar;
      if(lidar.fromDialog) {
        if(lidar.loading)lidar.loader?.abort();
        lidar.fromDialog=false;
        lidar.loading=false;
        lidar.error=null;
        if(lidar.active && lidar.cloud)this.owner.notify();
      }
    };
    $("layers-btn").onclick=()=>this.open();
    $("crater-aerial").onclick=()=>this.openRim(2);
    $("focus-layer").onclick=()=>{
      $("custom").checked=true;
      this.owner.focusOverlay();this.owner.controls();
      $("map-view").scrollIntoView({block:"nearest"});
    };
    $("remove-layer").onclick=()=>{
      this.current.overlay?.image.close();
      this.current.overlay=null;
      this.owner.comparing=false;
      $("swipe").hidden=true;
      if(this.owner.mode===2 && this.current===this.local && this.current.values){
        this.owner.selectScene("local",0);
      }
      this.owner.controls();
      this.owner.invalidate(true);
    };
    $("opacity").oninput=()=>{
      $("opacity-val").textContent=$("opacity").value+"%";this.owner.sliders();this.owner.invalidate(true);
    };
  }
  get name(){
    return this.current===this.sample?"field":this.current===this.rim?"rim":"local";
  }
  get selected(){
    const key=$("scene").value;
    return key==="local"?this.local:key==="rim"?this.rim:this.sample;
  }
  get photo(){return this.current.overlay || this.current.aerial;}
  openRim(mode,loaded){
    if(this.rim){
      this.owner.selectScene("rim",mode);
      loaded?.();
      $("map-view").scrollIntoView({block:"nearest"});
      return;
    }
    this.open(false,true);
    this.read([],null,mode,loaded);
  }
  open(overlay=false,rim=false){
    $("file-inputs").hidden=rim;
    $("file-title").textContent=rim?"Crater rim":"Open survey data";
    message("Local files stay in this browser. Remote URLs require CORS and byte-range access.");
    $("open-as").value=overlay?"overlay":"survey";
    $("file-epoch").value="";$("file-realization").checked=false;$("file-geoid").value="";
    $("data-dialog").showModal();
  }
  stop(){
    this.job?.terminate();this.job=null;
    $("file-inputs").inert=false;
  }
  read(files,url,rimMode=null,loaded){
    this.stop();
    const rim=rimMode!==null;
    const overlay=!rim && $("open-as").value==="overlay";
    const target=overlay?GRID:null;
    const job=this.job=new Worker(new URL("./import-worker.js",import.meta.url),{type:"module"});
    const fail=reason=>{this.stop();message(reason,true);};
    job.onerror=()=>{if(job===this.job)fail("Could not run the raster importer.");};
    job.onmessage=e=>{
      if (job!==this.job)return;
      const data=e.data;
      if(data.error){fail(data.error);return;}
      this.stop();
      const s=this.owner;
      if(rim){
        this.rim=data;
        s.selectScene("rim",rimMode);
      } else if(overlay) {
        this.current.overlay?.image.close();
        this.current.overlay=data;
        $("custom").checked=true;
        $("opacity").value=$("opacity").defaultValue;
        $("opacity-val").textContent=$("opacity").value+"%";
        if(s.mode===5)s.selectScene(this.name,0);
        s.focusOverlay();
      } else {
        this.local?.overlay?.image.close();this.local?.image?.close();
        this.local=data;
        const option=$("scene").querySelector('[value="local"]');
        option.textContent=data.frame.name;option.hidden=false;
        $("scene").value="local";
        this.use(this.local);
        s.selectScene("local",data.values?0:2);
      }
      $("data-dialog").close();
      s.controls();s.request();s.invalidate(true);
      loaded?.();
      $("map-view").scrollIntoView({block:"nearest"});
    };
    $("file-inputs").inert=true;
    message(rim?"Loading the 1 m elevation grid and orthophoto…":"Reading spatial reference and preparing the map…");
    job.postMessage({module:this.module,files,url,rim,kind:$("file-kind").value,
      epsg:Number($("file-crs").value),unit:$("file-units").value,target,
      epoch:$("file-epoch").valueAsNumber,model:$("file-geoid").value,assume2011:$("file-realization").checked});
  }
  activate() {
    const next=this.selected;
    if (next && this.current!==next)this.use(next);
  }
  use(data) {
    this.current=data;
    for(const k of Object.keys(GRID))delete GRID[k];
    Object.assign(GRID,data.frame);
    this.owner.replaceSurvey(data,this.module);
  }
  get overlay() {
    const layer=this.photo;
    if(!layer)return null;
    const {frame:f,image}=layer;
    return c=>{
      c.save();
      c.globalAlpha=this.owner.comparing || (GRID.custom && this.owner.mode===2) ? 1:+$("opacity").value/100;
      c.drawImage(image,(f.left-GRID.left)/GRID.step,(GRID.top-f.top)/GRID.step,
        f.width*f.step/GRID.step,f.height*f.step/GRID.step);
      c.restore();
    };
  }
}
