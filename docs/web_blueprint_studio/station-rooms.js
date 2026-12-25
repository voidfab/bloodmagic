import {fixture,catalogue} from "./fixtures.js";
import {rect} from "./geometry.js";
import {ring} from "./draft.js";
import {benchInstrument} from "./station-equipment.js";
import {approach} from "./station-approach.js";

// Each gap in the partition drawing has an independent door leaf. The
// hardware is individually tagged so the user can relocate any piece.
export function rooms(d,i){
  const {f,h,box,bay,plan,loop,label,line,tube}=d;
  const counts=new Map();
  function put(kind,x,y,zone,turn=0,mount,extra={}){
    const prefix=catalogue.get(kind).prefix;
    const count=(counts.get(prefix)||0)+1;
    counts.set(prefix,count);
    const tag=prefix+"-"+(100*(i+1)+count);
    const item=fixture(kind,tag,[x,y],turn,zone);
    item.mount=mount??Math.min(item.mount,h-.22);
    f.fixtures.push(Object.assign(item,extra));
  }
  function door(a,b,kind,zone,secure=false){
    const {at,yaw,n}=bay(a,b);
    const rise=kind==="shutter"?4.25:kind==="double"?2.45:2.2;
    put(kind,...at(n/2),zone,yaw,0,{width:n,rise});
    if(secure){
      put("reader",...at(n+.27,-.13),zone,yaw-90);
      put("contact",...at(n-.12),zone,yaw,rise-.075);
    }
    if(kind==="shutter"){
      put("beacon",...at(n+.38,-.12),zone,yaw,rise+.14);
      put("intercom",...at(-.31,-.13),zone,yaw-90);
    }else if(kind==="double")put("exit",...at(n/2),zone,yaw,rise+.28);
    loop("Headers",[a,b],rise,false);
    line("Headers",[...a,rise],[...a,h]);
    line("Headers",[...b,rise],[...b,h]);
  }
  function wall(a,b,cuts=[]){
    const {n,at}=bay(a,b);
    let start=0;
    const panel=(u,v)=>{
      const p=[at(u,-.095),at(v,-.095),at(v,.095),at(u,.095),at(u,-.095)];
      d.volume("Partitions",p,0,h,false);
      for(let t=u+.28;t<v-.12;t+=.44)plan("Wall hatch",[at(t-.09,-.095),at(t+.09,.095)]);
    };
    for(const [s,w,kind,zone,secure] of cuts){
      panel(start,s-w/2);
      door(at(s-w/2),at(s+w/2),kind,zone,secure);
      start=s+w/2;
    }
    panel(start,n);
  }
  if(!i){
    for(const x of [10,25,35,47]){
      put("flow",x,13.1,"Feed riser",90,2.04);
      put("leak",x,14.45,"Pipe trench");
    }
    for(const x of [12,30,48])put("light",x,16.82,"Service gallery",0,3.28);
    put("camera",6.32,14.76,"West manifold",5,2.85);
    put("gateway",53.8,17.1,"East manifold",180);
    return;
  }
  if(i===1){
    door([7,0],[11,0],"double","Entrance",true);
    door([27.5,4],[32.5,4],"shutter","Hall bay",true);
    door([48.5,0],[53.5,0],"shutter","Loading dock",true);
    put("intercom",6.63,-.15,"Entrance",270);
    put("camera",6.26,-.16,"Entrance",342,3.35,{tilt:-32,fov:90});
    put("camera",18.44,4.62,"Hall bay",32,3.35,{tilt:-10,fov:85});
    put("dome",30,17.55,"Filtration hall",0,5.01);
    put("dome",51,4.45,"Receiving",267,4.76,{tilt:-34});
    put("camera",59.5,.5,"Loading dock",153);
    for(const x of [23,30,37]){
      put("vibration",x-.68,7.68,"Feed pump",0,.98);
      put("flow",x,14.94,"Tank header",0,4.93);
      put("leak",x+.42,19.18,"Return tray");
    }
    for(const x of [26.5,33.5])for(const y of [10,20.5]){
      put("light",x,y,"Filtration hall",90,5.22);
    }
    put("gateway",18.22,17.44,"Filtration hall",0);
    put("air",41.78,12.7,"Filtration hall",180);
    put("sounder",18.22,6.45,"West stair",0);
    put("occupancy",51,11.6,"Test bench",0,4.9);
    put("meter",53.6,18.98,"Switchgear",270);
    put("relay",57.8,16.12,"Switchgear",90);
    put("smoke",45.3,21.6,"Switchgear",0,5.03);
    put("motion",59.6,23.6,"Switchgear",215);
    put("wifi",44.7,4.65,"Receiving",0,4.55);
    wall([42,8],[60,8],[[8,2.2,"double","Test bench"]]);
    wall([42,16],[60,16],[[3.45,1.15,"door","Switchgear",true]]);
  }
  if(i===2){
    put("motion",42.35,7.34,"Compute",0);
    put("smoke",46.2,13.41,"Compute",0,4.24);
    put("smoke",55.6,19.34,"Battery room",0,4.24);
    put("air",59.74,11.83,"Cold aisle",180);
    put("rack",58.1,12.45,"East distribution",180);
    put("meter",43.4,21.62,"Battery room");
    put("camera",59.65,15.7,"Compute",208);
    put("dome",29.68,5.05,"South catwalk",57,3.45);
    put("wifi",30,27,"North catwalk");
    put("beacon",29,15,"Crane trolley",0,3.62);
    wall([42,16],[60,16],[[3.45,1.15,"door","Battery room",true]]);
  }
  if(i<3){
    for(const x of [18,42]){
      wall([x,4],[x,28],i===1?[[5.3,1.65,"slide","Process access",true],[18.2,1.15,"door","Service hall"]]:
        [[1.26,1.72,"double","South catwalk",true],[22.8,1.18,"door","North catwalk"]]);
    }
  }
  if(i<=3){
    const names=[[],["Intake","Wet lab","Metering","Sample prep","Airlock","Control"],
      ["Meeting","Studio","Operations","Dispatch","Library","Network"],
      ["Analysis","Imaging","Calibration","Archive","Optics","Radio"]][i];
    wall([6,0],[6,24],[[4,1.16,"door",names[0]],[12,1.8,"double",names[1],true],[19.7,1.18,"door",names[2]]]);
    wall([12,0],[12,24],[[4,1.1,"door",names[3]],[11.8,1.55,"slide",names[4]],[19.75,1.1,"door",names[5],true]]);
    wall([0,8],[6,8]);wall([12,8],[18,8]);wall([0,16],[6,16]);wall([12,16],[18,16]);
    wall([0,24],[18,24],[[2.9,2.13,"double","Stair A"],[9.8,1.15,"door","Lift lobby"]]);
    wall([6,24],[6,32]);wall([12,24],[12,32],[[2.7,1,"door","Service riser"]]);
    if(i===3)wall([18,4],[18,28]);
    for(const x of [0,12])for(let row=0;row<3;row++){
      const y=row*8,n=row+(x===0?0:3),room=names[n];
      label(x+3,y+2.04,room.toUpperCase(),true);
      const layer=i===1?"Benchwork":"Consoles";
      for(const v of [y+3.68,y+5.48]){
        box(layer,x+1.2,v,x+4.8,v+.85,.78,.9,false);
        for(const u of [x+1.37,x+4.63]){
          line(layer,[u,v+.4,0],[u,v+.4,.78]);
          plan(layer,rect(u-.09,v+.31,u+.09,v+.49));
        }
        if(i===1){
          box(layer,x+1.52,v+.12,x+2.32,v+.73,.63,.91);
          plan(layer,ring(x+1.95,v+.46,.072,10));
          for(const u of [x+3.12,x+3.95])benchInstrument(d,u,v+.12);
          for(const u of [x+1.44,x+2.39]){
            box("Casework",u,v+.06,u+.66,v+.72,.04,.76);
            for(const z of [.27,.49,.71]){
              line("Casework",[u,v+.047,z],[u+.66,v+.047,z]);
              line("Casework",[u+.18,v+.024,z-.046],[u+.48,v+.024,z-.046]);
            }
          }
          for(const u of [x+1.26,x+4.74])line("Bench rails",[u,v+.8,.9],[u,v+.8,1.68]);
          box("Bench rails",x+1.2,v+.69,x+4.8,v+.81,1.55,1.68);
        }else{
          for(const u of [x+2.11,x+3.91]){
            box(layer,u-.43,v+.58,u+.43,v+.68,1.04,1.45);
            box(layer,u-.3,v+.1,u+.3,v+.31,.9,.93);
            tube(layer,u,v-.45,.33,.42,.5,12,3);
          }
        }
      }
      for(const u of [x+1.5,x+3.03,x+4.56]){
        box("Storage",u-.67,y+7.16,u+.67,y+7.78,0,2.34);
        plan("Storage",[[u-.67,y+7.16],[u,y+6.88],[u+.67,y+7.16]]);
      }
      put("light",x+3,y+4.9,room,0,h-.53);
      put(n%2?"air":"thermostat",x===0?5.82:12.18,y+2.42,room,x===0?180:0);
      if(n===1||n===4)put("occupancy",x+3,y+1.04,room,0,h-.28);
      if(n===2||n===5)put("blind",x===0?.15:17.85,y+2.02,room,90,3.21);
    }
    // Keep the lift threshold clear of the slide doors.
    wall([7.52,28],[7.52,31.85]);wall([10.48,28],[10.48,31.85]);
    wall([7.52,31.85],[10.48,31.85]);
    wall([7.52,28],[8.26,28]);wall([9.74,28],[10.48,28]);
    for(const u of [7.72,10.28])tube("Lift",u,30,.065,0,h,8,4);
    plan("Lift",[[7.52,28],[10.48,31.85]]);plan("Lift",[[10.48,28],[7.52,31.85]]);
    door([8.26,28],[9.74,28],"slide","Lift A");
    label(9,26.58,"LIFT",true);label(3,31,"ST 01",true);
    for(const x of [13.3,15.7])tube("Risers",x,29.6,.65,0,h);
    put("wifi",9,13.5,"West spine",0,h-.48);
    put("smoke",9,18.22,"West spine",0,h-.31);
    put("dome",i===2?6.48:9,i===2?24.63:23.25,"Lift lobby",i===2?50:269,h-.53,{tilt:i===2?-34:-21});
    put("gateway",12.24,26,"Service riser");
    put("relay",11.78,6,"West spine",180);
    put("sounder",.34,23.83,"Stair A",270);
  }
  if(i<=4){
    if(i<3)wall([48,24],[60,24],[[3,1.6,"slide","East lobby",true],[8.8,1.05,"door","Stair B"]]);
    if(i===2)door([48,26.05],[48,27.55],"slide","Catwalk bridge",true);
    if(i===3)door([50.25,24],[51.75,24],"slide","Cooling deck",true);
    wall([54,24],[54,32],[[.92,1.12,"door","Stair B"]]);
    label(57,31.62,"ST 02",true);
    label(51,26,i===4?"LOOKOUT":"LOBBY",true);
    put("exit",53.65,24.92,"Stair B",90,2.6);
    put("motion",48.25,31.72,"East lobby",315);
    if(i>=3){
      box("Consoles",48.65,29.7,53.4,30.52,.86,.96);
      for(const u of [49.37,50.98,52.56])box("Consoles",u-.54,30.24,u+.54,30.32,1.1,1.88);
      put("thermostat",53.85,28.56,"Lookout",180);
      put("wifi",50.59,28.44,"Lookout");
    }
  }
  if(i===1)approach(d,put);
  if(i===3){
    put("camera",59.74,23.76,"Cooling deck",241);
    for(const x of [46,55])for(const y of [4,16])put("vibration",x,y,"Cooling bank",0,2.82);
    put("flow",51.2,12,"Condenser loop",90,1.23);
  }
  if(i===4){
    tube("Masts",16,21,.059,0,1.75,12,3);
    box("Masts",15.7,20.7,16.3,21.3,0,.18);
    box("Inverter",2.52,20.98,3.78,21.58,0,1.98);
    put("weather",16,21,"Solar terrace");
    put("meter",3.15,20.9,"Inverter");
    put("camera",.42,31.2,"Solar terrace",311);
  }
  if(i===5){
    tube("Masts",59.33,29.67,.06,0,1.75,12,3);
    box("Masts",59.13,29.47,59.53,29.87,0,.14);
    put("beacon",51.6,28,"Mast",0,h-.2);put("weather",59.33,29.67,"Upper deck");
    put("gateway",53.75,25.85,"Telemetry");
  }
}
