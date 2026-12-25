// Cascade 17 is a fictional field station. The west wet labs and east
// equipment wing share a double-height process hall and a services gallery.
import {rooms} from "./station-rooms.js";
import {services} from "./station-services.js";
import {plant} from "./station-plant.js";
import {draft,ring} from "./draft.js";
import {project,rect} from "./geometry.js";

const xs=[0,6,12,18,24,30,36,42,48,54,60],ys=[0,8,16,24,32];
function foundations(d){
  const {h,slab,box,post,run,plan,line,label,tube}=d;
  slab(6,12,54,20);
  for(const x of xs)for(const y of x>18&&x<42?[4,28]:ys){
    if(x===42&&y===32)continue;
    box("Footings",x-.68,y-.68,x+.68,y+.68,0,.44);
    box("Footings",x-.37,y-.37,x+.37,y+.37,.44,h,false);
  }
  for(const y of [12,20]){
    box("Retaining walls",6,y-.14,54,y+.14,0,h,false);
    for(let x=6;x<54;x+=6)post(x,y);
  }
  for(const x of [6,54])box("Retaining walls",x-.14,12,x+.14,20,0,h,false);
  for(const y of [13.1,13.95,18.25,19.1]){
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,dy=.27*Math.cos(a),z=1.42+.27*Math.sin(a);
      line("Pipework",[6,y+dy,z],[54,y+dy,z]);
    }
    plan("Pipework",rect(6,y-.27,54,y+.27));
    for(let x=8;x<54;x+=3){
      const points=ring(0,0,.34,12);
      for(let j=0;j<12;j++){
        const p=([dy,dz])=>[x,y+dy,1.42+dz];
        line("Pipework",p(points[j]),p(points[j+1]));
      }
      if(y<14)run("Pipework",[x,12.3],[x,14.5],1.08);
    }
  }
  for(const x of [10,25,35,47]){
    tube("Risers",x,13.1,.23,1.42,h);
    for(const z of [2,3.25])tube("Risers",x,13.1,.3,z,z+.1);
  }
  label(24,16,"SERVICE GALLERY");label(43,16,"RETURN MAIN");
}
// Intermediate landings and flights continue through an open well. Leave
// the deck under the entry landing at the base of the stair.
function westSlab(d,i){
  const {slab,rail}=d;
  if(i===1){slab(0,0,18,32);return;}
  slab(0,0,18,25.55);
  slab(0,25.55,1,31.62);
  slab(1,31.62,5.01,32);
  slab(0,31.62,1,32);
  if(i<=3){
    slab(5.01,25.55,18,28);
    slab(5.01,28,7.52,32);
    slab(10.48,28,18,32);
    slab(7.52,31.85,10.48,32);
  }else{
    slab(5.01,25.55,18,32);
    for(const x of [1,5.01])rail([x,25.55],[x,31.62]);
    rail([1,31.62],[5.01,31.62]);rail([1,25.55],[3.04,25.55]);
  }
}
function eastSlab(d,i){
  const {slab,rail}=d;
  if(i===1){slab(48,24,60,32);return;}
  slab(48,24,60,25.55);slab(48,25.55,54.93,32);
  slab(58.88,25.55,60,32);slab(54.93,31.62,58.88,32);
  if(i===5){
    for(const x of [54.93,58.88])rail([x,25.55],[x,31.62]);
    rail([54.93,31.62],[58.88,31.62]);rail([54.93,25.55],[56.94,25.55]);
  }
}
function framing(d,i){
  const {h,slab,post,loop,run,stair,cross,rail}=d;
  if(i<=3){
    westSlab(d,i);
    for(const x of [0,6,12,18]){
      for(const y of ys)post(x,y);
      run("Steel",[x,0],[x,32],h,false);
    }
    for(const y of ys)run("Steel",[0,y],[18,y],h,false);
    cross([0,32],[6,32]);cross([0,24],[0,32]);
    stair(1.15,25.55,3.7,4.3);
  }
  if(i<=2){
    slab(42,0,60,24);
    for(const x of [42,48,54,60]){
      for(const y of [0,8,16,24])post(x,y);
      run("Steel",[x,0],[x,24],h,false);
    }
    for(const y of [0,8,16,24])run("Steel",[42,y],[60,y],h,false);
    cross([60,16],[60,24]);
  }
  if(i<=4){
    eastSlab(d,i);
    for(const x of [48,54,60]){
      post(x,32);
      if(i>2)post(x,24);
      run("Steel",[x,24],[x,32],h,false);
    }
    for(const y of [24,32])run("Steel",[48,y],[60,y],h,false);
    if(i!==4)cross([54,32],[60,32]);
    stair(55.05,25.55,3.7,4.3);
  }
  if(i<=2){
    for(const y of [4,28]){
      for(const x of [18,24,30,36,42]){
        if(i===1&&x===30&&y===4){
          // Transfer the upper post over the clear five-metre loading bay.
          post(27.26,y);post(32.74,y);
          d.box("Headers",27.1,3.83,32.9,4.17,h-.56,h,false);
        }else post(x,y);
      }
      run("Steel",[18,y],[42,y],h,false);
      for(const x of [18,36])cross([x,y],[x+6,y]);
    }
    if(i===1)slab(18,4,42,28);
    else{
      for(const y of [4,25.8]){
        slab(18,y,42,y+2.2);
        const v=y===4?6.2:y;rail([18,v],[42,v]);
        for(let x=18;x<42;x+=1.5)run("Catwalk",[x,y],[x,y+2.2],.12);
      }
      for(const x of [18,39.8]){
        slab(x,6.2,x+2.2,25.8);
        const v=x===18?20.2:x;rail([v,6.2],[v,25.8]);
      }
      // The north catwalk crosses the recess into the tower.
      slab(42,25.7,48,27.9);
      for(const y of [25.7,27.9]){
        rail([42,y],[48,y]);
        d.truss([42,y],[48,y],0,1.08,8);
      }
      for(let x=18;x<=42;x+=6)d.truss([x,4],[x,28],h-1.25,h,16);
      for(const y of [10,16,22])run("Steel",[18,y],[42,y],h);
    }
    loop("Steel",rect(18,4,42,28),0,false);
  }
}
function envelope(d,i){
  const {h,bay,run,plan,line,box,slab,rail,loop,label}=d;
  function curtain(a,b,step=1.5){
    const {n,at}=bay(a,b);
    for(const z of [0,.87,1.05,h-.68,h-.46,h])run("Mullions",a,b,z,z!==0&&z!==h);
    const count=Math.ceil(n/step);
    for(let j=1;j<count;j++){
      const v=at(j*n/count);
      line("Mullions",[...v,0],[...v,h]);
      plan("Mullions",[at(j*n/count,-.18),at(j*n/count,.18)]);
    }
    plan("Glazing",[a,b],false);
    for(const v of [-.105,.105])plan("Glazing",[at(0,v),at(n,v)]);
  }
  if(i<=3){
    curtain([0,0],[0,32]);curtain([0,32],[18,32]);
    if(i===1){curtain([0,0],[7,0]);curtain([11,0],[18,0]);}
    else curtain([0,0],[18,0]);
    for(const y of [0,28])curtain([18,y],[18,y+4]);
  }
  if(i<=2){
    curtain([18,28],[42,28],2);
    if(i===1){
      curtain([18,4],[27.5,4],2);curtain([32.5,4],[42,4],2);
      curtain([42,0],[48.5,0]);curtain([53.5,0],[60,0]);
      slab(26.6,-.5,33.4,4);slab(48,-3,54,0);
      for(const [x,y] of [[26.6,4],[48,0]]){
        for(const offset of [0,1.6,3.2,4.8,6])run("Canopies",[x+offset,y],[x+offset,y-3],4.82);
        loop("Canopies",rect(x,y-3,x+6,y),4.82,false);
        for(const v of [x,x+6])line("Canopies",[v,y,h],[v,y-2.8,4.82]);
      }
    }else{
      curtain([18,4],[42,4],2);curtain([42,0],[60,0]);
    }
    curtain([60,0],[60,24]);curtain([42,24],[48,24]);
    curtain([42,0],[42,4]);
  }
  if(i<=4){
    if(i===2){
      curtain([48,24],[48,26.05]);curtain([48,27.55],[48,32]);
    }else curtain([48,24],[48,32]);
    curtain([48,32],[60,32]);curtain([60,24],[60,32]);
    if(i===3){curtain([48,24],[50.25,24]);curtain([51.75,24],[60,24]);}
    if(i===4)curtain([48,24],[60,24]);
  }
  if(i===3){
    // North-light roof, split into three sawtooth bays.
    for(let y=4;y<28;y+=8){
      for(let x=18;x<=42;x+=2){
        line("North lights",[x,y,.08],[x,y+8,3.22],x%6!==0,false);
        line("North lights",[x,y+8,.08],[x,y+8,3.22]);
        if(!(x%6))line("North lights",[x,y+8,3.22],[x,y+3,.08]);
      }
      for(const v of [0,2,4,6,8])run("North lights",[18,y+v],[42,y+v],.08+v*3.14/8,v!==8);
      plan("North lights",rect(18,y,42,y+8),false);
    }
    slab(42,0,60,24);label(51,12,"COOLING DECK");
    rail([42,0],[60,0]);rail([42,24],[48,24]);
    for(const x of [42,60])rail([x,0],[x,24]);
  }
  if(i===4){
    westSlab(d,i);
    for(const y of [0,32])rail([0,y],[18,y]);
    for(const x of [0,18])rail([x,0],[x,32]);
    for(let y=2;y<19;y+=4){
      for(let x=1;x<17;x+=2){
        const p=[x,y,.35],q=[x+1.89,y,.35],r=[x,y+3,1.42],s=[x+1.89,y+3,1.42];
        for(const [a,b] of [[p,q],[q,s],[s,r],[r,p]])line("PV array",a,b,true,false);
        for(const a of [s,r])line("PV array",a,[a[0],a[1],0]);
        run("PV array",[x,y+1.5],[x+1.89,y+1.5],.885);
      }
    }
    label(9,22.2,"SOLAR TERRACE");
  }
  if(i===5){
    eastSlab(d,i);
    for(const y of [24,32])rail([48,y],[60,y]);
    for(const x of [48,60])rail([x,24],[x,32]);
    box("Pedestal",48.6,25,54.6,31,0,.45,false);
    for(let j=0;j<6;j++){
      const w=2.15-j*.25,b=.45+j*1.35,t=b+1.35;
      const corners=r=>rect(51.6-r,28-r,51.6+r,28+r);
      loop("Antenna",corners(w),b,false,false);
      const lo=corners(w),hi=corners(w-.25);
      for(let k=0;k<4;k++){
        line("Antenna",[...lo[k],b],[...hi[k],t],false,false);
        line("Antenna",[...lo[k],b],[...hi[k+1],t]);
        line("Antenna",[...lo[k+1],b],[...hi[k],t]);
      }
    }
    d.tube("Antenna",51.6,28,.16,8.55,h);
    d.tube("Antenna",51.6,28,1.04,8.42,8.6);
  }
}

// Grid 10N E 562568.5, N 5115931.5, NAVD88 2242 m via GEOID12B.
export const campusTie=Object.freeze({x:30,y:16,lon:-122.1891350192367,lat:46.19408835793134,
  height:2221.4827622920275,bearing:.5852122831963218,sample:true});

// Saved eye positions in the same sheet coordinates as device anchors.
// Directions turn counterclockwise from sheet +X.
const views=[
  [["Gallery main",7.48,14.72,359,-7]],
  [["Hall approach",25.5,5.78,58,6],["Tank aisle",20.94,17.14,1,5],
    ["Entrance",8.34,-2.93,82,6],["West spine",9.6,1.48,94,4],
    ["Wet lab",5.45,9.34,139,0],["Loading bay",51.8,-2.9,96,7],
    ["Test benches",58.64,11.85,172,-9],["Switchgear",58.9,17.31,159,-4],["Pump row",19.84,5.59,28,5]],
  [["South catwalk",20.8,5.14,27,0],["North bridge",46.1,26.81,182,0],
    ["Cold aisle",45.66,7.46,86,4],["Operations",.87,17.62,32,0]],
  [["Cooling deck",52.24,.97,87,2],["Roof lights",19.74,4.31,43,-16,4.66]],
  [["Solar terrace",16.3,24.72,196,-4],["Dish",4.25,23.63,36,12]],
  [["Mast base",58.4,24.66,151,24]]
];

// Each camera move stays on one level. Jumps between separate spaces are
// deliberate cuts. Positions use ordinary sheet coordinates so registration
// and changes to the sheet scale also move the start and end of each shot.
const walks=new Map([
  ["Entrance",[9.04,3.16,91,2]],
  ["Wet lab",[4.17,10.36,103,-4]],
  ["Loading bay",[50.89,-1.18,93,17]],
  ["Pump row",[28.68,6.05,53,3]],
  ["South catwalk",[27.64,5.14,71,-9]],
  ["Cold aisle",[45.66,14.32,78,3]],
  ["Cooling deck",[52.27,5.18,153,-22,4.23]],
  ["Solar terrace",[12.09,22.92,128,9]]
]);
export function station(){
  const doc=project("Cascade 17");
  doc.levels=[
    ["Service gallery","S-100",-3.6,3.6],["Process hall","A-101",0,5.4],
    ["Operations","A-102",5.4,4.8],["North lights","A-103",10.2,4.8],
    ["Observation","A-104",15,4.6],["Telemetry mast","A-105",19.6,11]
  ].map(([name,id,z,h],i)=>{
    const d=draft(name,id,z,h);
    d.f.views=views[i].map(([name,x,y,turn,pitch,height=1.65])=>({name,point:[x,y],turn,pitch,height}));
    for(const view of d.f.views){
      const move=walks.get(view.name);
      if(!move)continue;
      const [x,y,turn,pitch,height=view.height]=move;
      view.end={point:[x,y],turn,pitch,height};
    }
    d.f.axes={x:xs,y:ys,extent:[0,0,60,32]};
    if(!i)foundations(d);
    else{framing(d,i);envelope(d,i);plant(d,i);}
    rooms(d,i);services(d,i);
    return d.f;
  });
  doc.site={...campusTie};
  doc.context=[
    {name:"Parcel 17",kind:"boundary",depth:0,points:[[-6,-8],[64,-8],[69,0],[69,30],[61,38],[-6,38],[-6,-8]]},
    {name:"Intake",kind:"water",depth:1.2,points:[[-14,9],[-4,9],[.1,13.1],[6,13.1]]},
    {name:"Duct bank",kind:"power",depth:1,points:[[75,14],[65,14],[60,19],[54,19]]},
    {name:"Uplink",kind:"fibre",depth:.75,points:[[70,39],[60,35],[52,35],[52,30.5]]},
    {name:"Return",kind:"utility",depth:1.25,points:[[-15,25],[-1,25],[4.75,19.25],[6,19.25]]}
  ];
  doc.active=1;
  return doc;
}
