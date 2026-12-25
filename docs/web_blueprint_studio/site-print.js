import {mono,display} from "../web_map_studio/atlas.js";
import {code} from "./geometry.js";
import {orbitText} from "./site-orbit.js";

// Replay the current map and camera at print resolution. All requested tiles
// must already be available. The same camera bounds yield the same framing.
export async function sitePNG(map,credit){
  map.interrupt();
  map.paint();
  const {cam,pose,scene}=map,{w,h}=cam;
  if(!w||!h||!map.site)throw Error("Choose a site before saving the map.");
  const canvas=document.createElement("canvas");
  const ratio=4096/Math.max(w,h);
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const c=canvas.getContext("2d");
  c.scale(ratio,ratio);
  map.background(w,h,pose,c);
  map.foreground(c,w,h,pose,true);

  const step=Math.min(1,w/650);
  const lines=[
    (map.site.sample?"EXAMPLE SITE":"SITE")+"    /    "+code(scene.doc.active)+"    "+scene.floor.name.toUpperCase(),
    (pose?"WIREFRAME    /    "+orbitText(pose)+"    /    Z = 0 m":"PLAN    /    NORTH UP")
  ];
  const pad=12*step,fs=15*step,small=10*step;
  c.font="600 "+fs+"px "+display;
  const title=c.measureText(lines[0]).width;
  c.font=small+"px "+mono;
  const width=Math.min(w-92,2*pad+Math.max(title,c.measureText(lines[1]).width));
  c.textAlign="left";c.textBaseline="middle";
  c.fillStyle="#090e12ef";c.fillRect(pad,pad,width,54*step);
  c.fillStyle="#ff713d";c.fillRect(pad,pad,2*step,54*step);
  c.fillStyle="#f3f2eb";c.font="600 "+fs+"px "+display;
  c.fillText(lines[0],pad*2,pad+18*step,width-2*pad);
  c.font=small+"px "+mono;c.fillStyle="#bad6df";
  c.fillText(lines[1],pad*2,pad+38*step,width-2*pad);
  if(credit){
    // Wrap attribution instead of dropping it on narrow or square exports.
    c.font=small+"px "+mono;
    const max=w*.52;
    const rows=[];
    let row="";
    for(const word of credit.split(/\s+/)){
      if(row&&c.measureText(row+" "+word).width>max){rows.push(row);row="";}
      row+=(row?" ":"")+word;
    }
    if(row)rows.push(row);
    const len=Math.min(max,Math.max(...rows.map(s=>c.measureText(s).width)));
    const end=w-pad,base=h-pad,dy=small*1.45;
    c.fillStyle="#090e12ef";c.fillRect(end-len-pad,base-pad-dy*rows.length,len+pad,pad+dy*rows.length);
    c.textAlign="right";c.fillStyle="#f3f2eb";
    rows.forEach((r,i)=>c.fillText(r,end-.5*pad,base-pad*.5-dy*(rows.length-i-.5),len));
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!blob)throw Error("Unable to encode the site image.");
  return blob;
}
