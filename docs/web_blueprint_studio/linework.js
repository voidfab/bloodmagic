// Physical exports always use model-space XYZ in metres. The camera and
// display separation are intentionally absent from these functions.
import {code,local,box,extend} from "./geometry.js";

const decimal=x=>String(+x.toFixed(9));
const label=s=>s.replace(/[^\w-]+/g,"_").slice(0,70)||"drawing";
const esc=s=>s.replace(/[&<>"']/g,b=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[b]));
export const basename=doc=>label(doc.title).toLowerCase();
export function visible(scene,solo=false){
  return scene.doc.levels.map((l,i)=>({l,i,g:scene.parts[i]}))
    .filter(({l,g,i})=>l.visible&&g.edges&&(!solo||i===scene.doc.active));
}

// Keep each placement independently selectable in both CAD formats. DXF
// compares layer names without case, and distinct tags may sanitize alike.
function* groups(rows){
  const taken=new Set();
  function name(raw){
    let id=raw;
    for(let n=2;taken.has(id.toUpperCase());n++)id=raw+"_"+n;
    taken.add(id.toUpperCase());
    return id;
  }
  for(const {l,g,i} of rows){
    const prefix=code(i)+"_";
    if(g.structure)yield {name:name(prefix+label(l.name)),xyz:g.xyz.subarray(0,6*g.structure)};
    for(const d of g.devices)yield {name:name(prefix+"FIX_"+label(d.item.tag)),xyz:d.xyz};
  }
}

export function objModel(rows){
  const lines=["# BloodMagic Blueprint Studio, metres, Z up"];
  const indices=new Map();
  function vertex(xyz,j){
    const key=decimal(xyz[j])+" "+decimal(xyz[j+1])+" "+decimal(xyz[j+2]);
    let id=indices.get(key);
    if(id==null){
      id=indices.size+1;indices.set(key,id);
      lines.push("v "+key);
    }
    return id;
  }
  for(const {name,xyz} of groups(rows)){
    const wires=[];
    for(let j=0;j<xyz.length;j+=6){
      const a=vertex(xyz,j),b=vertex(xyz,j+3);
      if(a!==b)wires.push("l "+a+" "+b);
    }
    lines.push("g "+name);
    for(const w of wires)lines.push(w);
  }
  return lines.join("\n")+"\n";
}

export function dxfModel(rows){
  let handle=256;
  const id=()=>(handle++).toString(16).toUpperCase();
  const lines=[],group=(...args)=>lines.push(args.join("\n"));
  group(0,"SECTION",2,"HEADER",9,"$ACADVER",1,"AC1015",9,"$INSUNITS",70,6,9,"$MEASUREMENT",70,1,0,"ENDSEC");
  const layers=[...groups(rows)];
  group(0,"SECTION",2,"TABLES",0,"TABLE",2,"LAYER",5,"10",100,"AcDbSymbolTable",70,layers.length+1);
  for(const name of ["0",...layers.map(l=>l.name)]){
    group(0,"LAYER",5,id(),330,"10",100,"AcDbSymbolTableRecord",100,"AcDbLayerTableRecord",
      2,name,70,0,62,7,6,"CONTINUOUS");
  }
  group(0,"ENDTAB",0,"ENDSEC",0,"SECTION",2,"ENTITIES");
  for(const {name,xyz} of layers){
    for(let j=0;j<xyz.length;j+=6){
      const coords=[];
      for(let k=0;k<6;k++)coords.push(10+(k%3)*10+(k>=3?1:0),decimal(xyz[j+k]));
      group(0,"LINE",5,id(),100,"AcDbEntity",8,name,100,"AcDbLine",...coords);
    }
  }
  group(0,"ENDSEC",0,"EOF");
  return lines.join("\n")+"\n";
}

function svg(title,b,denominator,paint){
  const [left,bottom,right,top]=b;
  const pad=(Math.max(right-left,top-bottom)||1)*.04;
  const w=right-left+2*pad,h=top-bottom+2*pad;
  const size=[left-pad,-top-pad,w,h].map(v=>decimal(v*1000)).join(" ");
  const weight=Math.max(w,h)*.9;
  const lines=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${size}" width="${decimal(w*1000/denominator)}mm" height="${decimal(h*1000/denominator)}mm" data-bm-scale="0.001">`,
    "<title>"+esc(title)+"</title>",`<g stroke="#163647" stroke-width="${decimal(weight)}" fill="none">`];
  paint(lines,weight);
  lines.push("</g>","</svg>");
  return lines.join("\n");
}

const pair=(x,y)=>decimal(x*1000)+","+decimal(-y*1000);
export function planSVG({doc,current,floor},denominator=100){
  return svg(doc.title+" / "+floor.name,current.bounds,denominator,(lines,weight)=>{
    for(const {id,points,role,layer,detail} of current.paths){
      const s=floor.strokes[id];
      if(s.overhead)continue;
      let attrs=`data-profile="${role}" data-layer="${esc(layer||"Trace")}"`;
      if(role==="brace")attrs+=` data-start="${s.start??0}" data-end="${s.end??1}"`;
      if(detail||role==="guide")attrs+=` stroke-width="${decimal(weight*.62)}"`;
      if(role==="post"){
        for(const [x,y] of points)lines.push(`<circle ${attrs} cx="${decimal(x*1000)}" cy="${decimal(-y*1000)}" r="${decimal(weight*2)}" fill="#163647"/>`);
      }else lines.push(`<polyline ${attrs} points="${points.map(([x,y])=>pair(x,y)).join(" ")}"/>`);
    }
    for(const d of current.devices){
      lines.push(`<g data-layer="${esc(d.type.name)}" data-tag="${esc(d.item.tag)}"><title>${esc(d.item.tag)} · ${esc(d.type.name)}</title>`);
      for(const points of d.plan)lines.push(`<polyline data-profile="guide" stroke-width="${decimal(weight*.8)}" points="${points.map(p=>pair(...p)).join(" ")}"/>`);
      lines.push("</g>");
    }
    for(const s of floor.labels){
      const [x,y]=local(floor.reg,[s.x,s.y]);
      lines.push(`<text x="${decimal(x*1000)}" y="${decimal(-y*1000)}" fill="#163647" stroke="none" font-size="${decimal(weight*(s.small?11:15))}" text-anchor="middle" font-family="monospace">${esc(s.text)}</text>`);
    }
  });
}

export function wireSVG(scene,cam,rows,denominator=100){
  const b=box(),parts=[];
  for(const [j,{l,g,i}] of rows.slice().sort((a,b)=>a.l.z-b.l.z||a.i-b.i).entries()){
    const xyz=scene.kernel.project3d(g.xyz,cam.az,cam.el);
    const shift=scene.kernel.project3d(Float64Array.of(0,0,cam.gap*j),cam.az,cam.el)[1];
    for(let k=0;k<xyz.length;k+=3){
      xyz[k+1]=-xyz[k+1]-shift;extend(b,[xyz[k],xyz[k+1]]);
    }
    parts.push({level:i,name:l.name,xyz});
  }
  return svg(scene.doc.title,b,denominator,lines=>{
    for(const {level,name,xyz} of parts){
      lines.push(`<g data-layer="${code(level)} ${esc(name)}" stroke="${level===scene.doc.active?"#bf4817":"#17394b"}">`);
      for(let k=0;k<xyz.length;k+=6)lines.push(`<path data-profile="deck" d="M${pair(xyz[k],xyz[k+1])}L${pair(xyz[k+3],xyz[k+4])}"/>`);
      lines.push("</g>");
    }
  });
}
