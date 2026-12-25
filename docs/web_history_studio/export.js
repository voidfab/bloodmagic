import {download} from "../web_map_studio/atlas.js";
import {pack} from "../web_blueprint_studio/project.js";
import {exampleProject} from "./revisions.js";
import {pen,label,ice,warm,dim,white} from "./marks.js";
import {geotiff,report,historyCSV,sectionCSV} from "./report.js";
import {rail} from "./rail.js";

const $=id=>document.getElementById(id);
function description(s){
  if(s.data.kind==="building")return s.data.simulated?"SIMULATED STAGES":"PROJECT REVISIONS";
  if(s.data.kind==="surface")return "ELEVATION   /   METRES";
  const label=s.classification?"SNOW / ICE   /   CLASS 11":"VISIBLE   /   DISPLAY RGB";
  return s.data.strict?label+"   /   STRICT":label;
}

function plate(s,paint){
  const page=document.createElement("canvas");
  page.width=3840;page.height=2160;
  const c=page.getContext("2d");
  if(!c)throw Error("Insufficient memory for a 4K plate.");
  c.fillStyle="#030507";c.fillRect(0,0,page.width,page.height);
  // Composite before yielding. WebGL drawing buffers can be discarded at
  // the next frame. Restore the interactive viewport even on failure.
  try{
    paint(2,1920,960);
    c.drawImage($("model").hidden?$("paper"):$("model"),0,0);
    c.drawImage($("ink"),0,0);
  }finally{paint();}
  const {data,a,b}=s;
  c.scale(2,2);
  const {box,text,line}=pen(c);
  box(0,960,1920,120,"#0b0f13");
  line(0,960,1920,960,"#414c54");
  text(data.title.toUpperCase().slice(0,20),44,995,22,white,"left",true);
  text(description(s),44,1023,12);
  const view=s.view==="wipe"?"WIPE":s.view==="change"?"CHANGE":"OBSERVATION B";
  text("BLOODMAGIC   /   "+view,44,1050,12,dim);
  const timeline=document.createElement("canvas");
  rail(timeline,s,686,86,2);
  c.drawImage(timeline,549,974,686,86);
  for(const [tag,id,color,x] of [["A",a,ice,362],["B",b,warm,1265]]){
    box(x,997,25,25,color);
    text(tag,x+12.5,1014,14,"#05080a","center");
    text(label(data.frames[id].date),x+39,1015,14,color);
  }
  const unit=data.kind==="building"?data.levels.length+" LEVELS   /   PROJECT METRES":
    "EPSG "+data.epsg+"   /   "+data.n+" × "+data.n+"   /   "+Number(data.step.toPrecision(6))+" m";
  text(unit,1874,990,12,white,"right");
  const key=data.kind==="building"?"Orange added   /   Blue removed":
    data.kind==="surface"?"Orange rise   /   Blue fall   /   ±"+s.threshold+" m":
    s.classification?"Orange class lost   /   Blue class gained":"Orange above "+s.threshold+" RGB";
  text(s.view==="change"?key:s.view==="wipe"?"A left   /   B right":"Later observation",1874,1018,12,white,"right");
  c.font='12px "JetBrains Mono",monospace';c.fillStyle=dim;c.textAlign="right";
  c.fillText(data.credit,1874,1049,423);
  return new Promise((resolve,reject)=>page.toBlob(blob=>blob?resolve(blob):reject(Error("Unable to encode PNG.")),"image/png"));
}

export function exportMenu(s,paint){
  const dialog=$("exports"),list=$("choices");
  let job=0;
  dialog.onclose=()=>{job++;list.replaceChildren();};
  return ()=>{
    const {data,a,b}=s,building=data.kind==="building";
    const start=data.frames[a].date,end=data.frames[b].date;
    const filename="history-"+data.id+(data.strict?"-strict":"")+"-"+start+"-"+end;
    const label=(id)=>data.frames[id].date;
    $("export-status").textContent="";
    $("export-dates").textContent=start+"  →  "+end+"   /   "+description(s);
    list.replaceChildren();
    const add=(name,type,file,fn,mime)=>{
      const button=document.createElement("button"),extension=document.createElement("span");
      button.type="button";button.textContent=name;extension.textContent=type;
      button.append(extension);list.append(button);
      button.onclick=async()=>{
        const id=++job;
        list.inert=true;
        $("export-status").textContent="Preparing "+type+"…";
        try{
          const content=await fn();
          if(job===id&&dialog.open){
            download(file,content,mime);dialog.close();
          }
        }catch(e){if(job===id)$("export-status").textContent=e.message;}
        finally{list.inert=false;}
      };
    };
    add("Comparison plate · 3840 × 2160","PNG",filename+".png",()=>plate(s,paint));
    add("Measurements and sources","JSON",filename+".json",()=>JSON.stringify(report(s),null,2)+"\n","application/json");
    const csv="text/csv;charset=utf-8";
    add(building?"Revision totals":"Probe through time","CSV",filename+"-timeline.csv",()=>historyCSV(s),csv);
    add(building?"Placement changes":"West–east section","CSV",filename+(building?"-placements.csv":"-section.csv"),()=>sectionCSV(s),csv);
    if(!building){
      const product=data.kind==="surface"?"Height change in metres":s.classification?"Snow and ice · −1 lost, +1 gained":"RGB distance";
      add(product,"GeoTIFF",filename+"-change.tif",()=>geotiff(s));
    }
    for(const [letter,index] of [["A",a],["B",b]]){
      const title=letter+"  /  "+label(index)+"  ·  ";
      if(data.simulated){
        add(title+"Simulated project","JSON","cascade-17_"+label(index)+".blueprint.json",
          ()=>pack(exampleProject(index)),"application/json");
      }else if(!building){
        add(title+(data.kind==="image"?"RGB image":"Elevation in metres"),"GeoTIFF",
          "history-"+data.id+(data.strict?"-strict":"")+"-"+label(index)+".tif",()=>geotiff(s,index));
      }
    }
    $("export-note").textContent=building?"The placement table compares project tags and reports local coordinates in metres.":
      "GeoTIFFs preserve the comparison grid and missing samples. The change file includes every paired measurement, even inside the threshold.";
    dialog.showModal();
  };
}
