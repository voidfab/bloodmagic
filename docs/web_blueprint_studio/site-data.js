// A site ties all registered sheets to one point. Map features use the
// active plan. Wireframes always use real XYZ, without display separation.
import {area,closed,code,siteControl} from "./geometry.js";
import {validateRings} from "../web_map_studio/planning.js";
import {insideProjection} from "../web_map_studio/walk.js";

export function mapPath(scene,id){
  const paths=scene.current.paths;
  let best=null,score=-1;
  for(const p of paths){
    if(p.id===id)return p;
    if(p.role==="guide")continue;
    const next=p.role!=="post"&&closed(p.points)?area(p.points):0;
    if(next>score){score=next;best=p;}
  }
  return best;
}

export function planPoints(kernel,points,control){
  const xyz=new Float64Array(points.length*3);
  for(let i=0;i<points.length;i++){
    xyz[i*3]=points[i][0];xyz[i*3+1]=points[i][1];
  }
  const ll=kernel.locate(xyz,control);
  return points.map((p,i)=>[ll[i*3],ll[i*3+1]]);
}

function point3(a,k){
  return [a[k],a[k+1],a[k+2]];
}

function checkLevel(level){
  if(!level.calibrated)throw Error("Calibrate "+level.name+" before sending it to the map.");
}

export function siteFeature(scene,control,path){
  const {floor,doc,kernel}=scene;
  checkLevel(floor);
  if(!path)throw Error("Select a path in the plan or trace one to export.");
  const pos=siteControl(control);
  const q=planPoints(kernel,path.points,pos);
  if(!q.every(insideProjection))throw Error("This path extends beyond the map latitude limit.");
  if(q.length>25000)throw Error("Use up to 25,000 points for a Map Atlas feature.");
  const properties={name:code(doc.active)+" · "+floor.name,profile:path.role,
    level:code(doc.active),elevation_m:floor.z,height_m:floor.height};
  if(pos.sample)properties.example_placement=true;
  let geometry;
  if(path.role==="post"&&q.length>1){
    if(q.length>128)throw Error("Use up to 128 posts for a Map Atlas feature.");
    geometry={type:"MultiPoint",coordinates:q};
  }else if(q.every(p=>p[0]===q[0][0]&&p[1]===q[0][1])){
    geometry={type:"Point",coordinates:q[0]};
  }else if(closed(path.points)){
    const ring=q.slice(0,-1);
    validateRings([ring]);
    let a=0;
    // Subtract the first point to retain area precision on small plots.
    const [x,y]=ring[0];
    for(let i=2;i<ring.length;i++){
      const [u,v]=ring[i-1],[w,h]=ring[i];
      a+=(u-x)*(h-y)-(w-x)*(v-y);
    }
    if(!a)throw Error("This boundary has no area. Select a different loop.");
    if(a<0)ring.reverse();
    geometry={type:"Polygon",coordinates:[[...ring,ring[0]]]};
    properties.plan_area_m2=area(path.points);
  }else{
    if(q.some(([x],i)=>i&&Math.abs(q[i-1][0]-x)>180))throw Error("Split paths at the date line before exporting.");
    geometry={type:"LineString",coordinates:q};
  }
  return {type:"Feature",properties,geometry};
}

// Split 3D spans at ±180° and carry the interpolated height to both cuts.
function addSpan(lines,a,b){
  if(Math.abs(a[0]-b[0])<=180){lines.push([a,b]);return;}
  const edge=a[0]>0?180:-180,dx=b[0]+2*edge-a[0];
  if(!dx){lines.push([a,[a[0],b[1],b[2]]]);return;}
  const t=(edge-a[0])/dx,lat=a[1]+t*(b[1]-a[1]),h=a[2]+t*(b[2]-a[2]);
  if(t>0)lines.push([a,[edge,lat,h]]);
  if(t<1)lines.push([[-edge,lat,h],b]);
}

export function siteWire(kernel,control,rows){
  const pos=siteControl(control);
  if(pos.height==null)throw Error("Set the WGS 84 ellipsoid height at project zero to export 3D GeoJSON.");
  if(!rows.length)throw Error("Show at least one structural level.");
  const features=rows.map(({l,i,g})=>{
    checkLevel(l);
    const q=kernel.locate(g.xyz,pos),coordinates=[];
    for(let k=0;k<q.length;k+=6)addSpan(coordinates,point3(q,k),point3(q,k+3));
    const properties={name:code(i)+" · "+l.name,level:code(i),elevation_m:l.z,height_m:l.height};
    if(pos.sample)properties.example_placement=true;
    return {type:"Feature",properties,geometry:{type:"MultiLineString",coordinates}};
  });
  return {type:"FeatureCollection",features};
}
