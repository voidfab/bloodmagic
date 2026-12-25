// Editable reference traces for the three bundled practice sheets. Positions
// here are in metres from A1. The paper has 12 PDF points per metre.
import {project,rect,sheet} from "./geometry.js";

export function annex(kernel,levels){
  const names=["Ground frame","Transfer plate","Upper beams"];
  for(const [i,floor] of levels.entries()){
    const k=floor.reference.width/480;
    const origin=[100*k,128*k],east=[340*k,128*k];
    floor.name=names[i];floor.z=[0,6,10][i];floor.height=[6,4,3.2][i];floor.calibrated=true;
    floor.reg={origin,axis:kernel.align(origin,east),scale:kernel.scale(origin,east,20)};
    function trace(layer,role,points,detail=false){
      if(!floor.layers.some(l=>l.name===layer))floor.layers.push({name:layer,role:"source",visible:true});
      floor.strokes.push({role,layer,detail,points:points.map(p=>sheet(floor.reg,p))});
    }
    const perimeter=i===0?[[0,0],[20,0],[20,5],[25,5],[25,17],[20,17],
      [20,30],[0,30],[0,22],[-3,22],[-3,17],[0,17],[0,0]]:rect(0,0,20,30);
    // Only the ground sheet has a continuous slab. On the other levels
    // the perimeter is a rail around open space and separate platforms.
    if(i===0)trace("Perimeter","deck",perimeter);
    trace("Perimeter","beam",perimeter);
    for(const x of [0,4,16,20]){
      for(let y=0;y<=30;y+=5)trace("Columns","post",[[x,y]]);
      if(x===4||x===16)trace("Rails","beam",[[x,0],[x,30]]);
    }
    if(!i){
      for(const x of [-3,25])for(const y of x<0?[17,22]:[5,17])trace("Columns","post",[[x,y]]);
      continue;
    }
    const role=i===1?"deck":"beam";
    if(i===1)for(const x of [0,16])trace("Platforms",role,rect(x,0,x+4,30));
    for(const row of i===1?[150,460]:[135,195,255,315,375,435]){
      const y=(row-128)/12,v=y+16/12;
      trace("Girders",role,rect(4,y,16,v));
      for(let x=4;x<16;x++){
        trace("Lattice",role,[[x,y],[x+1,v]],true);
        trace("Lattice",role,[[x,v],[x+1,y]],true);
      }
    }
  }
  const a={x:0,y:0,lon:-122.3408362,lat:47.6053728};
  const [lon,lat]=kernel.locate(Float64Array.of(20,30,0),{...a,bearing:270,height:null});
  const {site}=kernel.baseline(a,{x:20,y:30,lon,lat},null,true);
  return {...project("Pier 09 · Pump annex"),levels,site,active:1};
}
