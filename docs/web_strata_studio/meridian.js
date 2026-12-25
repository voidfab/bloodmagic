import {random,clamp,Stream,relief,frame,tau} from "./geometry.js";
import {Building} from "./architecture.js";

const river=x=>.126+.058*Math.sin(6.45*x+1.2)-.14*x;
const bank=(x,sign)=>river(x)+sign*(.062+.009*Math.cos(x*15));
const land=(x,y)=>y<bank(x,-1)-.012||y>bank(x,1)+.012;

function block(building,rng,x,y,w,d,height) {
  const {edges,windows,lit}=building;
  const shape=rng(),steps=height>.075?2+Math.floor(3*rng()):1;
  const size=height>.07?.64:.28+rng()*.24;
  let lo=.001;
  if(height>.11&&shape<.19){
    const points=Array.from({length:16},(_,i)=>[x+w*.48*Math.cos(i*tau/16),y+d*.48*Math.sin(i*tau/16)]);
    building.volume(points,lo,height,.42);
    for(let z=.009;z<height;z+=.006){
      for(let i=0;i<points.length;i++){
        const [u,v]=points[i];
        windows.vertex(u,v,z,rng()>.8?.83:.24);
      }
    }
  }else for(let i=0;i<steps;i++){
    const top=steps===1?height:i===0?height*.13:height*(.13+.87*i/(steps-1));
    building.box(x,y,w,d,lo,top,size,.17+rng()*.35);
    const glow=.47+rng()*.58;
    for(const side of [-1,1]){
      for(const dir of [0,1]){
        const width=dir?w:d;
        const face=(u,z)=>dir?[x+u,y+side*d/2,z]:[x+side*w/2,y+u,z];
        if(height>.067){
          for(let u=-width/2+.003;u<width/2-.001;u+=.003){
            edges.line(face(u,lo),face(u,top),shape>.58?.21:.079);
          }
        }
        const floors=Math.floor((top-lo)/.0031);
        for(let k=0;k<floors;k++){
          const z=lo+.0015+k*.0031;
          if(height>.045&&k%4===0)
            edges.line(face(-width/2,z),face(width/2,z),shape<.43?.26:.09);
          if(rng()<.26)continue;
          const row=rng();
          for(let u=-width/2+.0015;u<width/2-.0009;u+=.0024){
            if(rng()>.46)continue;
            const [a,b]=face(u,z);
            const intensity=(.14+.85*row)*glow;
            (rng()<.24?lit:windows).vertex(a,b,z,intensity*(height>.06?1.24:1));
          }
        }
      }
    }
    w*=.81;d*=.82;lo=top;
  }
  if(w>.007&&d>.007){
    building.box(x-w*.08,y,w*.48,d*.34,height,height+.0028,.29,.4);
    if(rng()<.38)building.box(x+w*.25,y-d*.22,w*.23,d*.27,height,height+.0014,.22,.36);
  }
  if(height>.102){
    const h=height+.005+rng()*.036;
    edges.line([x,y,height],[x,y,h],1);
    lit.vertex(x,y,h,2.4);
  }
}

function district(b,rng,roads,lights,plants){
  let total=0,top=.0,mark;
  const n=24,s=1/n;
  const park=(x,y)=>x>-.235&&x<-.14&&y<-.07&&y>-.27;
  function traffic(x,y,along,intensity){
    const point=t=>[x+(along?t:0),y+(along?0:t),.001];
    if(!land(x,y)||!land(...point(s)))return;
    roads.line(point(0),point(s),intensity);
    for(let p=.002;p<s;p+=.004){
      if(rng()<.29)lights.vertex(...point(p),intensity*(.84+rng()));
    }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const left=i*s-.5,back=j*s-.5,x=left+s/2,y=back+s/2;
    traffic(left,back,true,j%4===0?.7:.32);
    traffic(left,back,false,i%6===0?.63:.25);
    if(!land(x,y))continue;
    const cbd=Math.exp(-(((x-.036)*5.7)**2+((y+.085)*6.9)**2));
    const secondary=Math.exp(-(((x+.29)*7.2)**2+((y+.22)*9.4)**2));
    const center=Math.exp(-(((x-.27)*10.5)**2+((y-.236)*9.3)**2));
    const weight=cbd+.54*secondary+.39*center;
    if(park(x,y)||rng()<.048){
      for(let k=0;k<175;k++)
        plants.vertex(x+(rng()-.5)*s*.83,y+(rng()-.5)*s*.85,.002+rng()*.006,rng()*.7);
      continue;
    }
    const dx=weight>.55||rng()<.5?1:2,dy=weight>.57&&rng()>.4?1:2;
    const lotX=(s-.006)/dx,lotY=(s-.006)/dy;
    for(let u=0;u<dx;u++)for(let v=0;v<dy;v++){
      const a=x+lotX*(u+.5-.5*dx),h=y+lotY*(v+.5-.5*dy);
      if(!land(a,h)||rng()<.05)continue;
      const w=lotX*(.63+.28*rng()),d=lotY*(.61+.30*rng());
      let z=.004+.017*rng()**1.8+weight*(.026+.228*rng()**2.2);
      if(i===12&&j===9)z=.292;
      if(i===13&&j===10)z=.226;
      if(i===10&&j===11)z=.205;
      block(b,rng,a,h,w,d,z);
      total++;
      if(z>top){top=z;mark=[a+.5,h+.5];}
    }
  }
  return {total,mark};
}

function waterLights(){
  const glints=new Stream(),rng=random(171);
  for(let col=0;col<440;col++){
    const x=col/440-.5;
    const power=rng()**3;
    const width=bank(x,1)-bank(x,-1);
    for(let i=0;i<34;i++){
      const t=rng(),y=bank(x,-1)+t*width;
      const u=x+(rng()-.5)*.012;
      const length=.0008+rng()*.0035;
      glints.line([u,y,0],[u+length,y,0],power*(1-t)**2*.74);
    }
  }
  return glints.array();
}

function crossing(b,x,suspension) {
  const mid=river(x),z=suspension?.022:.012,d=.095,w=suspension?.009:.006;
  b.box(x,mid,w*2,d*2,z-.003,z,.75);
  for(const side of [-1,1]){
    const u=x+w*side;
    b.path.line([u,mid-d,z],[u,mid+d,z],1);
    for(let k=-25;k<=25;k++)b.lit.vertex(u,mid+k*d/25,z+.001,1.2);
    if(suspension){
      for(const end of [-1,1]){
        b.box(u,mid+end*.052,.0045,.006,0,.087,.83);
        b.edges.line([x-w,mid+end*.052,.078],[x+w,mid+end*.052,.078],.9);
        b.edges.line([u,mid+end*d,z],[u,mid+end*.052,.086],.93);
        b.lit.vertex(u,mid+end*.052,.088,1.9);
      }
      const cable=t=>[u,mid+t*.052,.033+t*t*.053];
      for(let i=-14;i<14;i++){
        b.edges.line(cable(i/14),cable((i+1)/14),.95);
        b.edges.line([u,mid+i*.052/14,z],cable(i/14),.58);
      }
    }
  }
}

function embankment(b,rng,roads,lights,water){
  for(const side of [-1,1])for(let i=0;i<600;i++){
    const x=i/600-.5,u=(i+1)/600-.5,y=bank(x,side);
    for(const offset of [0,.003,.012])
      roads.line([x,y+offset*side,.001],[u,bank(u,side)+offset*side,.001],offset===0?1:.35);
    if(!(i%3))lights.vertex(x,y,.002,1);
    if(side>0&&i<270&&i%27===0)b.box(x,y-.01,.010,.042,0,.003,.55,.22);
  }
  for(let i=0;i<20000;i++){
    const x=rng()-.5,y=river(x)+(rng()-.5)*.125;
    water.vertex(x,y,0,.08+.65*rng()**4);
  }
  crossing(b,-.333,false);crossing(b,-.083,true);crossing(b,.25,false);
}

export function meridian(kernel){
  const rng=random(502),b=new Building();
  const roads=new Stream(),water=new Stream(),lights=new Stream(),plants=new Stream();
  const {total,mark}=district(b,rng,roads,lights,plants);
  embankment(b,rng,roads,lights,water);
  const n=513,z=kernel.envelope(n,[b.faces.array()]);
  const high=z.reduce((a,b)=>Math.max(a,b),0);
  return {id:"meridian",number:"02",title:"Meridian",subtitle:"Estuary district",source:"Generated",
    details:"A fictional river port. The profile follows a grid of the highest roofs and bridge decks above the water datum. Street lights and aerials are excluded from the measurement.",
    stats:total.toLocaleString("en-US")+" buildings · 3 bridges · 3 m roof grid",valueLabel:"Surface",
    n,z,span:1536,high,interval:18,mark,palette:"pearl",yaw:.448,pitch:.318,
    layers:["Street lights","Structures","Roads"],built:true,
    groups:[
      {role:"base",type:"lines",vertices:frame(0),offset:-.28},
      {role:"water",type:"points",vertices:water.array(),offset:-.28},
      {role:"glints",type:"lines",vertices:waterLights(),offset:-.28},
      {role:"roads",type:"lines",vertices:roads.array(),offset:-.28},
      {role:"trees",type:"points",vertices:plants.array()},
      ...b.groups(),
      {role:"traffic",type:"points",vertices:lights.array(),offset:.29},
      {role:"cells",type:"mesh",...relief(z,n)}
    ]};
}
