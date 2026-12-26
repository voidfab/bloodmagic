import {bounded} from "./volume.js";
import {$,clamp,dim,hot,scrub,surface,white} from "./drawing.js";
import {archiveID} from "./observations.js";

export const boulderSite=site=>site?.id==="USGS-06730200"&&site.pos&&
  Math.abs(site.pos.lat-40.051667)<.00001&&Math.abs(site.pos.lon+105.178333)<.00001;
export const towerSite=site=>site?.id===archiveID&&site.pos&&
  Math.abs(site.pos.lat-46.335)<.00001&&Math.abs(site.pos.lon+122.840833333333)<.00001;

export async function readHeights(stream){
  const size=512*512*2;
  const data=await bounded(stream.pipeThrough(new DecompressionStream("gzip")),size);
  if(data.length!==size)throw Error("Truncated USGS terrain.");
  const view=new DataView(data.buffer);
  return Float32Array.from({length:512*512},(_,i)=>view.getInt16(i*2,true)/10);
}

// The station and cell centres have independent coordinates in the locator.
// USGS project years identify the terrain, not the time of the observation.
export function siteGrid(site){
  if(towerSite(site))return {file:"tower.bin",size:512,epsg:26910,step:4,left:511226,top:5132306,
    cx:256,cy:256,label:"3DEP 2016",source:"USGS 3DEP Western South 2016"};
  if(boulderSite(site))return {file:"creek.bin",size:512,epsg:26913,step:2,left:484277,top:4434020,
    cx:256,cy:256,label:"3DEP 2013",source:"USGS 3DEP South Platte River Lot 2a 2013"};
  return null;
}

const length=m=>m>=1000?+(m/1000).toPrecision(4)+" km":+m.toPrecision(4)+" m";
function relief({z,size,step}){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const c=canvas.getContext("2d"),image=c.createImageData(size,size),p=image.data;
  let low=Infinity,high=-Infinity;
  for(const h of z)if(Number.isFinite(h)){low=Math.min(low,h);high=Math.max(high,h)}
  const span=Math.max(high-low,1);
  const interval=span>=100?10:span>=20?5:Math.max(1,Math.pow(10,Math.floor(Math.log10(span))-1));
  const mean=i=>Math.floor(z[i]/interval);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=size*y+x;
    if(!Number.isFinite(z[i]))continue;
    const left=x>0?i-1:i,right=x<size-1?i+1:i,above=y>0?i-size:i,below=y<size-1?i+size:i;
    const value=j=>Number.isFinite(z[j])?z[j]:z[i];
    const dx=(value(right)-value(left))/(2*step),dy=(value(below)-value(above))/(2*step);
    const factor=clamp(120/span,1,5);
    const light=(factor*(dx+dy)+.54)/Math.sqrt(1+factor*factor*(dx*dx+dy*dy));
    const edge=(mean(i)!==mean(right)&&Number.isFinite(z[right]))||(mean(i)!==mean(below)&&Number.isFinite(z[below]));
    const tone=Math.max(6,10+light*55+(z[i]-low)*29/span+(edge?30:0));
    p[i*4]=tone*.75;p[i*4+1]=tone*.93;p[i*4+2]=tone+2;p[i*4+3]=255;
  }
  c.putImageData(image,0,0);
  return canvas;
}

export function locator(grid,site){
  const plate=relief(grid);
  const {size,step,z,cx,cy,epsg}=grid;
  const width=step*size;
  let col=Math.floor(cx),row=Math.floor(cy),geo;
  const digits=step<.1?3:step<1?2:1;
  function report(){
    const value=z[row*size+col];
    return {epsg,vertical:grid.vertical??null,cellMetres:step,size,
      east:grid.left+(col+.5)*step,north:grid.top-(row+.5)*step,
      elevationMetres:Number.isFinite(value)?value:null};
  }
  function draw(target,profile){
    if(!target&&!$("relief").clientWidth)return;
    const {c,w,h,line,text,box,ring}=surface(target??"relief");
    const side=Math.min(w,h),x0=(w-side)/2,y0=(h-side)/2,scale=side/size;
    if(!target)geo={scale,x0,y0};
    const x=x0+(col+.5)*scale,y=y0+(row+.5)*scale;
    c.drawImage(plate,x0,y0,side,side);
    for(let i=1;i<8;i++){
      const offset=i*side/8;
      line(x0+offset,y0,x0+offset,y0+side,"#cbd7e214");
      line(x0,y0+offset,x0+side,y0+offset,"#cbd7e214");
    }
    const power=10**Math.floor(Math.log10(width/7));
    const bar=power*[1,2,2.5,5,10].filter(n=>power*n<=width/7).at(-1);
    const gap=side*bar/width;
    box(x0+8,y0+side-30,Math.max(43,22+gap),22,"#080e13cf");
    line(x0+15,y0+side-15,x0+15+gap,y0+side-15,white,1.7);
    text(length(bar),x0+12,y0+side-23,white,"left",9);
    box(x0+side-26,y0+8,18,20,"#080e13cf");text("N",x0+side-17,y0+18,white,"center",10);
    line(x0,y,x0+side,y,"#05090d",3);line(x0,y,x0+side,y,hot);
    line(x,y-12,x,y+12,hot);ring(x,y,4,hot,1,"#0d1218");
    const sx=x0+cx*scale,sy=y0+cy*scale;
    ring(sx,sy,8,white,1.25);
    const tx=clamp(sx+9,x0,x0+side-57),ty=clamp(sy-23,y0,y0+side-18);
    box(tx,ty,55,16,"#060b11da");
    text(site.id.startsWith("USGS-")?site.id.slice(5,13):"STATION",tx+4,ty+8,white,"left",9.5);
    const {east,north,elevationMetres}=report();
    const value=elevationMetres==null?"No data":elevationMetres.toFixed(1)+" m";
    const coord=v=>Number(v.toFixed(digits));
    $("level").textContent=value;
    $("en").textContent=coord(east)+" E　"+coord(north)+" N";
    $("en").title="EPSG "+epsg;
    $("terrainTitle").textContent=grid.label+"　·　"+length(step);
    $("relief").setAttribute("aria-label","Ground elevation "+value+". Arrow keys move the section at "+coord(east)+" east, "+coord(north)+" north.");
    section(profile);
  }
  function section(target){
    const {c,w,h,line,text,ring}=surface(target??"profile");
    const samples=z.subarray(row*size,(row+1)*size);
    const valid=samples.filter(Number.isFinite);
    if(!valid.length){text("NO COVERAGE",w/2,h/2,dim,"center");return}
    const l=Math.min(...valid),u=Math.max(...valid);
    const quantum=u-l>15?5:u-l>4?1:.1;
    const low=Math.floor(l/quantum)*quantum,high=Math.max(low+quantum,Math.ceil(u/quantum)*quantum);
    const base=h-14,pad=45,x=i=>pad+(w-pad-2)*i/(size-1),y=v=>base-(v-low)/(high-low)*(base-9);
    for(const m of [low,(low+high)/2,high]){
      line(x(0),y(m),w,y(m));
      if(m===low||m===high)text(+m.toFixed(1),pad-8,y(m),dim,"right",9);
    }
    let start=-1;
    for(let i=0;i<=size;i++){
      if(i<size&&Number.isFinite(samples[i])){
        if(start===-1){start=i;c.beginPath();c.moveTo(x(i),y(samples[i]))}
        else c.lineTo(x(i),y(samples[i]));
      }else if(start!==-1){
        c.strokeStyle="#c5d9e1";c.lineWidth=1.2;c.stroke();
        c.lineTo(x(i-1),base);c.lineTo(x(start),base);c.closePath();c.fillStyle="#98b8cf20";c.fill();
        start=-1;
      }
    }
    line(x(col),4,x(col),base,hot);
    if(Number.isFinite(samples[col]))ring(x(col),y(samples[col]),3.5,hot,1.4,"#07090b");
    text("W",x(0),h-5,dim,"left",9);text(length(width),w/2,h-5,dim,"center",9);text("E",w,h-5,dim,"right",9);
  }
  function move(x,y){
    col=clamp(Math.floor(x),0,size-1);row=clamp(Math.floor(y),0,size-1);draw();
  }
  const key=d=>move(col+(d==="Left"?-1:d==="Right"?1:0),row+(d==="Down"?1:d==="Up"?-1:0));
  scrub($("relief"),(x,y)=>move((x-geo.x0)/geo.scale,(y-geo.y0)/geo.scale),key);
  scrub($("profile"),x=>move((x-45)*(size-1)/($("profile").clientWidth-47)+.5,row),key);
  $("centre").onclick=()=>move(cx,cy);
  return Object.assign(draw,{grid,report});
}
