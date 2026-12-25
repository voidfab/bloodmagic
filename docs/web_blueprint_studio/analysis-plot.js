import {mono,display} from "../web_map_studio/atlas.js";
import {sampleMesh,world,section} from "../web_map_studio/terrain-analysis.js";
import {clamp} from "./geometry.js";
import {GroundView} from "./ground-view.js";
import {paintSurface} from "./analysis-canvas.js";
import {viewport,rad} from "./render.js";
import {tones,surfaceTexture,rayColor} from "./analysis-color.js";

const {cut,fill,muted,white,highlight}=tones;
export function label(c,text,x,y,color=muted,align="left",size=11,head=false){
  c.font=head?"600 "+size+"px "+display:size+"px "+mono;
  c.fillStyle=color;c.textAlign=align;c.textBaseline="middle";c.fillText(text,x,y);
}
function line(c,a,b,color,weight=1){
  if(!a||!b)return;
  c.strokeStyle=color;c.lineWidth=weight;
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
}
function outline(c,points,color,weight=1,close=false){
  c.strokeStyle=color;c.lineWidth=weight;c.beginPath();
  let active=false;
  for(const p of points){
    if(!p){active=false;continue;}
    if(active)c.lineTo(...p);else c.moveTo(...p);
    active=true;
  }
  if(close)c.closePath();
  c.stroke();
}
function back(c,w,h){
  c.fillStyle="#080d11";c.fillRect(0,0,w,h);c.beginPath();
  for(let i=w/2%40;i<w;i+=40){c.moveTo(i,0);c.lineTo(i,h);}
  for(let j=h/2%40;j<h;j+=40){c.moveTo(0,j);c.lineTo(w,j);}
  c.lineWidth=.6;c.strokeStyle="#172228";c.stroke();
}

function frame(scene,grid,v,w,h,tilt,lo,hi){
  const {x,y,cell}=grid,X=x+cell*(grid.w-1),Y=y+cell*(grid.h-1);
  const {az,el}=tilt;
  const m=scene.kernel.project3d(Float64Array.of(1,0,0,0,1,0,0,0,1),az,el);
  const project=(x,y,z=0)=>[m[0]*x+m[3]*y+m[6]*z,m[1]*x+m[4]*y+m[7]*z];
  const corners=[[x,y],[X,y],[X,Y],[x,Y]];
  const bx=[],by=[];
  for(const corner of corners)for(const z of [lo,hi]){
    const [a,b]=project(...corner,z);bx.push(a);by.push(b);
  }
  const r=Math.min(40,.08*w,.085*h);
  v.frame(w,h,[Math.min(...bx),Math.min(...by),Math.max(...bx),Math.max(...by)],r,r);
  const screen=(...p)=>v.screen(project(...p));
  return {matrix:m,v,screen,w,h,az,el,corners,project,planes:[]};
}

function skirt(c,f,grid,base){
  const {w,h,heights:z}=grid;
  const {screen,az}=f;
  const side=(start,step,n)=>{
    const top=[],bottom=[];
    for(let j=0;j<n;j++){
      const i=start+j*step,xy=world(grid,i);
      if(!Number.isFinite(z[i])){top.push(null);bottom.push(null);continue;}
      top.push(screen(...xy,z[i]));bottom.push(screen(...xy,base));
    }
    for(let i=0;i<n;){
      if(!top[i]){i++;continue;}
      const a=i;
      while(i<n&&top[i])i++;
      if(i<=a+1)continue;
      const path=[...top.slice(a,i),...bottom.slice(a,i).reverse()];
      outline(c,path,"#344854",1,true);
      c.fillStyle=step===1?"#101f28":"#0c1a20";c.fill();
      c.save();c.clip();
      for(let t=a;t<i;t++)line(c,top[t],bottom[t],t%5?"#31434c":"#48717f",.65);
      c.restore();
    }
  };
  side(Math.cos(az)>0?0:(h-1)*w,1,w);
  side(Math.sin(az)>0?w-1:0,w,h);
}

// Keep the wireframe hierarchy legible over the scalar field. Draw
// structural outlines first and device detail only when zoomed in.
function site(c,f,scene,full,levelIndex){
  const {v,az,el}=f;
  c.save();c.translate(v.x,v.y);c.scale(v.k,v.k);
  const pens=[new Path2D(),new Path2D(),new Path2D()];
  for(const [i,g] of scene.parts.entries()){
    const level=scene.doc.levels[i];
    if(!level.visible||!full&&i!==levelIndex)continue;
    if(!full){
      for(const p of g.paths){
        if(p.role==="guide")continue;
        const pen=pens[p.detail?0:2];
        for(const [j,xy] of p.points.entries()){
          const q=f.project(...xy,0);
          if(j)pen.lineTo(...q);else pen.moveTo(...q);
        }
      }
      continue;
    }
    const xyz=scene.kernel.project3d(g.xyz,az,el);
    for(let j=0;j<g.structure;j++){
      const path=level.strokes[g.owners[j]];
      if(path.detail&&v.k<4)continue;
      const pen=pens[path.detail?0:i===levelIndex?2:1],k=j*6;
      pen.moveTo(xyz[k],xyz[k+1]);pen.lineTo(xyz[k+3],xyz[k+4]);
    }
    if(v.k>8)for(let j=g.structure*6;j<xyz.length;j+=6){
      pens[0].moveTo(xyz[j],xyz[j+1]);pens[0].lineTo(xyz[j+3],xyz[j+4]);
    }
  }
  for(let i=0;i<3;i++){
    c.lineWidth=[.62,.86,1.15][i]/v.k;
    c.strokeStyle=["#c9eff435","#c8e6ef68","#f0fdfac4"][i];c.stroke(pens[i]);
  }
  c.restore();
}

function fence(c,grid,screen,ring,zAt){
  const points=[];
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    if(a[0]===b[0]&&a[1]===b[1])continue;
    // Clip long edges to this window before sampling their heights.
    const clipped=clipEdge(grid,a,b);
    if(!clipped){points.push(null);continue;}
    if(clipped[0]!==a)points.push(null);
    for(const {xy,z} of section(grid,...clipped))points.push(z==null?null:screen(...xy,z));
  }
  outline(c,points,"#0a1119bb",3);
  outline(c,points,"#ffe0a8ed",1.25);
  if(!zAt)return;
  const design=[];
  for(const xy of ring){
    const z=sampleMesh(grid,xy);
    if(z===null){design.push(null);continue;}
    const a=screen(...xy,z),b=screen(...xy,zAt(...xy));
    design.push(b);line(c,a,b,"#ffe6b7",1);
    c.fillStyle="#ffdaa2";c.fillRect(b[0]-2,b[1]-2,4,4);
  }
  c.setLineDash([5,4]);outline(c,design,"#ffdb9bd9",1.35,design.every(Boolean));c.setLineDash([]);
}
function clipEdge(g,a,b){
  let lo=0,hi=1;
  for(const i of [0,1]){
    const min=i?g.y:g.x,max=min+((i?g.h:g.w)-1)*g.cell,d=b[i]-a[i];
    if(!d){if(a[i]<min||a[i]>max)return null;continue;}
    const u=(min-a[i])/d,v=(max-a[i])/d;
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  }
    if(lo>=hi)return null;
  const at=t=>a.map((v,i)=>v+t*(b[i]-v));
  return [lo?at(lo):a,hi<1?at(hi):b];
}

function cross(c,p,tag,color,side){
  if(!p)return;
  const [x,y]=p;
  c.beginPath();c.arc(x,y,4.25,0,Math.PI*2);c.strokeStyle="#081015";c.lineWidth=2.8;c.stroke();c.fillStyle=color;c.fill();
  const dx=side*18;
  line(c,[x+side*3,y-3],[x+dx,y-21],color);
  const width=tag.length*7+16;
  const left=side>0?x+dx:x+dx-width;
  c.fillStyle="#090f13f0";c.fillRect(left,y-33,width,24);
  c.fillStyle=color;c.fillRect(left,y-10,width,1.4);label(c,tag,left+width/2,y-21,color,"center");
}
function north(c,f,bearing){
  const x=32,y=34,a=-rad(bearing);
  const dx=Math.sin(f.az+a),dy=-Math.cos(f.az+a)*Math.sin(f.el);
  const angle=Math.atan2(dx,-dy);
  c.save();c.translate(x,y);c.rotate(angle);
  c.fillStyle=white;c.beginPath();c.moveTo(0,-11);c.lineTo(5,8);c.lineTo(0,5);c.lineTo(-5,8);c.closePath();c.fill();c.restore();
  label(c,"N",x+19*Math.sin(angle),y-19*Math.cos(angle),white,"center",10);
  const goal=Math.min(80,f.w/5)/f.v.k,unit=10**Math.floor(Math.log10(goal));
  const m=[5,2,1].find(k=>k*unit<=goal)*unit;
  const u=17,v=f.h-17,t=m*f.v.k;
  line(c,[u,v],[u+t,v],muted,2);line(c,[u,v-5],[u,v+2],muted);line(c,[u+t,v-5],[u+t,v+2],muted);
  label(c,Number(m.toPrecision(4))+" m",u+t+8,v-2,muted);
}

function sight(c,f,data,band){
  if(!data.end)return;
  const {screen}=f,a=screen(...data.origin),b=screen(...data.end);
  const tint=data.ray?rayColor(data.ray.gap,band):muted;
  line(c,a,b,"#091217cf",4);line(c,a,b,tint,1.9);
  line(c,a,screen(...data.rows[0].xy,data.rows[0].z),white,1.4);
  line(c,b,screen(...data.rows.at(-1).xy,data.rows.at(-1).z),white,1.4);
  if(!data.ray)return;
  const p=data.rows.reduce((a,b)=>Math.abs(a.t-data.ray.t)<Math.abs(b.t-data.ray.t)?a:b);
  const u=screen(...p.xy,p.z),v=screen(...p.xy,p.other);
  line(c,u,v,tint,2.5);
  const precision=Math.abs(data.ray.gap)<.1?3:2;
  if(p.t>.03&&p.t<.97)cross(c,u,data.ray.gap.toFixed(precision)+" m",tint,u[0]<f.w*.6?1:-1);
}

function supports(c,f,data,s){
  const selected=data.devices.find(d=>d.tag===s.focus);
  const all=[];
  for(const d of data.devices){
    if(d.gap==null||d.level!==s.level&&d!==selected)continue;
    const p=f.screen(d.x,d.y,d.z),a=f.screen(d.x,d.y,d.ground);
    const tint=d.margin<0?cut:fill;
    if(s.model)line(c,p,a,d.margin<0?"#ff8857b0":"#5be4e05e");
    c.fillStyle="#07131a";c.fillRect(p[0]-3,p[1]-3,6,6);
    c.fillStyle=tint;c.fillRect(p[0]-2,p[1]-2,4,4);
    all.push([p,d]);
  }
  if(selected?.gap!=null){
    const {x,y,z,tag,gap,margin}=selected,p=f.screen(x,y,z);
    cross(c,p,tag+"  "+gap.toFixed(2)+" m",margin<0?cut:fill,p[0]>f.w*.55?-1:1);
  }
  f.supports=all;
}

// Invert the exact displayed triangles. Among overlapping projections
// choose the nearest intersection. The plan is a direct affine inverse.
export function terrainPick(g,f,x,y,model){
  if(!f)return null;
  const [a,b]=f.v.world(x,y);
  if(!model){
    const p=[a,-b];
    return a>=g.x&&a<=g.x+(g.w-1)*g.cell&&-b>=g.y&&-b<=g.y+(g.h-1)*g.cell?p:null;
  }
  if(!f.nodes){
    const m=f.matrix,out=new Float64Array(g.heights.length*3);
    for(let k=0;k<g.heights.length;k++){
      const [u,v]=world(g,k),z=g.heights[k];
      for(let j=0;j<3;j++)out[k*3+j]=u*m[j]+v*m[3+j]+z*m[6+j];
    }
    f.nodes=out;
  }
  const p=f.nodes;
  let depth=-Infinity,result=null;
  function hit(i,j,k){
    const u=a-p[i],v=b-p[i+1],dx=p[j]-p[i],dy=p[j+1]-p[i+1],tx=p[k]-p[i],ty=p[k+1]-p[i+1];
    const det=dx*ty-dy*tx;
    if(!det)return;
    const m=(u*ty-v*tx)/det,n=(v*dx-u*dy)/det;
    if(m<0||n<0||m+n>1)return;
    const d=p[i+2]*(1-m-n)+p[j+2]*m+p[k+2]*n;
    if(d<=depth)return;
    depth=d;const matrix=f.matrix;
    result=[matrix[0]*a+matrix[1]*b+matrix[2]*d,matrix[3]*a+matrix[4]*b+matrix[5]*d];
  }
  const stride=g.w*3;
  for(let j=0;j<g.h-1;j++)for(let i=0;i<g.w-1;i++){
    const k=j*stride+3*i;
    hit(k,k+3,k+stride+3);hit(k,k+stride+3,k+stride);
  }
  return result;
}

export class AnalysisPlot{
  constructor(scene,grid,ground=new GroundView()){
    this.scene=scene;this.grid=grid;
    this.texture=surfaceTexture(grid,!ground.pass);
    this.ground=ground;
    const {x,y,w,h,cell,heights,peak}=grid;
    this.ground.install({x,y,w,h,cell,heights,peak:peak||Math.max(Math.abs(this.texture.hi),Math.abs(this.texture.lo))});
    this.v=viewport();this.reset();
  }
  reset(){
    this.v.fit();this.tilt={az:rad(29),el:rad(36)};
  }
  update(data,s){
    this.surface={canvas:this.texture.paint(data.values,data.palette,data.rings,s.contours,s,data.outside)};
  }
  draw(c,w,h,data,s,draft=null){
    const {scene,grid,texture:t,v}=this;
    const depth=(grid.w-1)*grid.cell,base=t.lo-depth*.049;
    const tilt=s.model?this.tilt:{az:0,el:Math.PI/2};
    const f=frame(scene,grid,v,w,h,tilt,base,t.hi);
    const {screen}=f;
    back(c,w,h);
    if(s.model){
      skirt(c,f,grid,base);
      if(this.ground.pass)this.ground.draw(c,f,{surface:this.surface,opacity:1,terrain:true});
      else paintSurface(c,f,grid,this.surface);
    }else{
      const a=screen(...f.corners[3]),b=screen(...f.corners[1]);
      c.drawImage(t.canvas,a[0],a[1],b[0]-a[0],b[1]-a[1]);
    }
    for(const ring of data.rings??[])fence(c,grid,screen,ring,s.model&&data.plane);
    if(s.building)site(c,f,scene,s.model,s.level);
    if(data.devices)supports(c,f,data,s);
    if(data.rows){
      const trace=data.rows.map(p=>p.z===null?null:screen(...p.xy,p.z));
      outline(c,trace,"#071016ca",3);
      c.setLineDash([6,3]);outline(c,trace,"#f8eed6",1.25);c.setLineDash([]);
      if(data.origin)sight(c,f,data,s.band);
      const a=data.origin?screen(...data.origin):trace[0],b=data.end?screen(...data.end):trace.at(-1);
      cross(c,a,"A",highlight,a&&a[0]<55?1:-1);
      cross(c,b,"B",white,b&&b[0]>w-55?-1:1);
    }
    if(draft){
      const p=draft.map(xy=>screen(...xy,0));
      outline(c,p,highlight,2,p.length>=3);
      if(p.length>2){c.fillStyle="#edc3672b";c.fill();}
      c.fillStyle=highlight;for(const [u,v] of p)c.fillRect(u-3,v-3,6,6);
    }
    north(c,f,scene.doc.site.bearing);
    this.frame=f;
  }
  dispose(){this.ground.install(null);}
}
