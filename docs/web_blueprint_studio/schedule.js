import {code,local,sheet} from "./geometry.js";
import {catalogue,optics,disciplines,fixture,tags,nextTag,checkFixture,angle} from "./fixtures.js";
import {basename} from "./linework.js";
import {pack} from "./project.js";
import {download} from "../web_map_studio/atlas.js";
import {detail,thumbnail} from "./hardware.js";
import {icon} from "./icons.js";

const fixed=x=>Number(x.toFixed(4));
const itemAngle=(f,turn)=>angle(turn-Math.atan2(f.reg.axis[1],f.reg.axis[0])*180/Math.PI);
function element(tag,text){
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  return e;
}
export function directory(scene){
  return scene.parts.flatMap((g,i)=>g.devices.map(d=>({i,d,level:scene.doc.levels[i]})));
}
export function schedule(host){
  const {$,state,scene}=host;
  const query=$("search").value.trim().toLowerCase().split(/\s+/);
  const rows=directory(scene).filter(({d:{type,item},i,level})=>{
    if($("scope").value==="level"&&i!==scene.doc.active)return false;
    if(state.group&&type.group!==state.group)return false;
    const label=[item.tag,type.name,item.zone,level.name,code(i),disciplines[type.group].name].join(" ").toLowerCase();
    return query.every(q=>label.includes(q));
  });
  $("quantity").textContent=rows.length+(rows.length===1?" placement":" placements");
  const list=$("list"),frag=document.createDocumentFragment();
  if(!rows.length)frag.append(element("p","No matches. Try all levels, clear the search or use Place to add a device."));
  for(const {i,d} of rows){
    const b=element("button"),key=element("i"),id=element("span",d.item.tag);
    b.className="fac-item";b.title=d.item.tag+" · "+(d.item.zone||d.type.name);
    key.style.color=id.style.color=d.type.color;
    b.setAttribute("aria-pressed",String(state.active===d.item.tag));
    b.dataset.tag=d.item.tag;
    b.append(key,id,element("strong",d.type.name),element("span",code(i)));
    b.onclick=()=>host.choose(d.item.tag);
    frag.append(b);
  }
  list.replaceChildren(frag);
}
export function inspect(host){
  const {$,scene,chosen:d,state}=host,info=$("inspector");
  info.replaceChildren();if(!d)return;
  const {item,type,anchor:[x,y,z]}=d;
  const card=element("div");card.className="fac-card";
  const tag=element("div",item.tag);tag.className="fac-tag";tag.style.color=type.color;
  const name=element("h3",type.name);
  const location=element("p",[code(scene.doc.active),scene.floor.name,item.zone].filter(Boolean).join("   /   "));
  const meta=element("dl");meta.className="fac-meta";
  const fields=[["Grid X",x],["Grid Y",y],["Mount",item.mount],["Elevation",z]];
  for(const [title,val] of fields){
    const row=element("div");
    row.append(element("dt",title),element("dd",fixed(val)+" m"));meta.append(row);
  }
  const header=element("div"),title=element("div"),open=element("button");
  header.className="fac-chip";
  open.id="fac-inspect";open.title="Inspect in 3D";open.setAttribute("aria-label","Inspect "+item.tag+" in 3D");
  open.append(thumbnail(scene,d),element("span","Detail ↗"));
  open.onclick=()=>detail(host,()=>form(host,d));
  title.append(tag,name,location);header.append(title,open);
  card.append(header,meta);
  if(!scene.floor.visible||!state.systems.has(type.group))card.append(element("p","Hidden in the site. Show the layer to inspect it in 3D."));
  const buttons=element("div");buttons.className="row";
  for(const [label,glyph,action] of [["Locate","locate",()=>{host.locate();host.sync();$("map").scrollIntoView({block:"nearest"});}],
      ["Move","select",()=>host.place(item,scene.floor.fixtures.indexOf(item))],["Edit","pencil",()=>form(host,d)]]){
    const b=element("button",label);b.id="fac-"+label.toLowerCase();b.prepend(icon(glyph));b.onclick=action;buttons.append(b);
  }
  card.append(buttons);
  if(optics.has(item.kind)){
    const b=element("button","Lens preview");b.id="fac-lens";b.className="choice";
    b.append(element("span",item.fov+"° · "+item.tilt+"° tilt"));
    b.onclick=async()=>{
      try{
        const {lens}=await import("./lens.js");
        if(host.visible&&host.chosen===d)lens(host);
      }catch(e){host.fail(e.message);}
    };
    card.append(b);
  }
  info.append(card);
}

export function form(host,existing=null){
  const {$,scene,state}=host,{floor,doc}=scene;
  if(!floor.calibrated){host.fail("Set the scale on this sheet before placing devices.");return;}
  const original=existing?.item,index=original?floor.fixtures.indexOf(original):floor.fixtures?.length??0;
  host.modal(original?"Edit placement":"Place a device or door",`<form id="fac-form">
    <label>Type<select id="fac-kind"></select></label>
    <div class="pair">
      <label>Tag<input required maxlength="40" id="fac-tag"></label>
      <label>Room or zone<input maxlength="80" id="fac-zone"></label>
    </div>
    <div id="fac-coords" class="pair">
      <label>Grid X (m)<input type="number" step="any" id="fac-x"></label>
      <label>Grid Y (m)<input type="number" step="any" id="fac-y"></label>
    </div>
    <div class="pair">
      <label>Height above floor (m)<input type="number" step="any" min="0" max="1000" required id="fac-mount"></label>
      <label>Rotation from +X (°)<input type="number" step="any" min="-360" max="360" required id="fac-turn"></label>
    </div>
    <div id="fac-door" hidden>
      <div class="pair">
        <label>Width (m)<input type="number" step="any" min=".35" max="18" id="fac-door-w"></label>
        <label>Door height (m)<input type="number" step="any" min=".45" max="12" id="fac-rise"></label>
      </div>
      <label>Open (%)<input id="fac-opening" type="number" min="0" max="100" step="any"></label>
    </div>
    <p id="fac-explain"></p>
    <div class="row"><button type="button" class="delete" id="fac-remove">Delete</button>
      <button type="button" id="fac-copy">Copy to plan</button>
      <button class="primary" id="fac-apply" type="submit">Pick on plan</button></div>
  </form>`);
  const kind=$("kind"),seen=tags(doc);
  for(const [g,group] of Object.entries(disciplines)){
    const opt=element("optgroup");opt.label=group.name;
    for(const t of catalogue.values())if(t.group===g)opt.append(new Option(t.name,t.kind));
    kind.append(opt);
  }
  kind.value=original?.kind??([...catalogue.values()].find(t=>t.group===state.group)?.kind||"camera");
  const defaults=item=>{
    const def=item??fixture(kind.value,nextTag(new Set(seen),kind.value),[0,0]);
    if(!original)$("tag").value=def.tag;
    $("mount").value=item?item.mount:Math.min(def.mount,Math.max(0,floor.height-.12));
    $("door").hidden=!def.width;
    for(const [id,key] of [["door-w","width"],["rise","rise"],["opening","opening"]]){
      $(id).disabled=!def.width;$(id).required=!!def.width;$(id).value=def[key]??"";
    }
    $("explain").textContent=code(doc.active)+" · "+floor.name+". "+
      (def.width?"Pick the centre of the opening. The door rotates with the wall direction. Leave a gap in the wall. ":"Positive angles turn counterclockwise in plan. ")+
      (original?"The sheet holds this position through registration changes.":"Hold Alt while placing to bypass snap.");
  };
  if(original){
    $("tag").value=original.tag;$("zone").value=original.zone;
    const [x,y]=local(floor.reg,original.point);
    $("x").value=fixed(x);$("y").value=fixed(y);
    $("x").required=$("y").required=true;
    $("apply").textContent="Apply";
  }
  $("coords").hidden=$("remove").hidden=$("copy").hidden=!original;
  $("turn").value=original?fixed(itemAngle(floor,original.turn)):0;
  defaults(original);
  kind.onchange=()=>defaults(original?.kind===kind.value?original:null);
  $("remove").onclick=()=>{if(host.commit(()=>scene.changeFixture(index,null)))$("dialog").close();};
  function save(copy){
    if(!$("form").reportValidity())return;
    try{
      const tag=copy?nextTag(seen,kind.value):$("tag").value.trim();
      if(tag.toUpperCase()!==original?.tag.toUpperCase()&&!copy&&seen.has(tag.toUpperCase()))throw Error("Choose a unique tag.");
      const coords=[$("x").valueAsNumber,$("y").valueAsNumber];
      const keep=original&&local(floor.reg,original.point).every((p,i)=>coords[i]===fixed(p));
      const point=original&&!keep?sheet(floor.reg,coords):original?.point??[0,0];
      const rotation=$("turn").valueAsNumber;
      const turn=original&&fixed(itemAngle(floor,original.turn))===rotation?original.turn:
        angle(rotation+Math.atan2(floor.reg.axis[1],floor.reg.axis[0])*180/Math.PI);
      const item=fixture(kind.value,tag,point,turn,$("zone").value.trim());
      item.mount=$("mount").valueAsNumber;
      if(optics.has(item.kind)&&item.kind===original?.kind)Object.assign(item,{pan:original.pan,tilt:original.tilt,fov:original.fov});
      if(item.width){
        item.width=$("door-w").valueAsNumber;item.rise=$("rise").valueAsNumber;
        item.opening=$("opening").valueAsNumber;
      }
      checkFixture(item);
      state.systems.add(catalogue.get(kind.value).group);
      if(copy||!original)host.place(item,floor.fixtures?.length??0);
      else if(host.commit(()=>scene.changeFixture(index,item),tag)){
        $("dialog").close();host.resetFilter();host.choose(tag);
      }
    }catch(e){host.fail(e.message);}
  }
  $("copy").onclick=()=>save(true);
  $("form").onsubmit=e=>{e.preventDefault();save(false);};
}

const csv=value=>typeof value==="number"?String(value):'"'+String(value).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
export function scheduleCSV(scene){
  const rows=[["tag","kind","system","level","floor","zone","x_m","y_m","z_m","mount_m","rotation_deg","width_m","rise_m","open_percent","calibrated","pan_deg","tilt_deg","hfov_deg"]];
  for(const {i,d:{item,type,anchor},level} of directory(scene)){
    rows.push([item.tag,item.kind,disciplines[type.group].name,code(i),level.name,item.zone,
      ...anchor.map(fixed),item.mount,fixed(itemAngle(level,item.turn)),item.width??"",item.rise??"",item.opening??"",level.calibrated?"yes":"no",item.pan??"",item.tilt??"",item.fov??""]);
  }
  return rows.map(row=>row.map(csv).join(",")).join("\r\n")+"\r\n";
}
export function deviceFeatures(scene){
  const rows=directory(scene);
  const pos=scene.doc.site;
  if(!pos||rows.some(({level})=>!level.calibrated))throw Error("Register this site and calibrate each device level first.");
  const points=scene.kernel.locate(Float64Array.from(rows.flatMap(({d})=>d.anchor)),pos);
  return {type:"FeatureCollection",features:rows.map(({i,d:{item,type,anchor},level},j)=>({
    type:"Feature",geometry:{type:"Point",coordinates:Array.from(points.slice(3*j,3*j+(pos.height==null?2:3)))},
    properties:{name:item.tag,system:type.group,kind:item.kind,zone:item.zone,level:code(i),floor:level.name,
      mount_m:item.mount,local_z_m:anchor[2],grid_rotation_deg:itemAngle(level,item.turn),
      example_placement:pos.sample,width_m:item.width,rise_m:item.rise,open_percent:item.opening,
      pan_deg:item.pan,tilt_deg:item.tilt,hfov_deg:item.fov}
  }))};
}
export function outputs(host){
  const {$,scene}=host,name=basename(scene.doc),pos=scene.doc.site;
  host.modal("Export site",`<button class="choice primary" id="fac-project">Save project<span>JSON · All levels</span></button>
    <p>Includes device tags, geometry and embedded sheets. Local survey data stays separate.</p>
    <div class="row"><button id="fac-csv">Device CSV</button><button id="fac-geo">Device GeoJSON</button></div>
    <p id="fac-geo-hint"></p>
    <button class="choice" id="fac-plot">Drawing set<span>A1 · SVG · Print / PDF</span></button>
    <button class="choice" id="fac-snapshot">Site view PNG<span>4K · Current view</span></button>
    <button class="choice" id="fac-cad">Drawing exports<span>SVG · DXF · OBJ</span></button>`);
  $("geo").disabled=!pos;
  $("geo-hint").textContent=!pos?"Place the project on a map to export GeoJSON.":"All placements, including hidden levels. "+(pos.height===null?"2D WGS 84 with local height properties.":"3D WGS 84 with ellipsoid heights.");
  const save=(id,suffix,type,read)=>{$(id).onclick=async()=>{
    $(id).disabled=true;
    try{const file=await read();download(name+suffix,file,type);$("dialog").close();}
    catch(e){host.fail(e.message);}
    finally{if($(id))$(id).disabled=false;}
  };};
  save("project",".blueprint.json","application/json",()=>pack(scene.doc));
  save("csv","-devices.csv","text/csv",()=>scheduleCSV(scene));
  save("geo","-devices.geojson","application/geo+json",()=>JSON.stringify(deviceFeatures(scene)));
  save("snapshot","-site.png","image/png",()=>host.image());
  $("plot").onclick=async()=>{
    try{
      const {publish}=await import("./publish.js");
      await host.surveyReady;
      if($("dialog").open&&$("plot"))publish(host);
    }
    catch(e){host.fail(e.message);}
  };
  $("cad").onclick=()=>{$("dialog").close();host.close();host.ui.$("export").click();};
}
