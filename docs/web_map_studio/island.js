import {Chart,table,slider,checks,download,context,number} from "./atlas.js";
import {clamp} from "./cartography.js";
import {bands,asciiGrid,sampleAt,transect} from "./island-grid.js";
import {TerrainMesh,terrainView} from "./terrain-mesh.js";
import {makeSurface,mapOverlay,section} from "./island-plot.js";

const plate=`<div class="map-heading"><strong data-id="title">Island</strong><span>Simulated · 40 m cells</span></div>
<div class="plate-tools"><button data-id="flat">Plan</button><button data-id="mesh">3D terrain</button></div>
<div class="island-key" data-id="key"><div data-id="ramp"></div><div class="chart-row"><span data-id="low"></span><span data-id="high"></span></div></div>`;
const panel=`<section>
  <div class="chart-title"><h2>Generated island</h2><button class="link-btn" data-id="random">New seed</button></div>
  <form class="chart-row" data-id="generate"><input type="number" data-id="seed" aria-label="Terrain seed" min="1" max="4294967295" step="1" required><button>Generate</button></form>
  <div class="chart-row"><select data-id="layer" aria-label="Island layer"></select></div>
  ${table([["Land area","area"],["Above water","dry"]])}
  ${slider("Sea level","sea",-800,1200,20)}
</section>
<section>
  <div class="chart-title"><h2>Local position</h2><button data-id="peak" class="link-btn">Find summit</button></div>
  <div class="chart-row"><strong data-id="height" class="island-height"></strong><span data-id="cover" class="hint"></span></div>
  ${table([["East · north","coord"],["Slope · aspect","slope"],["NDVI","ndvi"],["Thermal IR","temp"],["Radar return","radar"]])}
</section>
<section>
  <div class="chart-title"><h2>Section</h2><button data-id="line" class="link-btn">Place endpoints</button></div>
  ${checks([["Profile line","transect",true],["Local grid","grid",true],["Contours","contours",true],["Depth lines","bathy",false]])}
  <div class="chart-row"><label for="island-step">Interval</label><select id="island-step" data-id="interval"><option value="50">50 m</option><option value="100">100 m</option><option value="250" selected>250 m</option><option value="500">500 m</option></select></div>
</section>
<section data-id="light">
  <div class="chart-title"><h2>Light</h2><span>Local sun</span></div>
  ${slider("Azimuth","azimuth",0,360)}
  ${slider("Elevation","elevation",0,90)}
</section>
<section data-id="camera">
  <div class="chart-title"><h2>Terrain model</h2><button class="link-btn" data-id="level">Level water</button></div>
  ${slider("Vertical","gain",.5,4,.1)}
  ${slider("Inclination","pitch",12,90)}
  ${slider("Rotation","yaw",-180,180)}
</section>`;
const plot=`<div class="chart-title"><h2>Cross-section</h2><span data-id="stats"></span></div>
  <canvas data-id="plot" tabindex="0" aria-label="Local elevation cross-section. Use arrow keys to inspect and Enter to select."></canvas>`;

export class Island extends Chart {
  constructor(wasm){
    super(wasm,{id:"island",title:"Island",plate,panel,plot,canvasId:"stage",
      description:"Simulated terrain. Drag to pan or orbit. Shift-drag to pan in 3D. Select a point or drag section endpoints.",
      help:"Drag to pan or orbit · Shift-drag to pan in 3D · Drag A or B to move the section",
      credit:"Simulated data · bm_map_topo"});
    this.texture=document.createElement("canvas");
    this.mesh=new TerrainMesh(this.el.base,()=>this.invalidate());
    this.el.mesh.disabled=!this.mesh.gl;
    if(!this.mesh.gl)this.el.mesh.title="3D terrain requires WebGL 2";
    this.events();
  }
  setMode(mode){
    if(this.mode===mode)return;
    this.mode=mode;this.band=0;
    this.el.layer.replaceChildren(...bands[mode].map((s,i)=>new Option(s,String(i))));
    this.el.contours.checked=mode===0;
    this.el.sea.closest("label").hidden=mode!==0;
    this.sea=0;
    this.paint();
  }
  async load(){await this.generate(1337);}
  async generate(seed){
    if(this.building)return;
    this.building=true;this.el.seed.value=seed;
    this.el.generate.inert=true;this.el.random.disabled=true;
    this.message("Generating terrain and spectral bands…");
    const worker=new Worker(new URL("./island-worker.js",import.meta.url),{type:"module"});
    try{
      const grid=await new Promise((resolve,reject)=>{
        worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.data);
        worker.onerror=()=>reject(Error("Could not start the terrain worker."));
        worker.postMessage({seed});
      });
      this.grid=grid;this.lastInterval=null;this.coast=null;
      this.text("title","Island "+seed);
      this.reset();this.message("");
    }catch(error){
      if(!this.grid)throw error;
      this.el.seed.value=this.grid.seed;this.message(error.message);
    }finally{
      this.building=false;worker.terminate();this.el.generate.inert=false;this.el.random.disabled=false;
    }
  }
  reset(){
    if(!this.grid)return;
    const {w,h,peak}=this.grid;
    Object.assign(this,{band:0,sea:0,interval:250,azimuth:315,elevation:42,gain:1.5,flatWater:true,
      moving:null,target:null,station:null,tilted:false});
    this.el.layer.value="0";this.el.interval.value="250";
    this.el.contours.checked=this.mode===0;this.el.bathy.checked=false;
    this.el.transect.checked=this.el.grid.checked=true;
    this.ends=[[w*.16,h*.76],[w*.83,h*.24]];
    this.selectPoint(peak%w,Math.floor(peak/w));
    this.profile=transect(this.grid,this.ends);
    this.fit();this.paint();
  }
  fit(){
    this.pan=[0,0];this.yaw=13;this.pitch=33;this.scale=this.tilted?1.03:1;
    this.invalidate();
  }
  tilt(on){
    this.tilted=on&&!!this.mesh.gl;
    this.fit();this.surfaceDirty=true;this.invalidate();
  }
  paint(){
    this.surfaceDirty=true;this.invalidate();
  }
  selectPoint(x,y){
    const p=sampleAt(this.grid,x,y);
    if(p){this.current=p;this.invalidate();}
  }
  readout(p){
    this.text("height",number(p.z,1)+" m");
    this.text("cover",p.z<this.sea?"Below water":"Above water");
    this.text("coord",number(p.e/1000,2)+" · "+number(p.n/1000,2)+" km");
    this.text("slope",number(p.slope,1)+"° · "+number(p.aspect,1)+"°");
    this.text("ndvi",p.ndvi==null?"—":p.ndvi.toFixed(3));
    this.text("temp",number(p.ir,1)+" °C");this.text("radar",p.radar.toFixed(3));
  }
  events(){
    const {el}=this;
    el.generate.onsubmit=e=>{e.preventDefault();this.generate(+el.seed.value);};
    el.random.onclick=()=>this.generate(1+Math.floor(4294967294*Math.random()));
    el.flat.onclick=()=>this.tilt(false);el.mesh.onclick=()=>this.tilt(true);
    el.level.onclick=()=>{this.flatWater=!this.flatWater;this.invalidate();};
    el.peak.onclick=()=>{this.fit();this.selectPoint(this.grid.peak%this.grid.w,Math.floor(this.grid.peak/this.grid.w));};
    el.line.onclick=()=>{this.target=this.target==null?0:null;el.transect.checked=true;this.invalidate();};
    for(const key of ["sea","azimuth","elevation","interval","layer","yaw","pitch","gain"])el[key].oninput=()=>{
      this[key==="layer"?"band":key]=+el[key].value;
      if(["yaw","pitch","gain"].includes(key))this.invalidate();else this.paint();
    };
    for(const key of ["grid","contours","transect","bathy"])el[key].onchange=()=>{
      if(!el.transect.checked)this.target=null;
      if(key==="contours"||key==="bathy")this.paint();else this.invalidate();
    };
    const probe=e=>{
      if(!this.profile)return;
      const box=el.plot.getBoundingClientRect();
      this.station=Math.round(clamp((e.clientX-box.left-49)/(box.width-61),0,1)*(this.profile.rows.length-1));
      this.invalidate();
    };
    el.plot.onpointermove=probe;
    el.plot.onpointerleave=()=>{this.station=null;this.invalidate();};
    el.plot.onclick=e=>{probe(e);this.current=this.profile.rows[this.station];this.invalidate();};
    el.plot.onkeydown=e=>{
      if(e.key==="ArrowRight"||e.key==="ArrowLeft")this.station=clamp((this.station??0)+(e.key==="ArrowRight"?1:-1),0,this.profile.rows.length-1);
      else if(e.key==="Escape")this.station=null;
      else if(e.key==="Enter"&&this.station!=null)this.current=this.profile.rows[this.station];
      else return;
      e.preventDefault();this.invalidate();
    };
  }
  start(x,y){
    if(!this.view||!this.el.transect.checked||this.target!=null)return;
    const {rows}=this.profile;
    const index=[rows[0],rows.at(-1)].findIndex(p=>{
      const [u,v]=this.view.screen(p.x,p.y,p.z);
      return Math.hypot(x-u,y-v)<18;
    });
    this.moving=index>=0?index:null;
  }
  end(){this.moving=null;}
  updateEnd(id,p){
    const other=this.ends[1-id];
    if(Math.hypot(p[0]-other[0],p[1]-other[1])<1)return;
    this.ends[id]=p;this.profile=transect(this.grid,this.ends);this.station=null;this.invalidate();
  }
  pick(x,y){
    const p=this.view?.hit(x,y);
    if(!p)return;
    if(this.target!=null){this.updateEnd(this.target,p);this.target=this.target===0?1:null;this.invalidate();}
    else this.selectPoint(...p);
  }
  drag(dx,dy,point,e,pinch){
    if(this.moving!=null&&!pinch&&point){
      const p=this.view.hit(...point);if(p)this.updateEnd(this.moving,p);
      return;
    }
    if(this.tilted&&!e.shiftKey&&!pinch){
      this.yaw=((this.yaw+dx*.3)%360+540)%360-180;this.pitch=clamp(this.pitch-dy*.23,12,90);
    }else{
      this.pan[0]+=dx;this.pan[1]+=dy;
    }
    this.invalidate();
  }
  zoom(k,x=this.view?.w/2,y=this.view?.h/2){
    if(!this.view)return;
    const next=clamp(this.scale*k,.52,18);
    this.pan[0]+=(x-this.view.cx)*(1-next/this.scale);
    this.pan[1]+=(y-this.view.cy)*(1-next/this.scale);
    this.scale=next;this.invalidate();
  }
  key(e){
    if(e.key==="Escape"){this.target=null;this.invalidate();return true;}
    if(e.key==="Enter"){this.pick(this.view.w/2,this.view.h/2);return true;}
    if(!e.key.startsWith("Arrow"))return false;
    this.drag(e.key==="ArrowRight"?-35:e.key==="ArrowLeft"?35:0,e.key==="ArrowDown"?-35:e.key==="ArrowUp"?35:0,null,e);
    return true;
  }
  draw(){
    const {c,w,h,d}=context(this.canvas),{el,grid,tilted,profile}=this;
    const active=this.surfaceDirty;
    if(active)makeSurface(this);
    this.view=terrainView(grid,w,h,{...this,water:tilted&&this.flatWater?this.sea:null});
    el.base.hidden=!tilted;el.camera.hidden=!tilted;
    el.light.hidden=this.mode===2||this.mode===1&&this.band===2;
    el.grid.disabled=tilted;el.bathy.disabled=el.interval.disabled=!el.contours.checked;
    this.select("flat",!tilted);this.select("mesh",tilted);this.select("level",this.flatWater);
    this.select("line",this.target!=null);
    this.text("line",this.target==null?"Place endpoints":this.target===0?"Select A":"Select B");
    for(const k of ["yaw","pitch","azimuth","elevation"])this.range(k,this[k],"°");
    this.range("gain",this.gain,"×",1);this.range("sea",this.sea," m");
    if(tilted)this.mesh.draw(grid,this.view,this.texture,d,active);
    mapOverlay(this,c,this.view);section(this);
    const p=this.station==null?null:profile.rows[this.station];this.readout(p??this.current);
    this.text("stats",p?number(p.distance/1000,2)+" km · "+number(p.z)+" m":"A – B · "+number(profile.length/1000,2)+" km");
  }
  snapshot(){
    return {view:"island",ready:this.ready,building:this.building,...(this.ready&&{
      seed:this.grid.seed,mode:this.mode,band:bands[this.mode][this.band],tilted:this.tilted,
      land:this.land,contours:this.el.contours.checked?this.lines?.length:0,sea:this.sea,
      profile:this.profile.length,point:[this.current.e,this.current.n,this.current.z],scale:this.scale
    })};
  }
  files(){
    const name="island-"+this.grid.seed;
    return [
      ["Current view","PNG",()=>this.image(name,"Generated terrain · Seed "+this.grid.seed+" · 40 m local grid · "+bands[this.mode][this.band])],
      ["Local elevation grid","ASCII",()=>download(name+".asc",asciiGrid(this.grid),"text/plain")],
      ["Cross-section","CSV",()=>{
        const rows=this.profile.rows.map(p=>[p.distance,p.e,p.n,p.z,p.slope,p.aspect,p.ndvi,p.ir,p.radar].join(","));
        download(name+".csv",["distance_m,east_m,north_m,height_m,slope_deg,aspect_deg,ndvi,thermal_c,sar",...rows].join("\r\n")+"\r\n","text/csv");
      }]
    ];
  }
}
