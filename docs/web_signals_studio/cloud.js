import {$,clamp,dim,hot,surface,white} from "./drawing.js";
import {echoes} from "./echoes.js";
import {nearest} from "./volume.js";
import {css,ramp} from "./raster.js";

const rad=Math.PI/180;
const defaults=()=>({yaw:119,pitch:23,zoom:1,min:24,cut:false,vertical:12});

export function camera(w,h,d,theta,state){
  const yaw=state.yaw*rad,pitch=state.pitch*rad,axis=theta*rad;
  const vertical=state.vertical;
  const ex=Math.cos(yaw),ey=-Math.sin(yaw);
  const depth=Math.sin(pitch),lift=Math.cos(pitch);
  const scale=state.zoom*Math.max(.05,Math.min((w-44)/310,(h-130)/(320*depth+12*vertical*lift)));
  const x0=w/2,y0=h/2+scale*4.75*vertical*lift;
  const side=state.cut?(Math.sin(yaw-axis)>=0?1:-1):0;
  function point(a,r,z=0){
    const x=r*Math.sin(a*rad),y=r*Math.cos(a*rad);
    return [x0+scale*(ex*x+ey*y),y0-scale*(depth*(ex*y-ey*x)+z*vertical*lift)];
  }
  return {w,h,d,x0,y0,scale,ex,ey,depth,lift,axis,side,vertical,point};
}

function overlay(g,view,field,state,section){
  const {c,w,h,line,ring,text,box}=g;
  const {point,x0,y0,scale,depth}=view;
  const {theta,dist,height}=field,small=w<600;
  const stroke=(r,z,colour,dashed)=>{
    c.save();if(dashed)c.setLineDash([3,5]);
    c.beginPath();c.ellipse(x0,point(0,0,z)[1],scale*r,scale*r*depth,0,0,Math.PI*2);
    c.strokeStyle=colour;c.lineWidth=.9;c.stroke();c.restore();
  };
  stroke(150,6,"#9ab9ce33",true);
  stroke(150,12,"#9ab9ce45",false);
  for(const a of [0,90,180,270])line(...point(a,150),...point(a,150,12),"#bdd3df38");
  stroke(50,0,"#c5e7ff54",true);stroke(100,0,"#c5e7ff54",true);
  stroke(150,0,"#8aa0add0",false);
  for(let a=0;a<360;a+=5){
    const major=a%30===0;
    line(...point(a,151),...point(a,major?155:152.5),major?"#afc2cb":"#527180");
    if(a%90===0){
      const [x,y]=point(a,161);
      text(["N","E","S","W"][a/90],x,y,white,"center",small?9:11);
    }
  }
  const top=12;
  const face=[point(theta,-150),point(theta,150),point(theta,150,top),point(theta,-150,top)];
  if(state.cut){
    c.beginPath();for(const [x,y] of face)c.lineTo(x,y);
    c.closePath();c.fillStyle="#fbb36b08";c.fill();
    c.save();c.setLineDash([3,4]);
    for(let i=1;i<4;i++)line(...face[i],...face[(i+1)%4],"#ffbd6e99");
    for(const z of [3,6,9])line(...point(theta,-150,z),...point(theta,150,z),"#e4ebf023");
    c.restore();
    // Draw only sampled gates on the cut face. Unobserved air stays empty.
    const sin=Math.sin(theta*rad)*view.ex+Math.cos(theta*rad)*view.ey;
    const cos=Math.cos(theta*rad)*view.ex-Math.sin(theta*rad)*view.ey;
    c.save();c.globalAlpha=.88;
    for(const path of section){
      const {pos,codes,sign}=path;
      for(let i=0;i<codes.length;i++){
        const z=pos[2*i+1];
        if(z>top)break;
        const code=codes[i];if(!code||code/2-33<state.min||z<0)continue;
        const distance=pos[2*i]*sign;
        const x=x0+view.scale*sin*distance,y=y0-view.scale*(view.depth*cos*distance+z*view.vertical*view.lift);
        box(x-.7,y-1,1.4,2,css[code]);
      }
    }
    c.restore();
  }
  line(...face[0],...face[1],"#0a1118d0",2.5);line(...face[0],...face[1],hot,1);
  for(const pt of face.slice(0,2))ring(...pt,2.5,hot,1,hot);
  line(...point(theta,0),...point(theta,0,top),"#ccdcecb0");
  for(let z=0;z<=top;z+=3){
    const [x,y]=point(theta,0,z);
    line(x-3,y,x+3,y,white);
    if(!small&&z%6===0&&z>0)text(z+" km",x+8,y,white,"left",10);
  }
  ring(x0,y0,4,white,1.3,"#070809");
  const pt=point(theta,dist);
  ring(...pt,3,hot,1,"#070809");
  if(height!=null&&height>=0&&height<=top){
    const cursor=point(field.bearing,field.ground,height);
    line(...pt,...cursor,"#ffffffa3");
    ring(...cursor,7,"#060c10",3);ring(...cursor,7,white,1.4);
    if(field.dbz!=null&&field.dbz<state.min)ring(...cursor,2,hot,1.1);
  }
  if(!small){
    const x=w/2-92,y=h-56;
    for(let i=0;i<=100;i++){
      const j=4*(66+i);
      box(x+i*1.84,y,2.3,5,"rgb("+ramp[j]+","+ramp[j+1]+","+ramp[j+2]+")");
    }
    for(let i=0;i<=5;i++)text(i*10,x+i*36.8,y+16,dim,"center",9);
    line(x+state.min*3.68,y-4,x+state.min*3.68,y+9,white);
  }
}

export function cloudView(kernel,failed){
  const canvas=$("cloud"),axes=$("axes");
  let state=defaults(),plot,available=true,volume,field,section;
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,depth:false});
  if(!gl)throw Error("3D requires WebGL 2.");
  plot=echoes(gl,ramp);
  canvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();available=false;failed("3D paused. The plan remains available.");
  });
  canvas.addEventListener("webglcontextrestored",()=>{
    try{plot=echoes(gl,ramp);available=true;$("volumeView").disabled=false;$("volumeView").removeAttribute("title")}
    catch(e){failed(e.message)}
  });

  function render(target){
    if(!available||!volume||!target&&axes.hidden)return;
    const g=surface(target??axes);
    const {w,h,d}=g;
    const view=camera(w,h,d,field.theta,state);
    const cols=Math.round(w*d),rows=Math.round(h*d);
    if(canvas.width!==cols)canvas.width=cols;
    if(canvas.height!==rows)canvas.height=rows;
    plot(volume,view,state.min);
    if(target)g.c.drawImage(canvas,0,0,w,h);
    overlay(g,view,field,state,section);
    if(target)render();
  }
  let next=0;
  function schedule(){
    if(next)return;
    next=requestAnimationFrame(()=>{next=0;render()});
  }
  function sync(){
    $("floor").value=state.min;
    $("floorValue").textContent=state.min+" dBZ";
    $("clipped").setAttribute("aria-pressed",String(state.cut));
    $("vertical").value=state.vertical;
  }
  $("floor").oninput=e=>{state.min=Number(e.target.value);sync();schedule()};
  $("vertical").onchange=e=>{state.vertical=Number(e.target.value);schedule()};
  $("clipped").onclick=()=>{state.cut=!state.cut;sync();schedule()};
  $("home").onclick=()=>{state=defaults();sync();schedule()};
  let down;
  function rotate(yaw,pitch){
    state.yaw=(yaw%360+360)%360;
    state.pitch=clamp(pitch,7,83);
    schedule();
  }
  axes.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    axes.setPointerCapture(e.pointerId);
    down={x:e.clientX,y:e.clientY,...state};
  };
  axes.onpointermove=e=>{
    if(!axes.hasPointerCapture(e.pointerId))return;
    rotate(down.yaw-(e.clientX-down.x)*.35,down.pitch+(e.clientY-down.y)*.22);
  };
  axes.ondblclick=()=>$("home").click();
  function zoom(factor){state.zoom=clamp(state.zoom*factor,.65,3);schedule()}
  axes.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();zoom(Math.exp(-e.deltaY*.0016));
  },{passive:false});
  axes.onkeydown=e=>{
    if(e.key==="+"||e.key==="=")zoom(1.15);
    else if(e.key==="-")zoom(1/1.15);
    else if(e.key.startsWith("Arrow"))rotate(state.yaw+(e.key==="ArrowLeft"?-3:e.key==="ArrowRight"?3:0),
      state.pitch+(e.key==="ArrowUp"?3:e.key==="ArrowDown"?-3:0));
    else return;
    e.preventDefault();
  };
  sync();
  return {
    draw(data,reading){
      if(volume!==data||field.theta!==reading.theta){
        section=[];
        for(const s of data.slices)for(const sign of [-1,1]){
          const i=nearest(s,reading.theta+(sign<0?180:0));
          const pos=kernel.beam(s.el[i],s.offset,s.step,s.cols);
          section.push({pos,codes:s.codes.subarray(i*s.cols,(i+1)*s.cols),sign});
        }
      }
      volume=data;field=reading;render();
    },
    report:()=>({...state,ceilingKm:12}),
    print:render
  };
}
