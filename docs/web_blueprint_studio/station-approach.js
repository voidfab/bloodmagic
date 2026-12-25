// Street level, in the same sheet coordinates as the ground-floor drawing.
// Paving, channels and supports are separate CAD layers. The forecourt stays
// inside the sample parcel and leaves both vehicle openings clear.
import {rect} from "./geometry.js";

export function approach(d,put){
  const {slab,loop,line,box,run,tube,plan,rail,label}=d;
  function bollard(x,y,h=1.09){
    tube("Bollards",x,y,.172,0,.055,12,3);
    tube("Bollards",x,y,.097,.055,h,12,3);
    for(const z of [h-.23,h-.13])tube("Bollards",x,y,.101,z,z+.041,12,6);
  }
  function drain(x,y,w){
    box("Channels",x,y-.14,x+w,y+.14,0,.009);
    for(let t=.07;t<w;t+=.105)run("Channels",[x+t,y-.13],[x+t,y+.13],.012);
    for(const r of [-.07,.07])run("Channels",[x,y+r],[x+w,y+r],.012);
  }
  slab(3,-6,15,0);
  for(let i=4;i<15;i++)run("Paving",[i,-6],[i,0],.004);
  for(let i=-6;i<=-1;i++)run("Paving",[3,i],[15,i],.004);
  drain(5.75,-.48,6.5);drain(6,-5.63,6);
  for(const x of [4.5,13.5]){
    box("Plinths",x-.67,-5.24,x+.67,-.75,0,.15);
    for(const y of [-4.7,-1.3])box("Seats",x-.35,y-.12,x+.35,y+.12,.15,.54);
    for(const r of [-.32,-.16,0,.16,.32])box("Seats",x+r-.07,-5,x+r+.07,-1,.54,.61);
  }
  for(const x of [5.9,12.1]){
    box("Entry steel",x-.22,-4.38,x+.22,-3.94,0,.09);
    tube("Entry steel",x,-4.16,.088,.09,4.13,16,4);
    for(const sign of [-1,1]){
      line("Entry steel",[x,-4.16,3.15],[x,-4.16+sign*.8,4.06],false);
      line("Entry steel",[x,-4.16,3.35],[x+sign*.86,-4.16,4.06],false);
    }
    box("Entry steel",x-.073,-5.27,x+.073,-.04,4.07,4.26);
    for(const y of [-5.27,-4.16,-3,-1.5])line("Entry steel",[x,y,4.26],[x,y,4.38]);
  }
  for(const y of [-5.27,-4.16,-3,-1.5,-.04])box("Canopy",5,y-.05,13,y+.05,4.24,4.38);
  for(let x=5;x<=13;x++)run("Canopy",[x,-5.31],[x,-.04],4.38);
  for(const x of [6.5,11.5]){
    line("Canopy rods",[x,0,5.2],[x,-3,4.38]);
    for(const t of [-3,-.04])tube("Canopy rods",x,t,.073,4.35,4.45,8,4);
  }
  for(const x of [7.45,10.55]){
    put("light",x,-3,"Entry canopy",0,4.1);
    for(const dx of [-.46,.46])line("Hangers",[x+dx,-3,4.14],[x+dx,-3,4.24]);
  }
  put("occupancy",9,-1.5,"Entry canopy",0,4.17);
  for(const x of [5.7,7,11,12.3])bollard(x,-5.17);
  // Flush-mounted reader and video station share a pedestal.
  box("Entry kiosk",10.1,-4.85,10.68,-4.34,0,.08);
  box("Entry kiosk",10.2,-4.72,10.58,-4.45,.08,1.72);
  box("Entry kiosk",10.18,-4.78,10.6,-4.43,1.72,1.78);
  for(let i=0;i<8;i++)run("Entry kiosk",[10.28,-4.721],[10.5,-4.721],.48+i*.028);
  put("reader",10.39,-4.76,"Entry kiosk",270,1.17);
  put("intercom",10.39,-4.76,"Entry kiosk",270,1.51);
  label(8.71,-4.28,"ARRIVAL",true);

  for(const [x,y,name] of [[30,4,"Hall approach"],[51,0,"Dock approach"]]){
    const end=-6;
    slab(x-4,end,x+4,y);
    for(const sign of [-1,1]){
      const u=x+sign*3.17;
      // Kerb return, dock cushions, guidance stripe and service bollards.
      box("Dock edge",u-.14,end,u+.14,y-.28,0,.17);
      box("Dock pads",x+sign*2.67-.12,y-.22,x+sign*2.67+.12,y,.28,1.2);
      for(let i=0;i<7;i++)run("Dock pads",[x+sign*2.67-.11,y-.225],[x+sign*2.67+.11,y-.225],.36+i*.123);
      const r=x+sign*2.15;
      loop("Dock stripe",rect(r-.055,end+.5,r+.055,y-.64),.01,true,false);
      bollard(u,end+.38,1.22);
      bollard(u,y-1.05,1.22);
      rail([u,end+1.08],[u,y-1.76],.17);
    }
    drain(x-2.5,y-.38,5);
    for(let t=-1.92;t<2;t+=.48)run("Dock stripe",[x+t,y-1.76],[x+t+.42,y-1.31],.012);
    plan("Dock stripe",[[x-.35,end+1.4],[x,end+2.2],[x+.35,end+1.4],[x,end+1.4],[x,end+.67]]);
    put("beacon",x-3.17,y-1.05,name,0,1.29);
    put("motion",x+3.17,y-1.05,name,180,1.27);
    label(x,end+3.25,name.toUpperCase(),true);
  }
}
