// Surface boundaries follow the actual terrain. A utility carries a positive
// burial depth. Neither acquires a fabricated ellipsoid elevation on export.
import {distance} from "./geometry.js";

export const routeTypes={
  boundary:{label:"Boundary",color:"#a5bdc5"},
  water:{label:"Water",color:"#61c8ff"},
  power:{label:"Power",color:"#f0cb74"},
  fibre:{label:"Fibre",color:"#c2a5ff"},
  utility:{label:"Utility",color:"#a7e4b3"}
};
const valid=(ok,reason="Invalid site route.")=>{if(!ok)throw Error(reason);};
export function validateRoutes(routes){
  valid(Array.isArray(routes)&&routes.length<=128,"Choose up to 128 routes or boundaries.");
  let total=0;
  return routes.map(({kind,name,points,depth})=>{
    valid(Object.hasOwn(routeTypes,kind)&&typeof name==="string"&&name.length<=80);
    valid(Number.isFinite(depth)&&depth>=0&&depth<=1000,"Use depths between 0 and 1,000 metres.");
    valid(Array.isArray(points)&&points.length>=2&&(total+=points.length)<=16000,
      "Keep site linework within 16,000 vertices.");
    for(const p of points)valid(Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e9));
    if(kind==="boundary")valid(points.length>=4&&distance(points[0],points.at(-1))<1e-7&&depth===0,
      "Use closed boundary rings with zero depth.");
    return {name,kind,depth,points};
  });
}

export function readRoutes(text,scene){
  const {site}=scene.doc;
  valid(site,"Set a site first.");
  const object=JSON.parse(text);
  const source=object.type==="FeatureCollection"?object.features:[object];
  valid(Array.isArray(source)&&source.length>0&&source.length<=128,"Choose 1–128 GeoJSON features.");
  let total=0;
  const routes=source.map(f=>{
    const p=f.properties??{},g=f.geometry??f,boundary=g.type==="Polygon";
    valid(g.type==="LineString"||(boundary&&g.coordinates?.length===1),
      "Use LineString utilities or Polygon boundaries without holes.");
    const kind=boundary?"boundary":p.kind??"utility";
    valid(boundary||kind!=="boundary");
    const points=boundary?g.coordinates[0]:g.coordinates;
    valid(Array.isArray(points)&&(total+=points.length)<=16000);
    const input=new Float64Array(points.length*3);
    points.forEach((q,i)=>{
      valid(Array.isArray(q)&&q.length>=2&&q.slice(0,2).every(Number.isFinite)&&
        Math.abs(q[0])<=180&&Math.abs(q[1])<=90,"Use WGS 84 longitude and latitude.");
      input.set([q[0],q[1],site.height??0],3*i);
    });
    const local=scene.kernel.locate(input,site,true);
    const xy=points.map((_,i)=>[local[i*3],local[i*3+1]]);
    valid(xy.every(q=>distance(q,[site.x,site.y])<10000),"Keep utility routes within 10 km of the site control point.");
    return {kind,name:p.name??routeTypes[kind]?.label,points:xy,depth:boundary?0:p.depth_m??1};
  });
  return validateRoutes(routes);
}
export function routeFeatures(scene){
  const {doc,kernel}=scene;
  valid(doc.site,"Place this site on the map before exporting.");
  return {type:"FeatureCollection",features:(doc.context??[]).map(r=>{
    const input=Float64Array.from(r.points.flatMap(([x,y])=>[x,y,0]));
    const p=kernel.locate(input,doc.site);
    const ring=r.points.map((_,i)=>[p[3*i],p[3*i+1]]);
    const boundary=r.kind==="boundary";
    if(boundary){
      let twice=0;
      for(let i=1;i<r.points.length;i++){
        const [x,y]=r.points[i-1],[u,v]=r.points[i];twice+=x*v-u*y;
      }
      if(twice<0)ring.reverse();
    }
    return {type:"Feature",properties:{kind:r.kind,name:r.name,depth_m:r.depth,example_placement:doc.site.sample},
      geometry:boundary?{type:"Polygon",coordinates:[ring]}:{type:"LineString",coordinates:ring}};
  })};
}
