import {geometry} from "../web_blueprint_studio/geometry.js";
import {station} from "../web_blueprint_studio/station.js";
import {Stream} from "./geometry.js";

// The Blueprint studio owns all building linework, storey heights, mounts
// and symbols. Keep source +Y north and convert to screen south once.
const span=70;
const point=(x,y,z)=>[(x-30)/span,(16-y)/span,(z-8)/span];
const tagOf=d=>d.item.tag;
export const pitchStep=.165;

export async function campus(kernelHandle,signal){
  const response=await fetch(new URL("../web_blueprint_studio/atlas_plans.wasm",import.meta.url),{signal});
  if(!response.ok)throw Error("Could not load the Blueprint geometry module.");
  const kernel=geometry((await WebAssembly.instantiate(await response.arrayBuffer(),{})).instance.exports);
  signal?.throwIfAborted();
  return assembly(station(),kernel);
}

export function assembly(doc,kernel){
  const groups=[],devices=[],floors=[];
  let count=0;
  for(const [floor,f] of doc.levels.entries()){
    const {xyz,owners,edges,structure,devices:mounted,paths,bounds}=kernel.lift(f);
    count+=edges;
    const skin=new Stream(),joints=new Stream(),sensors=new Stream(),nodes=new Stream(),decks=new Stream();
    const base=(f.z-8)/span;
    for(const s of paths)if(s.role==="deck"){
      const [a,b,c,d]=s.points;
      for(const xy of [a,b,c,c,d,a])decks.vertex(...point(...xy,f.z),.095);
    }
    const pos=i=>point(xyz[i],xyz[i+1],xyz[i+2]);
    for(let i=0;i<edges;i++){
      const k=i*6,a=pos(k),b=pos(k+3);
      if(i<structure){
        const s=f.strokes[owners[i]];
        const main=!s.detail||s.role==="deck";
        (main?skin:joints).line(a,b,main?.66:.38);
      }else{
        const d=mounted[owners[i]-f.strokes.length];
        if(d.type.group==="opening")joints.line(a,b,.66);
        else sensors.line(a,b,.7);
      }
    }
    floors.push({name:f.name,number:f.source.split("/").pop().trim(),base,bounds,count:mounted.length});
    for(const d of mounted){
      const p=point(...d.anchor);
      devices.push({p,floor,tag:tagOf(d),name:d.type.name,kind:d.type.group,
        zone:d.item.zone,mount:d.item.mount,anchor:d.anchor});
      nodes.vertex(...p,1.7);
    }
    for(const [role,type,stream] of [
      ["deck","faces",decks],["outline","lines",skin],["structure","lines",joints],
      ["sensors","lines",sensors],["nodes","points",nodes]
    ])groups.push({floor,role,type,vertices:stream.array(),offset:(floor-2.5)*pitchStep});
  }
  return {id:"station",title:doc.title,number:"03",subtitle:"Research station",span,
    source:"Blueprint",floors,devices,groups,built:true,palette:"mint",pitch:.424,yaw:-.61,
    details:"The six-level Blueprint Studio sample. Select a door or device to read its mounting height above that floor. Select a bar to change floors, or use the left and right arrow keys to step through devices. In Flow, each strand links one placement to its category. Select a strand, level or system, then Locate to open its plan. All equipment is simulated.",
    stats:count.toLocaleString("en-US")+" edges · "+devices.length+" placements · "+floors.length+" levels",
    mark:devices.findIndex(d=>d.tag==="CAM-202")};
}

export function offset(floor,v){
  const unit=(floor-2.5)*v.split;
  return [unit*v.stagger*v.zoom,unit*pitchStep];
}
export function anchor(device,v){
  const [x,y,z]=device.p,[dx,dz]=offset(device.floor,v);
  const a=v.screen(x,y,z+dz);
  return [a[0]+dx,a[1]];
}
export function selectFloor(scene,level,probe){
  const f=Math.max(0,Math.min(scene.floors.length-1,level));
  if(f===probe.floor)return probe;
  return scene.devices.find(d=>d.floor===f)??probe;
}
export function nextDevice(scene,probe,d){
  const list=scene.devices.filter(a=>a.floor===probe.floor);
  return list[(list.indexOf(probe)+d+list.length)%list.length];
}
export function deviceAt(scene,probe,v,x,y){
  let nearest=probe,best=22;
  for(const device of scene.devices){
    if(v.plan>.5&&device.floor!==probe.floor)continue;
    const [px,py]=anchor(device,v);
    const distance=Math.hypot(x-px,y-py);
    if(distance<best){nearest=device;best=distance;}
  }
  return nearest;
}
