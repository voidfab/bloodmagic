import {Chart,checks,table,slider,context,number,download} from "./atlas.js";
import {clamp} from "./cartography.js";
import {camera,Disc} from "./galaxy-disc.js";
import {stellarCatalog,lanes,system,voronoi} from "./stellar.js";
import {discOverlay,orbitalOverlay,flightPlan} from "./galaxy-plot.js";

const plate=`<div class="map-heading"><strong data-id="heading"></strong><span data-id="subhead"></span></div>
  <div class="plate-tools"><button data-id="galaxy">Galaxy</button><button data-id="system">Star system</button></div>
  <div class="map-actions">
    <button data-id="spin">Rotate</button><button data-id="face">Top view</button>
    <button data-id="pickRoute">Pick route</button>
  </div>
  <output class="geo-position" data-id="scale"></output>`;

const panel=`<section>
    <div class="chart-title"><h2>Star catalog</h2><button class="link-btn" data-id="random">New seed</button></div>
    <form data-id="generate" class="chart-row">
      <input data-id="seed" type="number" min="1" max="4294967295" step="1" aria-label="Catalog seed" required>
      <button>Generate</button>
    </form>
    <div class="chart-row"><label for="star-list">System</label><select id="star-list" data-id="hub" aria-label="Relay star"></select></div>
    ${table([["Class · temperature","type"],["Sector","sector"],["Longitude · latitude","direction"],["From core","radius"]])}
    <div class="chart-row" data-id="assign"><button data-id="from">Set start</button><button data-id="to">Set end</button></div>
  </section>
  <section data-id="planner">
    <div class="chart-title"><h2>Hyperlane route</h2><button class="link-btn" data-id="reverse">Reverse</button></div>
    <div class="chart-row"><select data-id="a" aria-label="Start hub"></select>→<select data-id="b" aria-label="End hub"></select></div>
    <div class="chart-row geo-length"><div><strong data-id="length"></strong> kly</div><span data-id="hops"></span></div>
    ${slider("Max jump","jump",8,36,.5)}
  </section>
  <section data-id="layers">
    <div class="chart-title"><h2>Galaxy layers</h2><span data-id="count"></span></div>
    ${checks([["Hubs","relays",true],["Names","labels",true],["Lanes","lanes",true],["Route","route",true],["Sectors","regions",false],["Grid","rings",false],["Gas and dust","gas",true],["Spectral tint","spectral",true]])}
  </section>
  <section data-id="worlds" hidden>
    <div class="chart-title"><h2>Planet</h2><span data-id="moons"></span></div>
    <select data-id="planet" aria-label="Choose planet"></select>
    ${table([["Orbit radius","au"],["Period","period"],["Temperature","temp"],["Radius","size"],["Eccentricity","ecc"]])}
  </section>
  <section data-id="time" hidden>
    <div class="chart-title"><h2>Orbital model</h2><span data-id="epoch"></span></div>
    ${checks([["Compress AU","compress",true],["Planet IDs","names",true],["Temperate zone","zone",true]])}
    ${slider("Time","years",0,20,.01)}
    <p class="hint">Bodies are enlarged symbols. Orbits follow the generated periods and eccentricities.</p>
  </section>
  <section>
    <div class="chart-title"><h2>View</h2><button class="link-btn" data-id="clear">Hide overlays</button></div>
    ${slider("Inclination","pitch",9,90)}
    ${slider("Rotation","yaw",-180,180)}
  </section>`;
const plot=`<div class="chart-title"><h2 data-id="plan"></h2><span data-id="plotDetail"></span></div>
  <canvas data-id="plot" aria-label="Select a route stop or planet. Use arrow keys to step through the list." tabindex="0"></canvas>`;
const options=(select,items)=>{
  select.replaceChildren(...items.map((name,i)=>new Option(name,String(i))));
};

export class Galaxy extends Chart {
  constructor(wasm){
    super(wasm,{id:"galaxy",title:"Galaxy",plate,panel,plot,
      description:"Generated spiral galaxy. Drag to rotate or Shift-drag to pan. Scroll to zoom. Select a star or hub to inspect. Use arrow keys to orbit.",
      help:"Drag to orbit · Shift-drag to pan · Scroll to zoom · Select a star to inspect",
      credit:"Simulated sky · bm_map_galaxy"});
  }
  async load(){
    const r=await fetch("atlas_galaxy.wasm");
    if(!r.ok)throw Error("Galaxy module unavailable.");
    this.core=(await WebAssembly.instantiate(await r.arrayBuffer())).instance.exports;
    this.disc=new Disc(this.el.base,()=>this.invalidate(),new URLSearchParams(location.search).get("renderer")==="canvas");
    this.events();this.generate(1337);
  }
  generate(seed){
    this.catalog=stellarCatalog(this.core,seed);
    this.territories=voronoi(this.catalog.cells);this.disc.upload(this.catalog);
    this.el.seed.value=seed;
    const ids=this.catalog.hubs.map(h=>h.name);
    for(const field of ["hub","a","b"])options(this.el[field],ids);
    this.reset();
  }
  reset(){
    if(!this.catalog)return;
    Object.assign(this,{limit:21,startId:20,endId:29,system:false,target:null,hot:null});
    for(const field of Object.values(this.el))if(field.type==="checkbox")field.checked=field.defaultChecked;
    this.choose(this.catalog.hubs[this.startId]);this.plan();this.switch(false);
  }
  fit(){
    this.interrupt();this.angle=this.system?-18:10;this.pitch=this.system?49:31;
    this.pan=[0,0];this.scale=this.system?1.02:1.06;
    this.invalidate();
  }
  switch(inside){
    this.system=inside;this.target=null;this.hot=null;
    for(const id of ["planner","layers","assign","pickRoute","base","clear"])this.el[id].hidden=inside;
    for(const id of ["worlds","time"])this.el[id].hidden=!inside;
    this.select("galaxy",!inside);this.select("system",inside);
    this.fit();this.update();
  }
  plan(){
    const {hubs}=this.catalog;
    this.route=lanes(this.core,hubs,this.startId,this.endId,this.limit);
    const {length,hops,links}=this.route;
    this.text("length",length==null?"—":number(length,2));
    this.text("hops",hops.length?(hops.length-1)+(hops.length===2?" jump":" jumps"):"Out of range");
    this.el.a.value=this.startId;this.el.b.value=this.endId;
    this.range("jump",this.limit," kly",1);this.text("count",links.length+" lanes");
    this.update();
  }
  choose(hub,index=hub?.index){
    this.hub=hub;this.sys=system(this.core,this.catalog,index);
    const {sys,el}=this;
    this.planet=0;this.elapsed=0;
    if(el.hub.length>this.catalog.hubs.length)el.hub.remove(el.hub.length-1);
    if(!hub)el.hub.add(new Option("Star "+index,"other"));
    el.hub.value=hub?hub.id:"other";el.from.disabled=el.to.disabled=!hub;
    this.text("type",sys.spectral+" · "+number(sys.temp)+" K");
    this.text("sector",sys.sector);
    this.text("direction",number(sys.lon,1)+"°  "+number(sys.lat,1)+"°");
    this.text("radius",number(sys.distance,2)+" kly");
    options(el.planet,sys.planets.map((p,i)=>number(i+1)+"  ·  "+p.type+(p.rings?"  ·  rings":"")));
    this.readPlanet();this.update();
  }
  readPlanet(){
    const p=this.sys.planets[this.planet];
    this.el.planet.value=this.planet;
    this.text("au",number(p.au,3)+" AU");
    this.text("period",number(p.period,2)+" yr");
    this.text("temp",number(p.temperature)+" K");
    this.text("size",number(p.radius,2)+" × Earth");
    this.text("moons",p.moons+(p.moons===1?" moon":" moons"));
    this.text("ecc",number(p.eccentricity,3));this.invalidate();
  }
  update(){
    this.text("heading",this.system?this.hub?.name??"Star "+this.sys.index:"Spiral galaxy");
    this.text("subhead",this.system?this.sys.spectral+" · "+number(this.sys.temp)+" K":number(this.catalog.count)+" stars · Simulated");
    this.text("plan",this.system?"Planetary system":"Jump sequence");
    this.text("plotDetail",this.system?this.sys.planets.length+" bodies":"A* · Cumulative kly");
    this.text("pickRoute",this.target==="start"?"Choose start":this.target==="end"?"Choose end":"Pick route");
    this.select("pickRoute",!!this.target);
    this.text("spin",this.play?"Pause":this.system?"Run orbits":"Rotate");
    this.select("spin",!!this.play);
    this.text("clear",this.el.route.checked||this.el.relays.checked||this.el.lanes.checked?"Hide overlays":"Show overlays");
    this.invalidate();
  }
  events(){
    const el=this.el;
    el.generate.onsubmit=e=>{e.preventDefault();this.generate(+el.seed.value);};
    el.random.onclick=()=>this.generate(Math.floor(Math.random()*4294967294)+1);
    el.hub.onchange=()=>{this.choose(this.catalog.hubs[+el.hub.value]);};
    el.planet.onchange=()=>{this.planet=+el.planet.value;this.readPlanet();};
    el.a.onchange=()=>{this.startId=+el.a.value;this.plan();};
    el.b.onchange=()=>{this.endId=+el.b.value;this.plan();};
    el.from.onclick=()=>{this.startId=this.hub.id;this.plan();};
    el.to.onclick=()=>{this.endId=this.hub.id;this.plan();};
    el.reverse.onclick=()=>{[this.startId,this.endId]=[this.endId,this.startId];this.plan();};
    el.jump.oninput=()=>{this.limit=+el.jump.value;this.plan();};
    el.system.onclick=()=>this.switch(true);el.galaxy.onclick=()=>this.switch(false);
    el.years.oninput=()=>{this.interrupt();this.elapsed=+el.years.value;this.invalidate();};
    el.pitch.oninput=()=>{this.pitch=+el.pitch.value;this.invalidate();};
    el.yaw.oninput=()=>{this.interrupt();this.angle=+el.yaw.value;this.invalidate();};
    el.spin.onclick=()=>{this.play=!this.play;this.last=performance.now();this.update();};
    el.face.onclick=()=>{this.fit();this.pitch=90;};
    el.pickRoute.onclick=()=>{
      this.target=this.target?null:"start";el.relays.checked=el.route.checked=true;
      this.update();
    };
    el.clear.onclick=()=>{
      const show=!(el.route.checked||el.relays.checked||el.lanes.checked);
      for(const field of ["relays","lanes","route","labels"])el[field].checked=show;
      if(!show){el.regions.checked=el.rings.checked=false;this.target=null;}
      this.update();
    };
    for(const field of Object.values(el))if(field.type==="checkbox")field.onchange=()=>this.update();
    const at=e=>{
      const x=e.clientX-el.plot.getBoundingClientRect().left;
      return this.stations?.reduce((a,b)=>!a||Math.abs(x-b.x)<Math.abs(x-a.x)?b:a,null)?.i;
    };
    el.plot.onclick=e=>{
      const i=at(e);
      if(i==null)return;
      if(this.system){this.planet=i;this.readPlanet();}
      else this.choose(this.catalog.hubs[i]);
    };
    el.plot.onpointermove=e=>{if(!this.system)this.highlight(at(e));};
    el.plot.onpointerleave=()=>this.highlight(null);
    el.plot.onkeydown=e=>{
      if(!this.stations?.length||!["ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();
      const index=this.stations.findIndex(p=>p.i===(this.system?this.planet:this.hub?.id));
      const next=this.stations[clamp(index+(e.key==="ArrowLeft"?-1:1),0,this.stations.length-1)].i;
      if(this.system){this.planet=next;this.readPlanet();}
      else this.choose(this.catalog.hubs[next]);
    };
  }
  interrupt(){
    if(this.play){this.play=false;this.update();}
  }
  key(e){
    if(e.key==="Escape"){if(this.system)this.switch(false);this.target=null;this.update();return true;}
    if(e.key==="Enter"){this.switch(!this.system);return true;}
    if(!e.key.startsWith("Arrow"))return false;
    this.drag(e.key==="ArrowLeft"?-24:e.key==="ArrowRight"?24:0,e.key==="ArrowUp"?-24:e.key==="ArrowDown"?24:0,null,e);
    return true;
  }
  drag(dx,dy,_,e,pinch){
    if(e.shiftKey||pinch){this.pan[0]+=dx;this.pan[1]+=dy;}
    else{
      this.angle=((this.angle+dx*.32+540)%360+360)%360-180;
      this.pitch=clamp(this.pitch-dy*.24,9,90);
    }
    this.invalidate();
  }
  zoom(k,x=this.view?.w/2,y=this.view?.h/2){
    if(!this.view)return;
    const next=clamp(this.scale*k,.45,15);
    this.pan[0]+=(x-this.view.cx)*(1-next/this.scale);
    this.pan[1]+=(y-this.view.cy)*(1-next/this.scale);
    this.scale=next;this.invalidate();
  }
  hit(x,y){
    return this.pickList?.find(({x:u,y:v,box:b})=>Math.hypot(u-x,v-y)<(this.system?21:12)||
      (b&&x>=b[0]&&x<=b[0]+b[2]&&y>=b[1]&&y<=b[1]+20));
  }
  highlight(i){
    if(this.hot!==i){this.hot=i;this.invalidate();}
  }
  hover(x,y){if(!this.system)this.highlight(this.hit(x,y)?.i);}
  leave(){this.highlight(null);}
  pick(x,y){
    const item=this.hit(x,y);
    if(this.system){if(item){this.planet=item.i;this.readPlanet();}return;}
    if(item){
      if(this.target){
        if(this.target==="start"){this.startId=item.i;this.target="end";}
        else{this.endId=item.i;this.target=null;}
        this.plan();
      }
      this.choose(this.catalog.hubs[item.i]);return;
    }
    if(this.target||!this.view)return;
    // One full scan on click. Never do this work on pointer move.
    const {stars,count}=this.catalog;
    let best=11*11,found=null;
    for(let i=0;i<count;i++){
      const k=i*6,[sx,sy]=this.view.project([stars[k],stars[k+1],stars[k+2]]);
      const r=(x-sx)**2+(y-sy)**2;
      if(r<best){best=r;found=i;}
    }
    if(found!=null)this.choose(null,found);
  }
  draw(now){
    if(this.play){
      const dt=clamp(now-this.last,0,65)/1000;this.last=now;
      if(this.system)this.elapsed=(this.elapsed+dt*.2)%20;
      else this.angle=(this.angle+dt*6+540)%360-180;
      this.invalidate();
    }
    const {w,h,c}=context(this.canvas);
    this.view=camera(w,h,this.angle,this.pitch,this.scale,this.pan);
    this.range("pitch",this.pitch,"°");this.range("yaw",this.angle,"°");
    if(this.system){
      this.range("years",this.elapsed," yr",2);
      this.text("epoch",number(this.elapsed*365.25)+" d");
      orbitalOverlay(this,c,this.view);
    }else{
      this.disc.draw(this.view,this.el.gas.checked,this.el.spectral.checked,this.play);
      discOverlay(this,c,this.view);
    }
    flightPlan(this);
  }
  files(){
    return [
      ["Current view","PNG",()=>this.image(this.system?"system":"galaxy","Generated model · Seed "+this.catalog.seed+" · "+this.el.heading.textContent)],
      ["Jump sequence","CSV",()=>{
        const rows=this.route.legs.map(({hub,distance,total})=>[hub.id,hub.name,...hub.xyz,distance,total].join(","));
        download("galaxy-route.csv",["id,name,x_kly,y_kly,z_kly,leg_kly,total_kly",...rows].join("\r\n")+"\r\n","text/csv");
      },!this.route.legs.length],
      ["Selected system","JSON",()=>download("star-system.json",JSON.stringify({seed:this.catalog.seed,...this.sys},null,2),"application/json")],
      ["Relay network","JSON",()=>download("relays.json",JSON.stringify({seed:this.catalog.seed,unit:"kly",limit:this.limit,
        hubs:this.catalog.hubs,links:this.route.links,route:this.route.hops}),"application/json")]
    ];
  }
  snapshot(){
    return {view:"galaxy",ready:this.ready,...(this.ready&&{
      seed:this.catalog.seed,stars:this.catalog.count,hub:this.hub?.id??null,star:this.sys.index,system:this.system,
      pitch:this.pitch,yaw:this.angle,scale:this.scale,planets:this.sys.planets.length,planet:this.planet,
      limit:this.limit,route:this.route.hops,distance:this.route.length,links:this.route.links.length
    })};
  }
}
