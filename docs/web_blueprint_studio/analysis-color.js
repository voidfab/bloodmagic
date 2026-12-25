// Shared colour classification for the map, model, section and exports.
// Heights and signed differences are in metres. Angles are degrees.
import {clamp} from "./geometry.js";
import {contours} from "./site-plot.js";
import {clearsGround,nearContact} from "../web_map_studio/terrain-analysis.js";

export const tones={cut:"#ff8857",fill:"#5be4e0",muted:"#9eb1bd",white:"#edf6f7",accent:"#ffac70",
  dim:"#62818e",line:"#314551",highlight:"#f6d776",clear:"#79e2c9"};
const diverging=["#ec5a30","#ffa260","#443936","#1e3039","#196475","#51d5d3","#b4fbec"];
const rise=["#152934","#265365","#39928f","#e1bc69","#ed753d","#cb4036","#ffd9b2"];
const shade=["#702b24","#cc5837","#ed995d","#384d5c","#1d697d","#30939c","#67c8bb"];
export const rayColor=(gap,band)=>nearContact(gap,band)?tones.highlight:clearsGround(gap)?tones.fill:tones.cut;
const parse=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
function ramp(colors,positions){
  const lut=new Uint8ClampedArray(1024*3),stops=colors.map(parse);
  let j=0;
  for(let i=0;i<1024;i++){
    const t=i/1023;
    while(j<stops.length-2&&t>=positions[j+1])j++;
    const fraction=(t-positions[j])/(positions[j+1]-positions[j]);
    for(let k=0;k<3;k++)lut[i*3+k]=stops[j][k]+(stops[j+1][k]-stops[j][k])*fraction;
  }
  return lut;
}

export function scaleFor(tool,stats,s){
  const span=Math.max(.1,Math.abs(stats.min||0),Math.abs(stats.max||0));
  let high=10**Math.floor(Math.log10(span));
  high=Math.ceil(span/high*2)*high/2;
  let range=[-high,high],colors=diverging,labels=["Cut","Fill"],units="m",positions;
  if(tool==="slope"){
    colors=rise;labels=["Level","Steep"];units="°";range=[0,Math.max(5,Math.min(90,Math.ceil((stats.max||30)/5)*5))];
  }else if(tool==="viewshed"){
    // Discontinuous at zero so a small obstruction never appears clear.
    colors=["#712924","#cc5837","#ffac67","#1d6c66","#30939c","#70d1c0"];
    positions=[0,.25,.5,.5,.75,1];
    labels=["Blocked","Visible"];range=[-Math.max(.1,s.target),Math.max(.1,s.target)];
  }else if(tool==="clearance"){
    colors=shade;labels=["Below","Above"];range=[-high,high];
  }else if(tool==="change")labels=["Lower","Higher"];
  positions??=colors.map((_,i)=>i/(colors.length-1));
  return {range,colors,positions,lut:ramp(colors,positions),labels,units};
}

function polygon(c,ring,xy){
  let area=0;
  for(let i=1;i<ring.length-1;i++)area+=(ring[i][0]-ring[0][0])*(ring[i+1][1]-ring[0][1])-
    (ring[i][1]-ring[0][1])*(ring[i+1][0]-ring[0][0]);
  const v=area<0?ring.slice().reverse():ring;
  c.moveTo(...xy(v[0]));
  for(const p of v)c.lineTo(...xy(p));
  c.closePath();
}
function plate(w,h){
  const el=document.createElement("canvas");el.width=w;el.height=h;return el;
}

export function surfaceTexture(grid,software=false){
  const {w,h,cell,heights:z,x,y}=grid;
  const s=Math.max(2,Math.min(10,Math.floor(1600/Math.max(w,h))));
  const width=(w-1)*s,height=(h-1)*s;
  const relief=plate(width,height),base=relief.getContext("2d"),shade=base.createImageData(width,height);
  const top=plate(width,height),c=top.getContext("2d"),field=c.createImageData(width,height);
  const overlay=plate(width,height),pen=overlay.getContext("2d");
  const xy=([a,b])=>[(a-x)/cell*s,height-(b-y)/cell*s];
  // Store face lighting once. Changing a grading target only recolours
  // measured terrain. The plan and the GPU share this terrain texture.
  const faces=new Float32Array(w*h*2);
  let lo=Infinity,hi=-Infinity;
  for(const v of z)if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  const span=Math.max(.1,hi-lo);
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
    const k=j*w+i;
    for(let f=0;f<2;f++){
      const u=f?z[k+w+1]-z[k+w]:z[k+1]-z[k];
      const v=f?z[k+w]-z[k]:z[k+w+1]-z[k+1];
      const l=(.65*cell+.65*u-.72*v)/Math.hypot(cell,u,v);
      faces[k*2+f]=clamp(l,0,1);
    }
  }
  const light=new Float32Array(width*height);
  function raster(values,map,init){
    const pixels=init?shade.data:field.data;
    for(let row=0;row<height;row++){
      const ry=(height-row-.5)/s,j=Math.floor(ry),v=ry-j;
      for(let i=0;i<w-1;i++){
        const k=j*w+i,a=values[k],b=values[k+1],d=values[k+w],e=values[k+w+1];
        for(let t=0;t<s;t++){
          const u=(t+.5)/s,upper=+(v>u),n=row*width+i*s+t,p=n*4;
          const l=faces[k*2+upper];
          if(init&&!Number.isFinite(l))continue;
          let value=a+(Math.abs(u-v))*((upper?d:b)-a)+Math.min(u,v)*(e-a);
          if(init){
            const ink=clamp(.13+.48*l+.35*(value-lo)/span,.03,1);
            light[n]=.65+.44*l;
            pixels[p]=8+52*ink;pixels[p+1]=15+76*ink;pixels[p+2]=19+89*ink;
          }else{
            // A viewshed is a set of discrete ray tests. Do not infer
            // visibility across missing rays or a frustum boundary.
            if(map.discrete){
              const nearest=k+(u>=.5?1:0)+(v>=.5?w:0);
              if(map.outside?.[nearest]){pixels[p+3]=0;continue;}
              value=values[nearest];
              if(value<0&&clearsGround(value))value=0;
            }
            if(!Number.isFinite(l)||!Number.isFinite(value)){
              const hatch=(row+i*s+t)%19<3;
              pixels[p]=hatch?136:36;pixels[p+1]=hatch?134:43;pixels[p+2]=hatch?125:48;pixels[p+3]=238;
              continue;
            }
            const m=Math.round(clamp((value-map.low)*map.scale,0,1023))*3;
            const tint=map.lut;
            pixels[p]=tint[m]*light[n];pixels[p+1]=tint[m+1]*light[n];pixels[p+2]=tint[m+2]*light[n];
          }
          pixels[p+3]=255;
        }
      }
    }
  }
  raster(z,null,true);base.putImageData(shade,0,0);
  const levels=contours(grid);
  for(const major of [false,true]){
    pen.beginPath();
    for(const r of levels.lines)if(r.major===major){
      pen.moveTo(...xy(r.u));pen.lineTo(...xy(r.v));
    }
    pen.lineWidth=major?1.95:1.04;pen.strokeStyle=major?"#d3eef4a3":"#d3eef459";pen.stroke();
  }
  const canvas=plate(width,height),result=canvas.getContext("2d",{willReadFrequently:software});
  function paint(values,palette,rings,showLines,state,outside){
    const {range:[low,high],lut}=palette;
    raster(values,{low,scale:1023/(high-low),lut,discrete:state.tool==="viewshed",outside},false);
    c.putImageData(field,0,0);
    result.clearRect(0,0,width,height);
    result.drawImage(relief,0,0);
    result.save();
    if(rings){result.beginPath();for(const ring of rings)polygon(result,ring,xy);result.clip();}
    result.globalAlpha=.94;result.drawImage(top,0,0);
    if(state.tool!=="viewshed"){
      const slope=state.tool==="slope";
      threshold(result,w,h,s,values,slope?state.slope:0,slope?"#ffdf83":"#d9efeea6");
    }
    result.restore();
    if(showLines)result.drawImage(overlay,0,0);
    return canvas;
  }
  return {paint,canvas,lo,hi,step:levels.step,width,height};
}

// Isoline on the same SW–NE faces as the integrals. A vertex on the
// threshold belongs to the upper side so a flat patch has no interior ink.
function threshold(c,w,h,s,values,target,tint){
  const cross=(i,j)=>{
    const t=(target-values[i])/(values[j]-values[i]);
    return [(i%w+(j%w-i%w)*t)*s,(h-1-Math.floor(i/w)-(Math.floor(j/w)-Math.floor(i/w))*t)*s];
  };
  function face(i,j,k){
    const a=values[i],b=values[j],d=values[k];
    if(!Number.isFinite(a+b+d))return;
    const x=a<target,y=b<target,z=d<target;
    if(x===y&&x===z)return;
    const u=x!==y?cross(i,j):cross(i,k);
    const v=y!==z?cross(j,k):cross(i,k);
    c.moveTo(...u);c.lineTo(...v);
  }
  c.beginPath();
  for(let j=1;j<h;j++)for(let i=1;i<w;i++){
    const k=j*w+i;
    face(k-w-1,k-w,k);face(k-w-1,k,k-1);
  }
  c.strokeStyle=tint;c.lineWidth=2.1;c.stroke();
}
