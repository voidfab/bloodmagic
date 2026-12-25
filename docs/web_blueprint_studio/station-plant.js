import {rackFace} from "./station-equipment.js";
// Process equipment, rooftop plant and instrumentation on the practice sheets.
import {ring} from "./draft.js";
import {rect} from "./geometry.js";

function vessel(d,x,y,r){
  const {tube,box,loop,line,plan}=d;
  const l="Vessels";
  tube(l,x,y,r,.48,3.52,32,4);
  for(const z of [.5,1.98,3.42])tube(l,x,y,r+.055,z,z+.09,32,8);
  for(let j=0;j<3;j++){
    const a=j*Math.PI*2/3,u=x+r*.82*Math.cos(a),v=y+r*.82*Math.sin(a);
    box(l,u-.1,v-.1,u+.1,v+.1,0,.48);
  }
  for(let j=0;j<16;j++){
    const a=j*Math.PI/8,c=Math.cos(a),s=Math.sin(a);
    const p=(f,z)=>[x+f*r*c,y+f*r*s,z];
    line(l,p(1,3.52),p(.83,3.77));line(l,p(.83,3.77),p(.3,3.92));
  }
  loop(l,ring(x,y,r*.83,32),3.77);
  tube(l,x,y,r*.3,3.92,4.12);
  tube(l,x,y,r*.34,4.12,4.17);
  plan(l,[[x-r-.28,y],[x+r+.28,y]]);
  plan(l,[[x,y-r-.28],[x,y+r+.28]]);
  for(const a of [1,-1])line(l,[x+a*.19,y-r-.05,.05],[x+a*.19,y-r-.05,3.84]);
  for(let j=0;j<13;j++){
    const z=.21+j*.29;
    line(l,[x-.19,y-r-.05,z],[x+.19,y-r-.05,z]);
  }
}
function skid(d,x,y){
  const l="Pump skids",{box,tube,plan,loop,run}=d;
  box(l,x,y,x+3.2,y+1.42,0,.19,false);
  for(const v of [y+.38,y+1.04])run(l,[x,v],[x+3.2,v],.23);
  box(l,x+.22,y+.32,x+1.44,y+1.1,.23,.96);
  for(let j=0;j<8;j++)run(l,[x+.34+j*.14,y+.32],[x+.34+j*.14,y+1.1],.96);
  box(l,x+1.44,y+.57,x+2.1,y+.85,.54,.8);
  tube(l,x+2.43,y+.66,.42,.25,1.06);
  tube(l,x+2.43,y+.66,.21,1.06,1.38);
  for(const [u,v] of [[.14,.14],[3.06,.14],[.14,1.28],[3.06,1.28]])plan(l,ring(x+u,y+v,.045,8));
}
export function plant(d,i){
  const {h,tube,line,loop,run,box,plan,label}=d;
  if(i===1){
    for(const x of [23,30,37])for(const y of [13,21.5])vessel(d,x,y,1.85);
    for(const x of [23,30,37]){
      skid(d,x-1.6,7);
      for(const y of [13,21.5]){
        const l="Headers";
        tube(l,x,y,.11,4.17,4.71,12,3);
        box(l,x-.11,y-.11,x+.11,y+1.99,4.6,4.82);
      }
    }
    for(const y of [14.94,23.44]){
      box("Headers",19,y-.17,41,y+.17,4.52,4.88);
      for(let x=20;x<=40;x+=2)loop("Headers",rect(x,y-.22,x+.07,y+.22),4.92);
      for(const x of [19.28,40.72])tube("Headers",x,y,.14,0,4.6);
    }
    label(30,17.2,"FILTRATION HALL");
    label(30,5.3,"01  /  SERVICE ENTRY",true);
    for(const y of [9.4,12.7])for(const x of [43.2,46.6,51.1,54.5])skid(d,x,y);
    for(let x=43;x<58;x+=2.5){
      if(x>=48&&x<=53)continue;
      box("Cabinets",x,1,x+1.7,1.92,0,2.22);
      plan("Cabinets",[[x,1.92],[x+.85,2.7],[x+1.7,1.92]]);
    }
    label(51,6,"RECEIVING");
    label(51,15,"TEST BENCH",true);
    for(let x=43.4;x<58;x+=3.6){
      box("Switchgear",x,19,x+2.7,20.25,.04,2.35,false);
      for(let j=0;j<3;j++){
        const u=x+j*.9;
        line("Switchgear",[u,19,.08],[u,19,2.3],true,false);
        box("Switchgear",u+.18,18.92,u+.72,19,1.53,1.88);
        for(let v=0;v<4;v++)line("Switchgear",[u+.18,19,.27+v*.07],[u+.72,19,.27+v*.07]);
      }
    }
    label(51,22,"SWITCHGEAR");
  }
  if(i===2){
    // Bridge crane, trolley, paired falls and lifting beam.
    const l="Gantry";
    for(const x of [21.4,38.6]){
      box(l,x-.13,4,x+.13,28,1.92,2.14);
      for(const y of [6.8,12.8,18.8,24.8])line(l,[x,y,1.9],[x<30?18:42,y,.4]);
    }
    for(const y of [15,17]){
      d.truss([21.4,y],[38.6,y],2.2,3.05,16);
      loop(l,rect(21.15,y-.15,38.85,y+.15),3.08,false,false);
    }
    box(l,29,14.76,31,17.24,2.25,3.34,false);
    for(const x of [29.32,30.68])line(l,[x,16,2.25],[x,16,.52]);
    box(l,29,15.88,31,16.12,.39,.52);
    label(30,19,"OPEN TO HALL");label(30,13,"BRIDGE CRANE",true);
    for(const x of [43.1,47.1,51.1,55.1])for(let j=0;j<6;j++){
      const y=9+j*1.08;
      box("Data racks",x,y,x+1.2,y+1,0,2.2);
      rackFace(d,x,y,-1);rackFace(d,x+1.2,y,1);
      plan("Data racks",[[x,y],[x+1.2,y+1]]);
    }
    label(51,7,"COMPUTE");label(51,18,"BATTERY ROOM");
    for(const x of [44,49,54])for(let j=0;j<4;j++){
      const u=x+j*.82;
      box("Battery banks",u,20,u+.78,22.68,0,1.4);
      for(let v=20.5;v<22.6;v+=.54)run("Battery banks",[u,v],[u+.78,v],1.4);
    }
  }
  if(i===3){
    const l="Heat exchangers";
    for(const x of [44,53])for(const y of [2,14]){
      box(l,x,y,x+4,y+8,.28,2.42,false);
      for(const u of [x+.4,x+3.6])box(l,u-.12,y,u+.12,y+8,0,.28);
      for(let j=0;j<24;j++){
        const v=y+.2+j*.325;
        for(const u of [x,x+4])line(l,[u,v,.56],[u,v,2.23]);
      }
      for(const v of [y+2,y+6]){
        const u=x+2;
        tube(l,u,v,1.58,2.42,2.72,32,8);
        tube(l,u,v,.31,2.45,2.76);
        for(let j=0;j<8;j++){
          const a=j*Math.PI/4;
          const p=(r,t)=>[u+r*Math.cos(a+t),v+r*Math.sin(a+t)];
          loop(l,[p(.3,0),p(1.38,-.18),p(1.5,.08),p(.3,.5)],2.58,true,false);
        }
        for(const r of [.8,1.2])loop(l,ring(u,v,r),2.72);
      }
    }
    for(const x of [49.8,51.2]){
      box("Ducts",x-.34,2,x+.34,22,.4,1.08);
      for(const y of [6,18])box("Ducts",Math.min(x,x<51?48:53),y-.34,Math.max(x,x<51?48:53),y+.34,.4,1.08);
    }
  }
  if(i===4){
    // Sloped parabolic dish on the west roof.
    const l="Antenna",x=9,y=26.8;
    tube(l,x,y,1.06,0,.35);tube(l,x,y,.44,.35,1.82);
    const pt=(r,t)=>{
      const a=t*Math.PI/12,u=r*Math.cos(a),v=r*Math.sin(a),z=.19*r*r;
      return [x+u,y+.84*v-.54*z,1.8+.54*v+.84*z];
    };
    for(let j=0;j<24;j++){
      for(let r=.55;r<2.3;r+=.55){
        line(l,pt(r,j),pt(r,j+1),true,false);
        line(l,pt(r-.55,j),pt(r,j),true,false);
      }
      if(j%8===0)line(l,pt(2.2,j),[x,y-1.38,3.95],false,false);
    }
    for(const [u,v] of [[6.23,30.13],[15.75,27.4]]){
      tube("Intakes",u,v,.72,0,2.05);
      for(let j=0;j<5;j++)loop("Intakes",ring(u,v,.78),1.32+j*.17);
    }
  }
}
