// Placement origins use sheet coordinates. Dimensions, offsets and mount
// height are in metres, independent of the source drawing scale.
export const disciplines={
  opening:{name:"Doors",color:"#ffab72"},
  security:{name:"Security",color:"#ff8254"},
  smart:{name:"Building controls",color:"#87dba9"},
  network:{name:"Network",color:"#b9acff"},
  sensor:{name:"IoT sensors",color:"#62ddf1"},
  safety:{name:"Life safety",color:"#f5cc6c"}
};
const types=[
  ["opening","door","D","Swing door",0,1.05,2.2],
  ["opening","double","DD","Double door",0,2.1,2.35],
  ["opening","slide","SD","Sliding door",0,1.6,2.25],
  ["opening","shutter","OH","Rolling shutter",0,4.8,4.15],
  ["security","camera","CAM","Directional camera",3.35],
  ["security","dome","PTZ","Dome camera",3.2],
  ["security","reader","AC","Access reader",1.15],
  ["security","contact","DC","Door contact",2.12],
  ["security","motion","PIR","Motion detector",2.65],
  ["security","intercom","IC","Video intercom",1.48],
  ["smart","light","LT","Dimmable luminaire",3.1],
  ["smart","thermostat","TC","Thermostat",1.48],
  ["smart","occupancy","OC","Occupancy sensor",3.04],
  ["smart","relay","RLY","Lighting controller",1.6],
  ["smart","blind","BL","Shade motor",2.8],
  ["network","wifi","AP","Wi-Fi access point",3.1],
  ["network","gateway","GW","IoT gateway",2.2],
  ["network","rack","IDF","Network cabinet",1.04],
  ["sensor","air","AQ","CO₂ and humidity",1.56],
  ["sensor","leak","LD","Leak sensor",.04],
  ["sensor","vibration","VB","Vibration sensor",.85],
  ["sensor","flow","FT","Flow meter",1.44],
  ["sensor","meter","EM","Power meter",1.55],
  ["sensor","weather","WX","Weather station",2.4],
  ["safety","smoke","SDT","Smoke detector",3.22],
  ["safety","sounder","AV","Alarm sounder",2.48],
  ["safety","exit","EX","Exit sign",2.51],
  ["safety","beacon","BC","Warning beacon",2.9]
];
export const catalogue=new Map(types.map(([group,kind,prefix,name,z,width,rise])=>[
  kind,{group,kind,prefix,name,z,width,rise,color:disciplines[group].color}
]));
export const maxFixtures=2000;
export const angle=a=>((a%360)+360)%360;
// The optical centre is measured from the symbol pivot. The values are
// illustrative mounting dimensions in metres and angles in degrees.
export const optics=new Map([
  ["camera",{tilt:-14,fov:78,offset:.189,pivot:0}],
  ["dome",{tilt:-27,fov:96,offset:.080,pivot:-.038}]
]);
export function fixture(kind,tag,point,turn=0,zone=""){
  const type=catalogue.get(kind);
  if(!type)throw Error("Choose a device or door.");
  const item={kind,tag,point,turn:angle(turn),zone,mount:type.z};
  const spec=optics.get(kind);
  if(spec)Object.assign(item,{pan:0,tilt:spec.tilt,fov:spec.fov});
  if(type.width)Object.assign(item,{width:type.width,rise:type.rise,opening:kind==="shutter"?35:kind==="slide"?60:80});
  return item;
}
export function checkFixture(x){
  const bounded=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
  if(!x||!catalogue.has(x.kind)||!Array.isArray(x.point)||x.point.length!==2||
      !x.point.every(v=>bounded(v,-1e13,1e13))||!bounded(x.turn,0,360)||!bounded(x.mount,0,1000))
    throw Error("Check the device, sheet position, angle and mounting height.");
  if(typeof x.tag!=="string"||!/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$/.test(x.tag)||x.tag.trim()!==x.tag)
    throw Error("Use a tag of 1–40 characters starting with a letter or digit. Spaces and . _ / - are allowed.");
  if(typeof x.zone!=="string"||x.zone.length>80||/[\u0000-\u001f]/.test(x.zone))
    throw Error("Use a room name up to 80 characters on one line.");
  const item=fixture(x.kind,x.tag,x.point.slice(),x.turn,x.zone);
  item.mount=x.mount;
  if(optics.has(x.kind)){
    if(x.pan!==undefined)item.pan=x.pan;
    if(x.tilt!==undefined)item.tilt=x.tilt;
    if(x.fov!==undefined)item.fov=x.fov;
    if(!bounded(item.pan,-180,180)||!bounded(item.tilt,-85,85)||!bounded(item.fov,20,130))
      throw Error("Check the camera pan, tilt and horizontal field of view.");
  }
  if(item.width){
    if(!bounded(x.width,.35,18)||!bounded(x.rise,.45,12)||!bounded(x.opening,0,100))
      throw Error("Check the door dimensions and opening percentage.");
    Object.assign(item,{width:x.width,rise:x.rise,opening:x.opening});
  }
  return item;
}
export function tags(doc){
  const seen=new Set();
  for(const f of doc.levels)for(const item of f.fixtures||[]){
    const id=item.tag.toUpperCase();
    if(seen.has(id))throw Error("Device tag "+item.tag+" is already in use.");
    seen.add(id);
    if(seen.size>maxFixtures)throw Error("Use up to "+maxFixtures+" devices and doors per project.");
  }
  return seen;
}
export function nextTag(seen,kind){
  const base=catalogue.get(kind).prefix+"-";
  let i=1;
  while(seen.has(base+String(i).padStart(3,"0")))i++;
  const id=base+String(i).padStart(3,"0");
  seen.add(id);
  return id;
}

// The axes are in project coordinates. The rectangular guide is a geometric
// cross-section of a 16:9 pinhole frustum. Its distance is a drawing choice.
export function opticalAxis(d,dir=d.aim,tilt=d.item.tilt){
  const {pivot,offset}=optics.get(d.item.kind);
  const az=Math.cos(dir),ay=Math.sin(dir),pitch=tilt*Math.PI/180;
  const c=Math.cos(pitch),s=Math.sin(pitch);
  const forward=[az*c,ay*c,s],right=[ay,-az,0],up=[-az*s,-ay*s,c];
  const origin=d.anchor.map((v,i)=>v+offset*forward[i]);
  origin[2]+=pivot;
  return {origin,forward,right,up,pitch,dir};
}
export function lensFrame(d,depth=4){
  const {origin,forward,right,up}=opticalAxis(d);
  const half=depth*Math.tan(d.item.fov*Math.PI/360);
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>
    origin.map((v,i)=>v+depth*forward[i]+half*(x*right[i]+y*up[i]*9/16)));
  return Float64Array.from(corners.flatMap((q,i)=>[...origin,...q,...q,...corners[(i+1)%4]]));
}
