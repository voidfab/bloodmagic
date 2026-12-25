import {Playback} from "./playback.js";
import {Plan,item,names,importPlan} from "./planning.js";
import {WalkNetwork} from "./walk.js";
import {distance,surface,coords,segmentDistance} from "./sheet-paint.js";
import {download,number} from "./atlas.js";

export function startPlan(chart,source,archive){
  const network=archive.wasm&&archive.meta.bm_walk?new WalkNetwork(archive.wasm,archive.meta.bm_walk):null;
  const normal=chart.id==="streets"?"line":"area";
  let items=[item(normal,names[normal]+" 1")];
  if(source==="seattle"&&network){
    const labels=["Space Needle","Olympic Sculpture Park","Pike Place Market"];
    const points=labels.map(name=>{
      const p=archive.index.find(row=>row[0]===name);
      return network.point(network.snap(p.slice(2)));
    });
    items=[item("walk","Waterfront walk",points,[],labels)];
  }else if(source==="sound"){
    items=[
      item("area","Central Sound study",[
        [-122.571,47.703],[-122.431,47.737],[-122.366,47.653],[-122.383,47.572],[-122.49,47.526],[-122.55,47.591],
      ]),
      item("line","Cross-sound transect",[[-122.626,47.563],[-122.55,47.551],[-122.503,47.583],[-122.437,47.595],[-122.34,47.606]]),
    ];
  }
  return new Plan(chart.wasm,network,items);
}

export class PlanControls{
  constructor(c){
    this.chart=c;
    this.play=new Playback(c);
    const el=c.el;
    el.list.onchange=()=>{
      c.plan.active=+el.list.value;this.changed();this.frame();
    };
    el.rename.onclick=()=>{
      el.editName.hidden=false;el.name.value=c.plan.current.name;el.name.select();
    };
    el.cancelName.onclick=()=>{el.editName.hidden=true;};
    el.editName.onsubmit=e=>{
      e.preventDefault();
      const name=el.name.value.trim();
      if(name)this.apply(()=>c.plan.update({name}));
    };
    el.fitPlan.onclick=()=>this.frame();
    el.remove.onclick=()=>this.apply(()=>c.plan.remove());
    el.undo.onclick=()=>this.apply(()=>c.plan.undo());
    el.redo.onclick=()=>this.apply(()=>c.plan.undo(true));
    el.use.onclick=()=>{if(c.pin)this.append(c.pin.pos,c.pin.name);};
    el.inspect.onclick=()=>this.tool("inspect");
    el.edit.onclick=()=>this.tool("edit");
    for(const kind of Object.keys(names))el[kind].onclick=()=>{
      const label=names[kind]+" "+(c.plan.items.length+1);
      this.apply(()=>{
        if(c.plan.current&&!c.plan.current.points.length)c.plan.update(item(kind,label));
        else c.plan.add([item(kind,label)]);
      });
      this.tool("edit");
    };
    el.import.onclick=()=>el.geojson.click();
    el.geojson.onchange=async()=>{
      const f=el.geojson.files[0],plan=c.plan;
      el.geojson.value="";
      if(!f)return;
      try{
        if(f.size>4*1024*1024)throw Error("Choose a GeoJSON file up to 4 MiB.");
        const data=JSON.parse(await f.text());
        if(plan===c.plan)await this.readPlan(data);
      }catch(e){c.feedback(e.message);}
    };
    el.inspectTile.onclick=()=>{
      const pos=c.pin?.pos??c.cam.center;
      window.dispatchEvent(new CustomEvent("inspect-archive",{detail:{archive:c.archive,source:c.source,pos,zoom:c.cam.zoom}}));
    };
  }
  get plan(){return this.chart.plan;}
  async readPlan(data,fresh=false){
    const c=this.chart,items=importPlan(data,!!c.plan.network);
    const outside=items.some(s=>s.points.some(p=>!c.cam.contains(p)));
    if(outside){
      await c.open("world");
      if(c.source!=="world")return;
    }
    const dest=c.plan;
    if(fresh)dest.commit(items,0,false);
    else if(dest.items.length===1&&!dest.current.points.length)dest.commit(items,0);
    else dest.add(items);
    this.changed();this.tool("inspect");
    if(outside)c.feedback("Opened the worldwide basemap to fit the imported plan.");
    if(fresh&&data.properties?.example_placement)c.feedback("Example placement from Blueprint Studio.");
    if(fresh&&items.length===1&&items[0].kind==="pin")c.cam.set(items[0].points[0],18);
    else c.cam.fit(items.flatMap(s=>s.points),Math.min(112,c.cam.w*.24));
    c.invalidate();
  }
  tool(mode){
    const c=this.chart;
    c.tool=mode;
    c.select("inspect",mode==="inspect");c.select("edit",mode==="edit");
    if(mode==="edit")c.unpin();
    c.feedback("");this.help();c.invalidate();
  }
  help(){
    const c=this.chart,kind=c.plan.current?.kind;
    const basis=c.plan.stats?.basis;
    const note=kind==="walk"?" Walking sketch only. Access and closures may differ.":
      basis?" "+basis+".":kind==="line"?" Direct segments.":"";
    c.text("help",(!kind?"Add a feature to start.":c.tool==="inspect"?
      "Pick the map to inspect. Choose Draw to extend this feature.":
      "Click to add. Drag a vertex to move it. Shift-click near an edge to insert.")+note);
  }
  frame(){
    const c=this.chart;
    if(this.plan.stats?.path.length)c.cam.fit(this.plan.stats.path,76);
    c.invalidate();
  }
  apply(action,focus=-1){
    try{
      action();this.changed(focus);return true;
    }catch(e){this.chart.feedback(e.message);this.chart.invalidate();return false;}
  }
  changed(focus=-1){
    const c=this.chart,el=c.el,p=c.plan,s=p.current,m=p.stats;
    c.unpin();c.feedback("");c.focus=focus;c.baseDirty=true;
    el.editName.hidden=true;
    el.list.replaceChildren(...p.items.map((s,i)=>new Option(s.name,String(i))));
    if(!s)el.list.add(new Option("No features"));
    el.list.value=String(p.active);
    el.undo.disabled=!p.history.length;el.redo.disabled=!p.future.length;
    el.list.disabled=el.rename.disabled=el.remove.disabled=el.edit.disabled=!s;
    el.fitPlan.disabled=!m?.path.length;el.walk.hidden=!p.network;
    if(!s)c.tool="inspect";
    c.select("inspect",c.tool==="inspect");c.select("edit",c.tool==="edit");
    c.text("metricLabel",m?.area!=null?"Area":s?.kind==="pin"?"Position":s?.kind==="walk"?"Walking distance":"Distance");
    c.text("metric",!m||!s.points.length?"—":m.area!=null?surface(m.area):s.kind==="pin"?s.points[0][1].toFixed(5)+"°":distance(m.metres));
    c.text("statLabel",m?.area!=null?"Perimeter":s?.kind==="walk"?"Stops":s?.kind==="pin"?"Longitude":"Vertices");
    c.text("stat",!m?"—":m.area!=null?distance(m.metres):s.kind==="pin"?(s.points[0]?s.points[0][0].toFixed(5)+"°":"—"):number(s.points.length));
    this.play.load(s);this.pointList();this.help();c.invalidate();
  }
  pointList(){
    const c=this.chart,s=c.plan.current,list=c.el.points;
    list.replaceChildren();list.hidden=!s?.points.length;
    if(!s)return;
    const n=s.points.length,start=n>75?Math.max(0,Math.min(n-35,(c.focus>=0?c.focus:n)-15)):0;
    for(let i=start;i<Math.min(n,start+75);i++){
      const p=s.points[i],row=document.createElement("div"),target=document.createElement("button");
      const num=document.createElement("b"),point=document.createElement("span");
      num.textContent=String(i+1).padStart(2,"0");
      point.textContent=s.labels[i]||coords(p);
      target.title="Focus "+coords(p);target.append(num,point);
      target.onclick=()=>{
        c.focus=i;c.cam.set(p,c.cam.zoom);c.unpin();c.invalidate();this.pointList();
      };
      target.setAttribute("aria-pressed",String(i===c.focus));
      const erase=document.createElement("button");
      erase.textContent="×";erase.setAttribute("aria-label","Remove point "+(i+1));
      erase.onclick=()=>this.apply(()=>c.plan.erase(i));
      row.append(target,erase);list.append(row);
    }
    const active=list.querySelector('[aria-pressed="true"]');
    if(active)list.scrollTop=Math.max(0,active.offsetTop-list.clientHeight/2);
    if(n>75){
      const note=document.createElement("small");note.textContent="Select a vertex on the map to show nearby points.";list.append(note);
    }
  }
  append(p,name="",insert=false){
    const c=this.chart,s=c.plan.current;
    if(!s)return;
    let i=s.kind==="pin"?0:s.points.length;
    if(insert&&s.points.length>=2&&s.kind!=="pin"){
      let near=Infinity;
      for(let j=1;j<s.points.length+(s.kind==="area");j++){
        const d=segmentDistance(c.cam.screen(p),c.cam.screen(s.points[j-1]),c.cam.screen(s.points[j%s.points.length]));
        if(d<near){near=d;i=j;}
      }
    }
    this.apply(()=>this.plan.put(p,name,i),i);
  }
  nearest(x,y,limit=13){
    const c=this.chart,points=c.plan.current?.points;
    if(!points)return -1;
    let best=-1;
    for(let i=0;i<points.length;i++){
      const [a,b]=c.cam.screen(points[i]),d=Math.hypot(a-x,b-y);
      if(d<limit){best=i;limit=d;}
    }
    return best;
  }
  files(){
    const c=this.chart,plan=c.plan,empty=!plan.items.some(s=>s.points.length);
    const csv=()=>{
      const rows=["feature,vertex,longitude,latitude,leg_m,cumulative_m,attribution"];
      for(const [index,shape] of plan.items.entries()){
        let total=0,prev;
        const metrics=plan.result(shape);
        for(const [i,p] of metrics.path.entries()){
          const len=i?c.segment(prev,p):0;
          total+=len;prev=p;
          rows.push([index+1,i+1,...p,len.toFixed(3),total.toFixed(3),JSON.stringify(c.credit.replace(/"/g,"'"))].join(","));
        }
      }
      download(c.id+"-vertices.csv",rows.join("\r\n")+"\r\n","text/csv");
    };
    return [
      ["All features","GeoJSON",()=>download(c.id+".geojson",JSON.stringify(plan.geojson(c.credit),null,2),"application/geo+json"),empty],
      ["Path vertices","CSV",csv,empty],
    ];
  }
}
