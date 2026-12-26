import {$,date,number,iso,time,bearing,sheet,surface,white,hot,dim,grid} from "./drawing.js";
import {toCSV,nearestRecord,sample} from "./observations.js";
import {towerSite,boulderSite} from "./locator.js";
import {matrix} from "./dashboard.js";
import {nearest} from "./volume.js";
import {trace,palette} from "./trace.js";
import {line} from "../web_map_studio/csv-fields.js";

// Preserve the actual ray direction and time of each side of each tilt,
// including gates without a return. Signed range orders the cross-section.
export function sectionCSV(kernel,volume,b){
  const rows=[line(["station","sweep","ray_utc","azimuth_deg","elevation_deg","gate","slant_km",
    "signed_ground_km","above_antenna_km","reflectivity_dBZ"])];
  for(const s of volume.slices){
    for(const sign of [-1,1]){
      const i=nearest(s,b+(sign===-1?180:0)),pos=kernel.beam(s.el[i],s.offset,s.step,s.cols);
      const start=[volume.station,s.id,iso(s.ms[i]),s.az[i],s.el[i]];
      for(let n=0;n<s.cols;n++){
        const j=sign===-1?s.cols-1-n:n,code=s.codes[i*s.cols+j];
        rows.push(line([...start,j,s.offset+s.step*j,sign*pos[2*j],pos[2*j+1],code?code/2-33:""]));
      }
    }
  }
  return rows.join("");
}

function stationName(site){
  return towerSite(site)?"TOWER ROAD":boulderSite(site)?"BOULDER CREEK":site.id.toUpperCase();
}

function heading(c,label,x,y,size,colour=white,align="left",width=800){
  c.font='600 '+size+'px "IBM Plex Sans Condensed",sans-serif';
  c.textAlign=align;c.fillStyle=colour;
  c.fillText(label,x,y,width);
}
const conditional=(label,max=45)=>label.length>max?label.slice(0,max-1)+"…":label;
function inset(c,canvas,x,y){c.drawImage(canvas,x,y,canvas.width/2,canvas.height/2)}

export function plate(s){
  const png=sheet(1920,1080),ctx=surface(png);
  const {c,box,text,line}=ctx;
  box(0,0,1920,1080,"#06090b");
  heading(c,"//  SIGNALS",42,37,25);
  text(s.isRadar?"01   /   RADAR":"02   /   CHANNELS",237,38,dim,"left",14);
  text(s.isRadar?"RECORDED   /   "+date(s.volume.start):
    (s.data.connected?"USGS SNAPSHOT   /   "+iso(s.data.checked):s.data.source.toUpperCase()+"   /   RECORDING"),
    1876,38,white,"right",14);
  line(0,75,1920,75,grid);
  line(0,1017,1920,1017,grid);
  if(s.isRadar)radarPlate(s,ctx);
  else channelPlate(s,ctx);
  text("BLOODMAGIC  /  FIELD SIGNALS",1876,1048,dim,"right",13);
  return png;
}

function radarPlate(s,{c,text,line}){
  const {field,volume,map,site,kernel,channel,stamp}=s;
  const plan=sheet(983,914),section=sheet(800,300);
  map.plan(plan);map.section(section);
  inset(c,plan,21,92);
  inset(c,section,1064,212);
  const camera=map.camera();
  text(camera?"NEXRAD  /  VOLUME":"NEXRAD  /  LEVEL II",43,119,dim,"left",13);
  if(camera){
    text("≥ "+camera.min+" dBZ    /    Z ×"+camera.vertical+"    /    "+(camera.cut?"CUT":"ALL SIDES"),
         510,121,white,"center",14);
  }
  heading(c,volume.station,42,173,66);
  text(time(field.time),43,229,white,"left",14);
  heading(c,field.tilt.toFixed(2)+"°",976,129,43,white,"right");
  text("RAY ELEVATION",976,170,dim,"right",13);
  text("REFLECTIVITY",43,904,dim,"left",14);
  heading(c,field.dbz==null?"—":field.dbz.toFixed(1)+" dBZ",42,953,48,palette[0]);
  text("BEARING  /  GROUND RANGE",978,915,dim,"right",13);
  text(bearing(field.theta)+"   /   "+field.dist.toFixed(1)+" km",978,954,hot,"right",17);
  line(1020,75,1020,1017,grid);
  text("01   /   HEIGHT ABOVE ANTENNA   ·   km",1064,119,dim,"left",14);
  heading(c,"RADIAL SECTION",1063,167,35);
  text(bearing(field.theta+180)+" — "+bearing(field.theta),1876,168,hot,"right",17);
  text(volume.slices.length+" TILTS   /   DISTANCE IN km",1064,536,dim,"left",13);
  text(field.height===null?"OUTSIDE RANGE":"BEAM "+field.height.toFixed(2)+" km",1876,536,white,"right",14);
  line(1020,578,1920,578,grid);
  if(site){
    const ch=site.channels[channel],r=sample(ch,nearestRecord(ch,stamp));
    const present=Math.abs(r.t-stamp)<=ch.interval/2&&Number.isFinite(r.value);
    const plot=sheet(812,216);
    trace(plot,kernel,()=>{})(ch,site.start,site.end,stamp,field.time,palette[channel%palette.length]);
    text("02   /   "+conditional(site.id.toUpperCase())+"  /  "+conditional(ch.label.toUpperCase(),28),1064,617,dim,"left",14);
    heading(c,stationName(site),1063,664,35,white,"left",490);
    text(present?iso(r.t):"NO READING",1876,665,white,"right",15);
    heading(c,(present?number(r.value):"—")+" "+ch.unit,1063,719,47,palette[channel%palette.length],"left",500);
    text(present?conditional(r.quality.toUpperCase(),26):"",1876,718,dim,"right",14);
    inset(c,plot,1064,762);
  }else{
    heading(c,"RADIAL RETURNS",1064,647,36);
    text($("rayInfo").textContent,1064,700,white,"left",14);
    text("NO OVERLAPPING STATION OBSERVATIONS",1064,954,dim,"left",14);
  }
  text((s.original?"NOAA NEXRAD LEVEL II":"LOCAL LEVEL II")+"  /  "+iso(volume.start)+" — "+iso(volume.end)+
       (site?"   ·   "+s.data.source.toUpperCase()+"  /  "+conditional(site.id):""),42,1048,dim,"left",13);
}

function channelPlate(s,{c,text,line}){
  const {kernel,site,field,data,range}=s;
  const {from,until,t,page,terrain}=range;
  heading(c,stationName(site),41,146,53,white,"left",478);
  text(conditional(site.id),42,198,dim,"left",14);
  if(terrain){
    const plan=sheet(466,466),section=sheet(466,146);
    terrain(plan,section);
    inset(c,plan,42,242);inset(c,section,42,784);
    text(terrain.grid.label+"   /   "+(+terrain.grid.step.toPrecision(4))+" m",42,746,dim,"left",13);
    text($("level").textContent,508,745,hot,"right",15);
    text($("en").textContent+"   /   EPSG "+terrain.grid.epsg,42,961,dim,"left",13);
  }else{
    const overview=sheet(466,630);
    matrix(site,overview);inset(c,overview,42,295);
    heading(c,"SIGNAL MATRIX",42,249,26);
  }
  line(553,75,553,1017,grid);
  heading(c,date(t)+"   /   "+time(t),598,139,41);
  text(iso(from)+" — "+iso(until),1876,140,dim,"right",15);
  const chosen=site.channels.slice(page*3,page*3+3);
  const row=818/chosen.length;
  for(const [i,ch] of chosen.entries()){
    const y=187+i*row,colour=palette[(page*3+i)%palette.length];
    const chart=sheet(1008,Math.floor(Math.min(row-44,450)));
    const {r,data:stats}=trace(chart,kernel,()=>{})(ch,from,until,t,field?.time??null,colour);
    line(598,y,1876,y,grid);
    const dy=y+row/2;
    heading(c,ch.label.toUpperCase(),598,dy-88,27,white,"left",232);
    text(r?conditional(r.quality||"UNRATED",22).toUpperCase():"NO READING",598,dy-53,dim,"left",13);
    heading(c,r?number(r.value):"—",598,dy-2,50,colour,"left",238);
    text(conditional(ch.unit,22),598,dy+40,white,"left",14);
    text(r?iso(r.t):"",598,dy+78,dim,"left",13);
    text(stats.count+" READINGS  /  "+stats.gaps+" BREAKS",598,dy+101,dim,"left",12);
    inset(c,chart,868,dy-chart.height/4);
  }
  text(data.source.toUpperCase()+"   /   "+conditional(site.id)+(terrain?"     ·     TERRAIN   /   "+terrain.grid.source.toUpperCase():"")+
    "     ·     ALL TIMES UTC",42,1048,dim,"left",13);
}

function save(blob,filename){
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function exportDialog(state,stop){
  const box=$("files"),note=$("exportNote");
  $("export").onclick=()=>{
    stop();
    const s=state();
    $("sectionFile").hidden=!s.isRadar;
    $("csvFile").hidden=!s.site;
    $("csvDetail").textContent=s.site?conditional(s.site.id)+" · all station channels, full record":"";
    note.textContent="";
    box.showModal();
  };
  for(const button of box.querySelectorAll("button[data-type]"))button.onclick=async()=>{
    try{
      const s=state(),mode=button.dataset.type;
      const stamp=s.isRadar?s.field.time:s.range.t;
      const name="signals-"+(s.isRadar?s.volume.station.toLowerCase():"channels")+"-"+iso(stamp).slice(0,19).replaceAll(":","");
      let blob;
      if(mode==="png"){
        blob=await new Promise(resolve=>plate(s).toBlob(resolve,"image/png"));
        if(!blob)throw Error("Could not encode this image.");
      }else if(mode==="json"){
        blob=new Blob([JSON.stringify(s.snapshot(),null,2)+"\n"],{type:"application/json"});
      }else{
        const csv=mode==="section"?sectionCSV(s.kernel,s.volume,s.field.theta):toCSV(s.site);
        blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
      }
      const suffix=mode==="section"?"-section.csv":mode==="csv"?"-observations.csv":"."+mode;
      save(blob,name+suffix);
      box.close();
    }catch(error){note.textContent=error.message}
  };
}
