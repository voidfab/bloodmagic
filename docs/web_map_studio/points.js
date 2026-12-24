import {GRID,pixel,heightAt} from "./survey.js";

const $=id=>document.getElementById(id);
const max=256;
const valid=(lon,lat)=>Number.isFinite(lon) && Number.isFinite(lat) &&
  Math.abs(lon)<=180 && Math.abs(lat)<=85.05112878;
const message=(text="",error=false)=>{
  $("point-message").textContent=text;
  $("point-message").toggleAttribute("data-error",error);
};
const clean=(s,n)=>typeof s==="string"?s.trim().slice(0,n):"";
const inFrame=([x,y])=>x>=0 && y>=0 && x<GRID.width && y<GRID.height;
const coords=p=>[p.lon,p.lat];
const key=p=>[p.lon.toFixed(9),p.lat.toFixed(9),p.name,p.note].join("\n");

export function pointFile(items) {
  const features=items.map(({lon,lat,name,note,z,datum})=>({
    type:"Feature",geometry:{type:"Point",coordinates:[lon,lat]},
    properties:{name,note,elevation_m:z,vertical_datum:datum},
  }));
  return JSON.stringify({type:"FeatureCollection",features},null,2);
}

// Accept RFC 7946 Point features only. The optional third ordinate is
// ellipsoidal height. Preserve it separately from named project heights.
export function readPoints(json) {
  const obj=JSON.parse(json);
  if(!obj || obj.crs)throw new Error("Use GeoJSON in WGS 84 without a custom CRS.");
  const rows=obj.type==="FeatureCollection"?obj.features:obj.type==="Feature"?[obj]:null;
  if(!Array.isArray(rows))throw new Error("Expected a GeoJSON Feature or FeatureCollection.");
  const items=[];
  for(const f of rows) {
    if(f?.geometry?.type!=="Point")continue;
    if(f.type!=="Feature" || f.crs || f.geometry.crs || !Array.isArray(f.geometry.coordinates))
      throw new Error("Expected WGS 84 Point features.");
    const [lon,lat,h]=f.geometry.coordinates;
    if(!valid(lon,lat))throw new Error("One or more points lie outside the display projection.");
    const p=f.properties||{};
    const name=clean(p.name,64)||"Point "+(items.length+1);
    const named=Number.isFinite(p.elevation_m);
    const z=named?p.elevation_m:Number.isFinite(h)?h:null;
    const datum=named?clean(p.vertical_datum,48)||"Datum unknown":z===null?null:"WGS 84 ellipsoid";
    items.push({lon,lat,name,note:clean(p.note??p.description,320),z,datum});
    if(items.length>max)throw new Error("Import at most "+max+" points at a time.");
  }
  if(!items.length)throw new Error("No point features in this file.");
  return items;
}

export class FieldPoints {
  constructor(survey,download){
    this.s=survey;
    this.items=[];
    this.serial=1;
    this.utm=false;
    const save=()=>download("field-points.geojson",pointFile(this.items),"application/geo+json");
    $("points-open").onclick=()=>this.open();
    $("point-form").onsubmit=e=>{e.preventDefault();this.submit(true);};
    $("point-go").onclick=()=>this.submit(false);
    $("point-format").onchange=()=>{
      try{
        const p=this.read();
        this.fill(p,$("point-format").value==="utm");
        message();
      }catch(e){
        $("point-format").value=this.utm?"utm":"degrees";
        message(e.message,true);
      }
    };
    $("save-points").onclick=save;
    $("download-points").onclick=()=>{save();$("export-dialog").close();};
    $("import-points").onclick=()=>$("points-file").click();
    $("points-file").onchange=async e=>{
      const file=e.target.files[0];
      e.target.value="";
      if(!file)return;
      try{
        if(file.size>2**21)throw new Error("Choose a GeoJSON file under 2 MiB.");
        const items=readPoints(await file.text());
        const added=this.add(items);
        message(`${added} added · ${items.length-added} already saved`);
      }catch(err){message(err instanceof SyntaxError?"Invalid JSON file.":err.message,true);}
    };
    $("point-undo").onclick=()=>{
      if(!this.removed)return;
      const {point,i}=this.removed;
      this.items.splice(i,0,point);
      this.removed=null;this.update();message();
    };
  }
  get count(){return this.items.length;}
  add(rows){
    const existing=new Set(this.items.map(key));
    const unique=[];
    for(const p of rows){
      if(existing.has(key(p)))continue;
      existing.add(key(p));unique.push(p);
    }
    if(this.count+unique.length>max)throw new Error(`This session can hold ${max} points. Export or remove points first.`);
    this.items.push(...unique);
    this.serial+=unique.length;
    this.removed=null;
    this.update();
    return unique.length;
  }
  open(){
    const p=this.s.point;
    if(!p){this.s.notify("Wait for the map to finish loading.");return;}
    this.s.cancelMeasure();
    this.fill(p,this.utm && !!this.s.proj.utm(p.lon,p.lat));
    $("point-name").value="";
    $("point-name").placeholder="P"+String(this.serial).padStart(2,"0");
    $("point-note").value="";
    message();this.update();
    $("points-dialog").showModal();
    $("point-name").focus();
  }
  fill(p,utm){
    if(utm){
      const grid=this.s.proj.utm(p.lon,p.lat);
      if(!grid)throw new Error("This coordinate is outside UTM coverage.");
      const [e,n,epsg]=grid;
      $("point-zone").value=epsg%100+(epsg>=32700?"S":"N");
      $("point-east").value=e.toFixed(3);$("point-north").value=n.toFixed(3);
    }else{
      $("point-lat").value=p.lat.toFixed(9);$("point-lon").value=p.lon.toFixed(9);
    }
    this.utm=utm;
    $("point-format").value=utm?"utm":"degrees";
    $("utm-entry").hidden=!utm;$("degree-entry").hidden=utm;
    for(const id of ["point-zone","point-east","point-north"])$(id).disabled=!utm;
    $("point-lat").disabled=$("point-lon").disabled=utm;
  }
  read(){
    if(this.utm) {
      const zone=/^([1-9]|[1-5]\d|60)([NS])$/i.exec($("point-zone").value.trim());
      if(!zone)throw new Error("Enter a zone from 1 to 60 followed by N or S.");
      const code=+zone[1]+(zone[2].toUpperCase()==="S"?32700:32600);
      const ll=this.s.proj.lonlat($("point-east").valueAsNumber,$("point-north").valueAsNumber,code);
      if(!ll)throw new Error("Check the easting, northing, zone and hemisphere.");
      return {lon:ll[0],lat:ll[1]};
    }
    const lon=$("point-lon").valueAsNumber,lat=$("point-lat").valueAsNumber;
    if(!valid(lon,lat))throw new Error("Enter a valid latitude and longitude within Web Mercator.");
    return {lon,lat};
  }
  submit(save){
    try{
      const p=this.read(),xy=pixel(...coords(p)),s=this.s;
      if(!inFrame(xy))throw new Error("Outside this survey. Choose a coordinate on the current map.");
      if(save){
        const z=s.photoOnly?null:s.native?s.native.sample(...xy):heightAt(s.grid,...xy);
        const name=$("point-name").value.trim()||$("point-name").placeholder;
        const note=$("point-note").value.trim();
        if(!this.add([{...p,name,note,z,datum:z===null?null:GRID.unit}]))throw new Error("This point is already saved.");
        s.notify(name+" saved");
      }
      this.show(p);
    }catch(err){message(err.message,true);}
  }
  show(p,end=-1){
    const s=this.s,xy=pixel(...coords(p)),v=s.camera;
    if(!inFrame(xy)){message("This point is outside the active map.",true);return;}
    if(end>=0){
      if(Math.hypot(xy[0]-s.ends[1-end][0],xy[1]-s.ends[1-end][1])<1){
        message("Keep the endpoints at least one pixel apart.",true);return;
      }
      s.ends[end]=xy;$("section").checked=true;
      s.controls();s.updateProfile();v.home(true);
    } else {
      [v.x,v.y]=xy;v.limit();
    }
    s.t=null;s.pinTo(xy);s.invalidate(true);
    $("points-dialog").close();
    $("field-overlay").focus({preventScroll:true});
    $("map-view").scrollIntoView({block:"nearest"});
  }
  update(){
    $("points-open").textContent=this.count?"Field points · "+this.count:"Field points";
    $("point-count").textContent=this.count;
    $("point-undo").hidden=!this.removed;
    $("save-points").disabled=this.count===0;
    const list=$("point-list");
    list.replaceChildren();
    for(const [i,p] of this.items.entries()){
      const article=document.createElement("article");
      const info=document.createElement("div"),buttons=document.createElement("div");
      const inside=inFrame(pixel(...coords(p)));
      const btn=(where,label,title,act,disabled=false)=>{
        const b=document.createElement("button");
        b.textContent=label;b.setAttribute("aria-label",title);b.title=title;
        b.disabled=disabled;b.onclick=act;where.append(b);return b;
      };
      btn(info,p.name,"Locate "+p.name,()=>this.show(p),!inside).className="point-name link-btn";
      const where=document.createElement("div");where.className="measurements";
      const elevation=p.z===null?"":" · "+p.z.toFixed(1)+" m "+p.datum;
      where.textContent=p.lat.toFixed(6)+", "+p.lon.toFixed(6)+elevation+(inside?"":" · Outside map");
      info.append(where);
      if(p.note){const note=document.createElement("small");note.textContent=p.note;info.append(note);}
      for(const [end,label] of ["A","B"].entries())
        btn(buttons,label,"Use "+p.name+" as "+label,()=>this.show(p,end),!inside);
      btn(buttons,"Remove","Remove "+p.name,()=>{
        this.removed={i,point:p};this.items.splice(i,1);this.update();message("Removed "+p.name);
      });
      article.append(info,buttons);list.append(article);
    }
    this.s.invalidate();
  }
  draw(c,v){
    if(!this.count)return;
    c.save();
    const occupied=[];
    c.font='11px "JetBrains Mono",monospace';c.textBaseline="middle";c.textAlign="left";
    for(const p of this.items){
      const xy=pixel(...coords(p));
      if(!inFrame(xy))continue;
      const [x,y]=v.screen(...xy);
      if(x<0 || y<0 || x>v.w || y>v.h)continue;
      c.lineWidth=2;c.strokeStyle="#061013";c.fillStyle="#92deeb";
      c.beginPath();c.moveTo(x,y-7);c.lineTo(x+7,y);c.lineTo(x,y+7);c.lineTo(x-7,y);c.closePath();
      c.fill();c.stroke();
      const text=p.name.length>22?p.name.slice(0,21)+"…":p.name;
      const w=Math.min(168,c.measureText(text).width)+10;
      const l=x+w+11>=v.w?x-w-11:x+11,top=y>35?y-27:y+10;
      if(occupied.some(([a,b,u])=>Math.abs(b-top)<21 && l<a+u+2 && l+w+2>a))continue;
      occupied.push([l,top,w]);
      c.fillStyle="#081116ed";c.fillRect(l,top,w,19);
      c.fillStyle="#b4eef4";c.fillText(text,l+5,top+9.5,w-10);
    }
    c.restore();
  }
}
