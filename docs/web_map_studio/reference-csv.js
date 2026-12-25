import {frames,modelNames,fromGrid,isNadGrid,solve} from "./reference.js";

const header=["name","epsg","epoch","longitude_deg","latitude_deg","height_m","height_type","model"];
const gridHeader=["name","epsg","epoch","easting_m","northing_m","height_m","height_type","model"];
function sourceHeader(points){
  const projected=!!points[0]?.grid;
  if(points.some(p=>!!p.grid!==projected))throw new Error("Export geographic and projected lists separately.");
  return projected?gridHeader:header;
}
const csvCell=value=>{
  const s=value==null?"":String(value);
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
};
const line=row=>row.map(csvCell).join(",")+"\r\n";
// Keep the supplied metre coordinates and grid code when round-tripping
// a projected list. Transforming those values through degrees loses precision.
const values=p=>[p.name,p.grid?.epsg??p.frame,p.epoch,p.grid?.east??p.lon,p.grid?.north??p.lat,
                 p.h,p.kind,p.kind==="navd88"?p.model:""];

export function template(points){
  return line(sourceHeader(points))+points.map(p=>line(values(p))).join("");
}

// Fields may be quoted. A name occupies one line and must also be safe to
// open in a spreadsheet when exported with the transformed observations.
function fields(line){
  const row=[];
  let i=0;
  while(i<=line.length){
    if(row.length>=128)throw new Error("Too many columns.");
    let value="";
    if(line[i]==='"'){
      i++;
      for(;;){
        const end=line.indexOf('"',i);
        if(end===-1)throw new Error("Unclosed quote.");
        value+=line.slice(i,end);
        i=end+1;
        if(line[i]!=='"')break;
        value+='"';i++;
      }
      if(i<line.length && line[i]!==",")throw new Error("Unexpected character after a quote.");
    }else{
      const end=line.indexOf(",",i);
      value=line.slice(i,end===-1?line.length:end);
      if(value.includes('"'))throw new Error("Quote the entire field.");
      i+=value.length;
    }
    row.push(value.trim());i++;
  }
  return row;
}

export function readControlCSV(text,wasm,models,target){
  if(typeof text!=="string" || text.length>2097152)throw new Error("Choose a CSV up to 2 MiB.");
  const rows=text.replace(/^\uFEFF/,"").trimEnd().split(/\r\n?|\n/);
  const keys=fields(rows[0]).map(s=>s.toLowerCase());
  const grid=keys.includes("easting_m") && keys.includes("northing_m");
  const required=grid?gridHeader:header;
  if(!required.every(key=>keys.includes(key)) || new Set(keys).size!==keys.length)
    throw new Error("Expected unique columns including "+required.join(", ")+".");
  const points=[];
  for(let i=1;i<rows.length;i++){
    if(!rows[i].trim())continue;
    if(points.length>=5000)throw new Error("Import at most 5,000 observations.");
    try{
      const cells=fields(rows[i]);
      if(cells.length!==keys.length)throw new Error("Wrong number of fields.");
      const read=key=>cells[keys.indexOf(key)];
      const num=key=>{
        const s=read(key);
        if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||!Number.isFinite(+s))
          throw new Error("Expected a number in "+key+".");
        return +s;
      };
      const name=read("name"),epsg=num("epsg");
      if(!name||name.length>64||/^[=+\-@＝＋－＠]|[\u0000-\u001f]/u.test(name))
        throw new Error("Use a plain point name up to 64 characters.");
      const kind=read("height_type").toLowerCase(),id=read("model").toLowerCase();
      if((id||kind==="navd88") && !Object.hasOwn(modelNames,id))throw new Error("Specify GEOID12B or GEOID18.");
      const p={name,epoch:num("epoch"),h:num("height_m"),kind,model:id||"geoid12b"};
      if(grid){
        const east=num("easting_m"),north=num("northing_m");
        const ll=fromGrid(wasm,east,north,epsg);
        if(!isNadGrid(epsg)||!ll)throw new Error("Use a valid NAD83(2011) UTM position and EPSG code (6328–6348).");
        Object.assign(p,{frame:6319,lon:ll[0],lat:ll[1],grid:{epsg,east,north}});
      }else{
        if(!frames.has(epsg))throw new Error("Choose a specific 3D frame (6319, 7912, 9989, 9754 or 10605).");
        Object.assign(p,{frame:epsg,lon:num("longitude_deg"),lat:num("latitude_deg")});
      }
      solve(wasm,models,p,target);
      points.push(p);
    }catch(e){throw new Error("Row "+(i+1)+" · "+e.message);}
  }
  if(!points.length)throw new Error("No observations in this file.");
  return points;
}

export function controlCSV(points,wasm,models,target){
  const labels=[...sourceHeader(points),"target_epsg","target_longitude_deg","target_latitude_deg","target_ellipsoid_m",
    "east_shift_m","north_shift_m","horizontal_shift_m","height_shift_m","closure_m",
    "nad83_2011_ellipsoid_m","geoid12b_n_m","geoid12b_navd88_m","geoid18_n_m","geoid18_navd88_m",
    "navd88_change_m","geoid12b_source","geoid18_source"];
  return line(labels)+points.map((p,i)=>{
    try{
      const r=solve(wasm,models,p,target);
      const {out,heights:h}=r;
      const origin=m=>m?(m.local?"local":"project"):"";
      return line([...values(p),target,out.lon,out.lat,out.h,out.east,out.north,r.horizontal,r.delta,r.closure,
        r.nad?.h,h?.geoid12b?.n,h?.geoid12b?.H,h?.geoid18?.n,h?.geoid18?.H,r.difference,
        origin(h?.geoid12b),origin(h?.geoid18)]);
    }catch(e){throw new Error("Observation "+(i+1)+" · "+p.name+" · "+e.message);}
  }).join("");
}

export function report(r,models,model){
  return JSON.stringify({
    schema:"bloodmagic.survey-control.v1",units:{angles:"degrees",length:"metres",epoch:"decimal year"},
    source:r.input,target:r.out,epoch_change:false,
    shift:{east:r.out.east,north:r.out.north,horizontal:r.horizontal,ellipsoid:r.delta},
    reverse_ecef_closure:r.closure,nad83_2011:r.nad,
    navd88:{selected:model,models:r.heights,change_18_minus_12b:r.difference},
    grids:Object.values(models).map(g=>({model:g.id,origin:g.local?"local":"project",bounds:g.bounds,shape:g.shape,interpolation:"bilinear"}))
  },null,2)+"\n";
}
