import {Chart,number,context,checks,table,slider,download} from "./atlas.js";
import {clamp} from "./cartography.js";
import {unpack} from "./pmtiles.js";
import {arc,pick,address,pathGeometry,height,locationInput} from "./spherical.js";
import {EarthSurface,view,unit,rad,wrap} from "./globe-surface.js";
import {projectedFeatures,sphereLayers,paintTrack} from "./globe-plot.js";

const plate=`<div class="map-heading"><strong>Earth</strong><span>Orthographic · WGS 84</span></div>
  <div class="plate-tools" role="group" aria-label="Earth surface">
    <button data-id="natural">Satellite</button><button data-id="relief">Relief</button><button data-id="night">Night</button>
  </div>
  <div class="map-actions"><button data-id="spin">Rotate</button><button data-id="align">Fit route</button></div>
  <output class="geo-position" data-id="ll"></output>`;
const panel=`<section>
  <div class="chart-title"><h2>Locate</h2><button class="link-btn" data-id="here">Centre on point</button></div>
  <form class="chart-row" data-id="search">
    <input type="search" data-id="query" placeholder="Place or latitude, longitude" aria-label="Place or latitude, longitude" autocomplete="off" maxlength="100" required>
    <button>Find</button>
  </form>
  <div data-id="results" class="geo-results" hidden></div>
  <div class="chart-row geo-site"><strong data-id="site"></strong><span class="hint" data-id="country"></span></div>
  ${table([["Latitude","lat"],["Longitude","lon"],["Relief · EGM2008","height"]])}
  <div class="chart-row geo-assign"><button data-id="from">Set start</button><button data-id="to">Set end</button></div>
</section>
<section>
  <div class="chart-title"><h2>Great circle</h2><button class="link-btn" data-id="reverse">Reverse</button></div>
  <div class="geo-route"><button data-id="a"></button> → <button data-id="b"></button></div>
  <div class="chart-row geo-length"><div><strong data-id="km"></strong> km</div><span data-id="bearing"></span></div>
</section>
<section>
  <div class="chart-title"><h2>Layers</h2><span class="hint" data-id="source"></span></div>
  <button class="link-btn" data-id="retryImages" hidden>Retry full imagery</button>
  ${checks([["Graticule","grid",true],["Boundaries","borders",true],["Places","cities",true],["Route","route",true],["Daylight","daylight",true]])}
  ${slider("Time · UTC","utc",0,23.75,.25)}
  ${slider("Roll","roll",-180,180)}
</section>
<section>
  <div class="chart-title"><h2>Tile address</h2><span data-id="tileKey"></span></div>
  ${slider("XYZ zoom","zoom",0,26)}
  ${table([["PMTiles ID","tileId"]])}
</section>`;
const plot=`<div class="chart-title"><h2>Route profile</h2><span data-id="plotKey"></span><button class="link-btn" data-id="retryHeight" hidden>Retry heights</button></div>
  <canvas data-id="plot" tabindex="0" aria-label="Height and depth along the route, metres EGM2008. Use left and right arrows to inspect, Enter to select, Escape to clear."></canvas>`;
const styles=["natural","relief","night"],sources=["NASA · Jul 2004","NOAA · 2022","NASA · 2016"];
const siteAt=(ll,name="Map point")=>({ll,name,country:"",xyz:unit(...ll)});
const deg=(v,axis,d=4)=>Math.abs(v).toFixed(d)+"°"+axis[Number(v>=0)];
const coords=([x,y])=>deg(y,"SN",2)+"  "+deg(x,"WE",2);
const searchKey=s=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const get=async name=>{
  const r=await fetch("data/globe/"+name);
  if(!r.ok)throw Error(name+" unavailable ("+r.status+")");
  return r;
};

async function layer(name){
  const image=new Image();
  image.src="data/globe/"+name+".jpg";
  await image.decode();
  return image;
}
const fullImages=()=>Promise.all(["july","relief","night"].map(layer));
async function overview(){
  const image=await layer("overview");
  const w=image.width,h=w/2;
  if(image.height!==3*h)throw Error("Invalid globe overview");
  return [0,1,2].map(i=>{
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    canvas.getContext("2d").drawImage(image,0,i*h,w,h,0,0,w,h);
    return canvas;
  });
}

export class Globe extends Chart {
  constructor(wasm){
    super(wasm,{id:"globe",title:"Globe",description:"Earth. Drag to rotate, use the wheel to zoom and click a location to inspect. Arrow keys rotate. Enter selects the centre.",
      plate,panel,plot,help:"Drag to rotate · Scroll to zoom · Select a place or point to inspect",
      credit:"NASA Earth Observatory · NOAA NCEI · Natural Earth"});
  }
  async load(){
    // The first frame only needs the gazetteer and one small texture atlas.
    // Elevations always come from the full grid, never the shaded image.
    this.detail=false;
    const [images,data]=await Promise.all([
      overview().catch(async()=>{const all=await fullImages();this.detail=true;return all;}),
      get("world.json").then(r=>r.json())
    ]);
    this.layers=sphereLayers(data);
    this.layers.cities.unshift(siteAt([-122.189,46.195],"Mount St. Helens"));
    for(const site of this.layers.cities)site.key=searchKey(site.name+" "+site.country);
    this.surface=new EarthSurface(this.el.base,images,()=>this.invalidate(),new URLSearchParams(location.search).get("renderer")==="canvas");
    this.events();this.reset();
    this.loadHeights();
    if(!this.detail)this.loadDetail();
  }
  async loadHeights(){
    this.heightError=false;this.el.retryHeight.hidden=true;
    this.update();
    try{
      const bytes=new Uint8Array(await (await get("height.i16.gz")).arrayBuffer());
      const values=await unpack(bytes,bytes[0]===31&&bytes[1]===139?2:1,4665600);
      if(values.length!==4665600)throw Error("Incomplete global elevation grid.");
      this.heights=new Int16Array(values.buffer,values.byteOffset,values.byteLength/2);
      this.sampleRoute();
    }catch{
      this.heightError=true;this.el.retryHeight.hidden=false;
    }
    this.update();
    if(this.active&&document.getElementById("chart-export").open)this.exportDialog();
  }
  async loadDetail(){
    this.el.retryImages.hidden=true;
    try{
      this.surface.setImages(await fullImages());
      this.detail=true;
    }catch{
      this.el.retryImages.hidden=false;
    }
    this.update();
  }
  sampleRoute(){
    this.profile=this.heights&&this.route?this.route.points.map(p=>height(this.heights,...p)):null;
  }
  reset(){
    if(!this.layers)return;
    this.interrupt();
    Object.assign(this,{lon:-40,lat:30,roll:0,scale:1,utc:17.25,z:6,style:0,station:null,pointer:null});
    for(const id of ["grid","borders","cities","route","daylight"])this.el[id].checked=true;
    this.closeSearch();this.el.query.value="";
    this.ends=["Denver","Rome"].map(name=>this.layers.cities.find(p=>p.name===name));
    this.current=this.ends[0];this.calculate();this.update();
  }
  calculate(){
    const [from,to]=this.ends;
    this.route=arc(this.wasm,from.ll,to.ll,768);
    this.xyz=this.route?.points.map(p=>unit(...p))??[];
    this.sampleRoute();
    this.station=null;
    this.text("a",from.name);this.text("b",to.name);
    this.text("km",this.route?number(this.route.metres/1000,1):"—");
    this.text("bearing",this.route?.bearing!=null?number(this.route.bearing,1)+"° initial":"No bearing");
    this.el.align.disabled=!this.route;
    this.el.route.checked=true;
  }
  update(){
    const {ll,name,country}=this.current,[lon,lat]=ll;
    const tile=address(lon,lat,this.z);
    this.text("site",name);this.text("country",country);
    this.text("lat",deg(lat,"SN"));this.text("lon",deg(lon,"WE"));
    this.el.plot.setAttribute("aria-label",this.heights
      ?"Height and depth along the route in metres EGM2008. Arrow keys to inspect. Enter to select."
      :"Distance along the route in kilometres. Arrow keys to inspect. Enter to select.");
    this.text("height",this.heights?"≈ "+number(height(this.heights,lon,lat))+" m":this.heightError?"Unavailable":"Loading…");
    this.text("tileKey",tile?.key??"Outside Mercator");this.text("tileId",tile?.id??"—");
    this.range("zoom",this.z);this.range("roll",this.roll,"°");
    this.el.utc.value=this.utc;
    this.text("utc-value",String(Math.floor(this.utc)).padStart(2,"0")+":"+String(Math.round((this.utc%1)*60)).padStart(2,"0"));
    this.el.utc.disabled=this.style===2||!this.el.daylight.checked;
    this.el.daylight.disabled=this.style===2;
    this.text("source",(this.detail?"":"Overview · ")+sources[this.style]);
    styles.forEach((id,i)=>this.select(id,i===this.style));
    this.select("spin",this.spin);this.text("spin",this.spin?"Pause":"Rotate");
    this.invalidate();
  }
  interrupt(){
    this.flight=null;
    if(this.spin){this.spin=false;this.select("spin",false);this.text("spin","Rotate");}
  }
  go([lon,lat],scale=this.scale){
    this.interrupt();
    if(StudioUI.reduced){this.lon=lon;this.lat=lat;this.scale=scale;}
    else this.flight={time:performance.now(),x:this.lon,y:this.lat,k:this.scale,dx:wrap(lon-this.lon),dy:lat-this.lat,dk:scale-this.scale};
    this.invalidate();
  }
  fit(){this.roll=0;this.go([-40,30],1);this.update();}
  drag(dx,dy){
    const m=1/((this.disk?.r||300)*rad),a=this.roll*rad;
    this.lon=wrap(this.lon-(dx*Math.cos(a)+dy*Math.sin(a))*m);
    this.lat=clamp(this.lat+(dy*Math.cos(a)-dx*Math.sin(a))*m,-90,90);
    this.invalidate();
  }
  zoom(k){this.scale=clamp(this.scale*k,.67,12);this.invalidate();}
  key(e){
    const delta=e.shiftKey?15:5;
    if(e.key==="Enter")this.inspect(siteAt([this.lon,this.lat]));
    else if(e.key==="ArrowRight"||e.key==="ArrowLeft")this.lon=wrap(this.lon+(e.key==="ArrowRight"?delta:-delta)/this.scale);
    else if(e.key==="ArrowUp"||e.key==="ArrowDown")this.lat=clamp(this.lat+(e.key==="ArrowUp"?delta:-delta)/this.scale,-90,90);
    else return false;
    this.invalidate();return true;
  }
  at(u,v){
    const {x,y,r}=this.disk,px=(u-x)/r,py=(y-v)/r,a=this.roll*rad;
    return pick(this.wasm,this.lon,this.lat,Math.cos(a)*px-Math.sin(a)*py,Math.sin(a)*px+Math.cos(a)*py);
  }
  hover(u,v){
    if(!this.disk)return;
    this.pointer=this.at(u,v);
    this.text("ll",coords(this.pointer??[this.lon,this.lat]));
  }
  leave(){this.pointer=null;if(this.ready)this.text("ll",coords([this.lon,this.lat]));}
  pick(u,v){
    if(!this.disk)return;
    const near=this.visible.find(({x,y,label:l})=>Math.hypot(x-u,y-v)<12||
      (l&&u>=l[0]&&u<=l[0]+l[2]&&v>=l[1]&&v<=l[1]+21));
    if(near){this.inspect(near.site);return;}
    const ll=this.at(u,v);
    if(ll)this.inspect(siteAt(ll));
  }
  inspect(site,fly=false){
    this.interrupt();this.closeSearch();this.current=site;this.station=null;
    if(fly){this.el.query.value="";this.go(site.ll);}
    this.update();
  }
  closeSearch(){this.el.results.hidden=true;this.el.results.replaceChildren();}
  find(submit){
    const input=searchKey(this.el.query.value);
    this.closeSearch();
    if(!input)return;
    const ll=locationInput(input),list=this.el.results;
    const hits=ll?[siteAt(ll,coords(ll))]:this.layers.cities.filter(s=>s.key.includes(input))
      .sort((a,b)=>a.key.indexOf(input)-b.key.indexOf(input)).slice(0,6);
    if(submit&&hits.length){this.inspect(hits[0],true);return;}
    list.hidden=false;
    if(!hits.length)list.textContent="No match. Enter latitude, longitude in degrees.";
    for(const item of hits){
      const button=document.createElement("button");
      button.textContent=item.name+(item.country?" · "+item.country:"");
      button.onclick=()=>this.inspect(item,true);list.append(button);
    }
  }
  events(){
    const el=this.el;
    el.retryImages.onclick=()=>this.loadDetail();
    el.retryHeight.onclick=()=>this.loadHeights();
    el.query.oninput=()=>this.find(false);
    el.query.onkeydown=e=>{if(e.key==="Escape")this.closeSearch();};
    el.search.onsubmit=e=>{e.preventDefault();this.find(true);};
    el.here.onclick=()=>this.go(this.current.ll);
    el.a.onclick=()=>this.inspect(this.ends[0],true);
    el.b.onclick=()=>this.inspect(this.ends[1],true);
    for(const [id,i] of [["from",0],["to",1]])el[id].onclick=()=>{
      this.ends[i]=this.current;this.calculate();this.update();
    };
    el.reverse.onclick=()=>{this.ends.reverse();this.calculate();this.update();};
    el.align.onclick=()=>{
      if(!this.route)return;
      const center=this.route.points[384],half=this.route.metres/(2*6371008.77);
      this.go(center,clamp(.77/Math.sin(half),.85,4));
    };
    el.spin.onclick=()=>{this.flight=null;this.spin=!this.spin;this.last=performance.now();this.update();};
    for(const id of ["grid","borders","cities","route","daylight"])el[id].onchange=()=>this.update();
    for(const [i,id] of styles.entries())el[id].onclick=()=>{this.style=i;this.update();};
    for(const [id,key] of [["utc","utc"],["roll","roll"],["zoom","z"]])el[id].oninput=()=>{
      this[key]=+el[id].value;this.update();
    };
    const at=e=>{
      if(!this.route?.metres)return;
      const r=el.plot.getBoundingClientRect();
      this.station=Math.round(clamp((e.clientX-r.left-54)/(r.width-66),0,1)*768);
      this.invalidate();
    };
    el.plot.onpointermove=at;
    el.plot.onpointerleave=()=>{this.station=null;this.invalidate();};
    el.plot.onclick=e=>{at(e);if(this.route?.metres)this.inspect(siteAt(this.route.points[this.station],"Profile point"),true);};
    el.plot.onkeydown=e=>{
      if(!this.route?.metres)return;
      if(e.key==="Escape")this.station=null;
      else if(e.key==="ArrowLeft"||e.key==="ArrowRight")this.station=clamp((this.station??384)+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?24:1),0,768);
      else if(e.key==="Enter"&&this.station!=null)this.inspect(siteAt(this.route.points[this.station],"Profile point"),true);
      else return;
      e.preventDefault();this.invalidate();
    };
  }
  draw(now){
    if(this.spin){
      this.lon=wrap(this.lon+Math.min(55,now-this.last)*.009);
      this.last=now;this.invalidate();
    }
    if(this.flight){
      const f=this.flight,t=clamp((now-f.time)/680,0,1),p=t*t*(3-2*t);
      this.lon=wrap(f.x+p*f.dx);this.lat=f.y+p*f.dy;this.scale=f.k+p*f.dk;
      if(t===1)this.flight=null;else this.invalidate();
    }
    const {c,w,h,d}=context(this.canvas),m=view(this.lon,this.lat,this.roll);
    const x=w/2,y=h/2,r=Math.min(w*.465,h*.46)*this.scale;
    this.disk={c,w,h,d,x,y,r,m};
    this.surface.draw({...this.disk,sun:unit(180-this.utc*15,21.5),style:this.style,
      daylight:this.el.daylight.checked,interactive:!!(this.spin||this.flight)});
    this.focus=this.station==null?this.current:siteAt(this.route.points[this.station]);
    projectedFeatures(this,this.disk);
    const probe=this.station==null?this.pointer??[this.lon,this.lat]:this.focus.ll;
    this.text("ll",coords(probe));
    const key=this.heights?"EGM2008 · metres · 10′":"Distance · km";
    this.text("plotKey",this.heightError?"":this.station==null?key:
      number(this.route.metres*this.station/768000,1)+" km"+(this.profile?"   /   "+number(this.profile[this.station])+" m":""));
    paintTrack(this);
  }
  snapshot(){
    return {view:"globe",ready:this.ready,detail:!!this.detail,elevations:!!this.heights,...(this.ready&&{renderer:this.surface.gl?"webgl2":"canvas",
      center:[this.lon,this.lat],zoom:this.scale,roll:this.roll,style:styles[this.style],
      point:this.current.ll,place:this.current.name,tile:this.el.tileKey.textContent,utc:this.utc,
      from:this.ends[0].name,to:this.ends[1].name,metres:this.route?.metres,bearing:this.route?.bearing,station:this.station})};
  }
  files(){
    return [
      ["Earth view","PNG",()=>this.image("earth","NASA Earth Observatory · NOAA NCEI · Natural Earth")],
      ["Selected point and route","GeoJSON",()=>{
        const point=(site,role)=>({type:"Feature",geometry:{type:"Point",coordinates:site.ll},
          properties:{role,name:site.name,egm2008_approx_m:Math.round(height(this.heights,...site.ll))}});
        const features=[point(this.current,"selection"),point(this.ends[0],"start"),point(this.ends[1],"end")];
        if(this.route?.metres)features.push({type:"Feature",geometry:pathGeometry(this.route.points),
          properties:{model:"Great circle",length_m:this.route.metres,initial_bearing_deg:this.route.bearing}});
        download("earth-route.geojson",JSON.stringify({type:"FeatureCollection",features}),"application/geo+json");
      },!this.heights],
      ["Great-circle profile","CSV",()=>{
        const rows=this.route.points.map(([lon,lat],i)=>[this.route.metres*i/768,lon,lat,Math.round(this.profile[i])].join(","));
        download("earth-profile.csv",["distance_m,longitude,latitude,egm2008_approx_m",...rows].join("\r\n")+"\r\n","text/csv");
      },!this.profile||!this.route?.metres]
    ];
  }
}
