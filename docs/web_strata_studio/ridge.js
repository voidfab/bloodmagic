import {random,clamp,tau,Stream,relief,frame} from "./geometry.js";

function canopy(kernel,field,n,random){
  const points=new Stream(540000);
  let trees=0;
  for(let i=0;i<5000;i++){
    const x=random()-.5,y=random()-.5;
    const z=kernel.height(x,y);
    const k=Math.round((y+.5)*(n-1))*n+Math.round((x+.5)*(n-1));
    const light=field.vertices[4*k+3];
    // Clear the floodplain and expose the rock on the high ridges.
    const patch=Math.sin(x*17+Math.sin(y*23))+Math.cos(y*20-x*9)+Math.cos(x*53+y*21)*.57;
    if(z<.009||z>.18+patch*.013||random()>.46+patch*.21)continue;
    const h=(.017+.055*random()**1.4)*clamp((.215-z)*8,.45,1);
    const r=h*(.13+random()*.067), lean=(random()-.5)*.07*h;
    const b=.32+.56*light+.32*random();
    trees++;
    for(let j=0;j<19;j++)points.vertex(x+lean*j/18,y,z+h*j/18,b*(.17+.35*j/18));
    // Branches in staggered whorls. Their lit tips separate nearby crowns.
    const branches=20+Math.round(h*440);
    let angle=random()*tau;
    for(let j=0;j<branches;j++){
      const f=j/branches;
      const crown=.18+.82*f;
      const length=r*(1-f)**.74*(.58+random()*.5);
      angle+=2.4+(random()-.5)*.5;
      const ca=Math.cos(angle),sa=Math.sin(angle);
      const brightness=b*(.51+.50*f-.32*ca-.14*sa);
      for(let p=0;p<6;p++){
        const t=(p+random())/6;
        const dx=length*t,dy=(random()-.5)*.44*length;
        points.vertex(x+lean*crown+dx*ca-dy*sa,y+dx*sa+dy*ca,z+h*crown-.33*dx+h*(random()-.5)*.051,
          brightness*(.31+.72*random()+.3*t));
      }
    }
  }
  return {trees,vertices:points.array()};
}

export function ridge(kernel){
  const n=385,z=kernel.ridge(431,n),rng=random(917);
  const mesh=relief(z,n),trees=canopy(kernel,mesh,n,rng);
  const soil=new Stream(680000),wall=new Stream(184000);
  for(let j=0;j<740;j++)for(let i=0;i<740;i++){
    const x=(i+rng())/740-.5,y=(j+rng())/740-.5;
    const k=Math.round((y+.5)*(n-1))*n+Math.round((x+.5)*(n-1));
    const h=kernel.height(x,y),light=mesh.vertices[k*4+3];
    if(h===0 && rng()<.73)continue;
    soil.vertex(x,y,h+.0007*rng(),h===0?.22+.4*rng():light*(.42+1.36*rng()));
  }
  for(let side=0;side<4;side++)for(let i=0;i<=512;i++){
    const t=i/512-.5;
    const x=side<2?t:side===2?-.5:.5,y=side>=2?t:side===0?-.5:.5;
    const height=kernel.height(x,y),luma=.25+rng()*.62;
    for(let j=0;j<85;j++){
      const f=(j+.12*rng())/85,depth=height*(1-f)-.135*f;
      const vein=Math.sin(110*depth+height*13+2*Math.sin(13*t));
      wall.vertex(x,y,depth,luma*(.06+rng()*.35+.50*(1-f)**6+.55*Math.max(0,vein)**6));
    }
  }
  return {id:"blackpine",title:"Blackpine",subtitle:"Alpine catchment",number:"01",source:"Generated",n,z,
    details:"A synthetic drainage basin. The channel is the height datum. Tree crowns are illustrative, and the dotted cut face marks the edge of the model. Tap the terrain to move the west–east section.",
    yaw:-.62,pitch:.525,span:640,interval:8,high:z.reduce((a,b)=>Math.max(a,b),0),
    mark:[.296,.29],palette:"blue",layers:["Canopy","Relief","Isolines"],
    trees:trees.trees,groups:[
    {role:"foot",type:"lines",vertices:frame(-.135)},
    {role:"wall",type:"points",vertices:wall.array()},
    {role:"ground",type:"mesh",...mesh},
    {role:"soil",type:"points",vertices:soil.array()},
    {role:"crown",type:"points",vertices:trees.vertices},
  ]};
}
