// Original metric reference drawing. All four sheets are ordinary editable
// levels. The same profiles drive the demo, imported drawings and hand traces.
import {level,project,rect} from "./geometry.js";

const X=[0,6,12,18,24],Y=[0,8,16,24,32,40];
const ring=(x,y,r,n=28)=>Array.from({length:n+1},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)]);

function build(name,z,height,i){
  const l=level(name,z,height);
  l.source="Pier 09  /  S-10"+(i+1);
  l.axes={x:X,y:Y,extent:[i===3?0:-4.8,0,i<2?30:24,40]};
  const draw=(layer,role,points,detail=false,extra={})=>{
    if(!l.layers.some(m=>m.name===layer))l.layers.push({name:layer,role:"source",visible:true});
    l.strokes.push({layer,role,points,detail,...extra});
  };
  const label=(x,y,text,small=false)=>l.labels.push({x,y,text,small});
  const base=(points,d=false)=>draw("Steel","deck",points,d);
  const guide=points=>draw("Detail","guide",points,true);
  const plate=(x,y,u,v)=>draw("Platforms","deck",rect(x,y,u,v));
  const post=(x,y)=>{
    draw("Columns","post",[[x,y]]);
    guide(rect(x-.34,y-.34,x+.34,y+.34));
  };
  const rail=(a,b,sa=0,sb=1,d=false)=>draw("Bracing","brace",[a,b],d,{start:sa,end:sb});
  const cross=(a,b)=>{rail(a,b);rail(b,a);};
  const steps=(x,y,w,t,reverse=false)=>{
    const a=reverse?y+t:y,b=reverse?y:y+t;
    const edge=k=>[k,a],top=k=>[k,b];
    for(const k of [x,x+w])rail(edge(k),top(k),0,.5);
    for(let j=0;j<=14;j++){
      const v=a+(b-a)*j/14;
      rail([x,v],[x+w,v],j/28,j/28,true);
    }
    guide([[x+w/2,a],[x+w/2,b]]);
  };
  if(i<3){
    // The main bay is column-free between the two side aisles.
    for(const y of Y)for(const x of X){
      if(x===12&&y>0&&y<40)continue;
      post(x,y);
    }
    for(const x of [0,24]){
      for(const y of [0,32])cross([x,y],[x,y+8]);
      base([[x,0],[x,40]]);
    }
    for(const y of [0,40]){
      for(const x of [0,18])cross([x,y],[x+6,y]);
      base([[0,y],[24,y]]);
    }
    // Staggered stair flights, landing and perimeter posts in a service tower.
    plate(-4.8,24,0,25.6);
    base([[-4.8,25.6],[-4.8,32],[0,32],[0,25.6]]);
    for(const x of [-4.8,-.3])for(const y of [24,32])post(x,y);
    cross([-4.8,24],[-4.8,32]);
    steps(-4.38,25.6,1.85,5.1);
    for(let j=0;j<=14;j++){
      const y=30.7-j*5.1/14;
      rail([-2.32,y],[-.47,y],.5+j/28,.5+j/28,true);
    }
    rail([-2.32,30.7],[-2.32,25.6],.5,1);
    rail([-.47,30.7],[-.47,25.6],.5,1);
    rail([-4.5,30.7],[-.3,30.7],.5,.5);
    label(-2.4,31.4,"ST 01",true);
    for(const y of Y.slice(0,-1)){
      for(const x of [0,24]){
        const d=x===0?1:-1;
        guide([[x+d*.22,y],[x+d*.22,y+8]]);
        if(x===0&&y===24)continue;
        for(let k=1;k<8;k++)guide([[x,y+k-.14],[x+d*.22,y+k+.14]]);
      }
    }
  }
  if(i<2){
    for(const y of [8,16,24])post(30,y);
    plate(24,8,30,24);
    cross([30,16],[30,24]);
    for(const y of [8,24])base([[24,y],[30,y]]);
    for(let k=0;k<3;k++){
      const y=9.4+k*4.7;
      guide(rect(25.4,y,28.5,y+3));
      for(let j=1;j<9;j++)guide([[25.4,y+j*.33],[28.5,y+j*.33]]);
      guide([[28.8,y],[29.5,y+1.5],[28.8,y+3]]);
    }
    label(27,23.1,"BAY 3",true);
  }
  if(i===0){
    plate(0,0,24,40);
    for(const x of [7.5,16.5]){
      draw("Tracks","deck",[[x,-3],[x,40]]);
      draw("Tracks","deck",[[x+.45,-3],[x+.45,40]]);
      for(let y=-3;y<40;y+=.65)guide([[x-.18,y],[x+.64,y]]);
    }
    for(const x of [3,21])for(const y of [4,12,20,28,36]){
      guide(rect(x-1.35,y-1.65,x+1.35,y+1.65));
      base(ring(x,y,.86),true);
      for(const dx of [-1,1])for(const dy of [-1,1])guide(ring(x+dx,y+dy,.1,8));
    }
    for(const y of [0,40])for(const x of [0,18])draw("Frames","frame",[[x,y],[x+6,y]]);
    label(12,30,"HIGH BAY");
    label(12,9,"RAIL PIT");
  }
  if(i===1){
    for(const [x,u] of [[0,6],[18,24]]){
      plate(x,0,u,40);
      for(let j=1;j<20;j++)base([[x,j*2],[u,j*2]],true);
      for(const k of [x+.4,u-.4])base([[k,0],[k,40]],true);
      for(const y of Y.slice(0,-1)){
        guide(rect(x+.7,y+.6,u-.7,y+7.4));
        for(let h=0;h<4;h++){
          const a=x+1.1+h*1.2;
          guide([[a,y+.6],[a,y+7.4]]);
        }
      }
    }
    plate(6,0,18,5);
    plate(6,35,18,40);
    for(const y of [1,4,36,39])base([[6,y],[18,y]],true);
    for(const k of [6,18])for(const x of [k-.15,k+.15]){
      base([[x,5],[x,35]]);
      rail([x,5],[x,35],.21,.21,true);
    }
    for(const y of [5,35])base([[6,y],[18,y]]);
    for(const y of [5.4,34.6])guide([[6,y],[18,y]]);
    for(const u of [6,18])for(let y=6;y<35;y+=1.5)guide(rect(u-.23,y-.08,u+.23,y+.08));
    // Two transfer girders, crossheads and access covers.
    for(const y of [11,28]){
      plate(5.3,y,18.7,y+2);
      for(const x of [6.6,7.1,16.9,17.4])base([[x,y],[x,y+2]],true);
      for(let j=0;j<9;j++){
        const x=7.5+j;
        guide([[x,y],[x+1,y+2],[x+1,y]]);
      }
      guide(rect(10.4,y-.25,13.6,y+2.25));
      base(ring(12,y+1,.67),true);
      guide(ring(12,y+1,.48));
    }
    for(const y of [2.5,37.5])for(const x of [8,16]){
      guide(rect(x-1,y-1,x+1,y+1));
      guide(ring(x,y,.8));
      guide([[x-.9,y],[x+.9,y]]);
      guide([[x,y-.9],[x,y+.9]]);
    }
    label(12,21,"OPEN TO BELOW");
    label(12,19.4,"12 000 × 30 000",true);
    label(12,37.5,"TD 02",true);
    label(12,2.5,"TD 01",true);
  }
  if(i===2){
    for(const x of [0,22.4,5.2,17.2]){
      plate(x,0,x+(x===0||x===22.4?1.6:1),40);
      for(let j=0;j<40;j++)guide([[x,j],[x+1,j]]);
    }
    for(const y of [0,38.4])plate(1.6,y,22.4,y+1.6);
    for(const y of [13,27]){
      plate(5,y,19,y+2);
      for(const v of [y,y+2]){
        for(let j=0;j<7;j++){
          const x=5+j*2;
          rail([x,v],[x+2,v],j%2*.3,(1-j%2)*.3);
        }
        rail([5,v],[19,v],.3,.3);
      }
      guide(rect(11,y-.6,13,y+2.6));
      guide(ring(12,y+1,.68));
    }
    label(12,20,"CRANE RAIL");
  }
  if(i===3){
    // Three pitched trusses at every grid line. Web members meet at the
    // same normalized heights used by the top chords.
    for(const y of Y){
      base([[0,y],[24,y]]);
      for(const x of [0,8,16]){
        for(let j=0;j<4;j++){
          const a=x+2*j,b=a+2,za=1-Math.abs(2-j)*.4,zb=1-Math.abs(1-j)*.4;
          rail([a,y],[b,y],za,zb);
          rail([a,y],[b,y],j%2?za:0,j%2?0:zb,true);
          if(j===2)rail([a,y],[a,y],0,1,true);
        }
      }
    }
    for(let j=0;j<=12;j++){
      const x=j*2,z=1-Math.abs(j%4-2)*.4;
      rail([x,0],[x,40],z,z,j%2===1);
    }
    for(const x of [0,8,16])for(const y of [0,32]){
      base([[x,y],[x+8,y+8]],true);base([[x,y+8],[x+8,y]],true);
    }
    label(12,20,"TRUSS GRID");
  }
  return l;
}

export function example(){
  return {...project("Pier 09 · Transfer hall"),active:1,levels:[
    build("Process hall",0,5.6,0),build("Transfer deck",5.6,4.2,1),
    build("Gantry walk",9.8,4.2,2),build("Roof truss",14,3.6,3)
  ]};
}
