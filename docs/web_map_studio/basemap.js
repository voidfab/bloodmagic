// Cartographic drawing is independent of tile I/O. Keep paths in a common
// 4096-unit grid so a pan or overzoom never decodes or retessellates tiles.
const paints={
  graphite:{
    land:"#1b2228",water:"#0d2534",shore:"#336077",river:"#315871",park:"#24443b",forest:"#20382f",
    work:"#272c31",beach:"#485048",pier:"#293238",footprint:"#343f47",edge:"#48555c",admin:"#b6a0ba",
    rail:"#877e71",casing:"#0d151d",ferry:"#68aabd",walk:"#7b868a",
    roads:["#525e66","#66727c","#879398","#b7c0bf","#d4c6a6","#dba778","#e8a26c"],
    ink:"#f0f1ef",hint:"#bdc8cb",marine:"#86bdd5",halo:"#0c141b",mark:"#f5b481",
  },
  paper:{
    land:"#e6e3d8",water:"#a6c9d4",shore:"#7299aa",river:"#82afbc",park:"#c1d8bf",forest:"#cedfca",
    work:"#dedad4",beach:"#ece0bc",pier:"#d2d4cf",footprint:"#cac7bf",edge:"#b4b1a9",admin:"#806d83",
    rail:"#8d7668",casing:"#aaa99e",ferry:"#336580",walk:"#92928a",
    roads:["#f4f2eb","#fffcf6","#fffef8","#fffef8","#ffe7ac","#ffcf8c","#f5b679"],
    ink:"#142331",hint:"#414f52",marine:"#1e5568",halo:"#ecebe3",mark:"#943f0c",
  },
  carbon:{
    land:"#13171a",water:"#070a0d",shore:"#4f575a",river:"#40484a",park:"#222727",forest:"#1a201f",
    work:"#17191b",beach:"#2c2f2e",pier:"#1d2225",footprint:"#303639",edge:"#44494a",admin:"#9a929b",
    rail:"#73777a",casing:"#0a0c0d",ferry:"#8a9ca3",walk:"#505759",
    roads:["#41484a","#555e62","#727c80","#9ba0a1","#b2b5b5","#c5c8c6","#dfe1e0"],
    ink:"#f5f6f6",hint:"#b7bcbc",marine:"#89999e",halo:"#0a0c0c",mark:"#ff8a56",
  }
};

const types=["service","residential","tertiary","secondary","primary","trunk","motorway"];
const pointRank={city:1,town:3,suburb:5,village:6,neighbourhood:5,quarter:5,hamlet:12,locality:12,
  bay:4,strait:3,sound:2,sea:2,island:5,peak:7,cape:11,park:9,wood:12,station:7,
  ferry_terminal:7,university:7,aquarium:7,museum:8,hospital:9,attraction:8,viewpoint:11};
const marine=["bay","sea","sound","strait","lake","ocean","river"];
const paths=["track","cycleway","footway","steps","path","pedestrian","bridleway","sidewalk"];

function style(layer,type,kind,props){
  if(type===1)return "point";
  if(type===3){
    if(layer.includes("building"))return "footprint";
    if(kind==="pier")return "pier";
    if(/water|ocean/.test(layer)||["water","lake","ocean","reservoir","river"].includes(kind))return "water";
    if(kind==="park"||/park|garden|pitch|grass|cemetery|golf|playground/.test(layer+"/"+kind))return "park";
    if(/wood|forest|reserve|scrub|meadow|wetland/.test(layer+"/"+kind))return "forest";
    if(["beach","sand"].includes(kind))return "beach";
    return /landuse|landcover|use|aeroway/.test(layer)?"work":"land";
  }
  if(layer.includes("water")||/river|stream|canal/.test(kind))return "river";
  if(layer.includes("boundary")||layer.includes("admin"))return kind==="county"||+props.admin_level<=6?"county":"city";
  if(kind==="ferry"||layer.includes("ferry"))return "ferry";
  if(/rail/.test(layer+"/"+kind)||kind==="transit")return "rail";
  if(paths.includes(kind)||props.subclass==="footway")return "walk";
  const key=types.indexOf(kind.replace(/_link$/,""));
  const k=key<0?(kind==="minor"?1:layer.includes("road")?1:0):key;
  return Math.max(0,k-(/_link$/.test(kind)?2:0))+(props.brunnel==="tunnel"||props.is_tunnel?7:0);
}

function roadAnchor(points){
  // Choose a long, nearly straight run on a clipped street centreline.
  let best=null,max=0;
  for(let i=0;i<points.length-2;){
    const x=points[i],y=points[i+1];
    let dx=0,dy=0,j=i;
    for(;j+3<points.length;j+=2){
      const a=points[j+2]-points[j],b=points[j+3]-points[j+1];
      if(a*dx+b*dy<.96*Math.hypot(dx,dy)*Math.hypot(a,b))break;
      dx+=a;dy+=b;
    }
    const len=Math.hypot(dx,dy);
    if(len>max){
      max=len;
      best=[x+dx/2,y+dy/2,Math.atan2(dy,dx)+(dx<0?Math.PI:0),len];
    }
    i=Math.max(i+2,j);
  }
  return best;
}

function shorten(s){
  return s.replace(/\b(Avenue|Street|Northeast|Northwest|Southwest|Southeast|Boulevard|Drive|Road|Place|North|West|East|South)\b/g,
    k=>({Avenue:"Ave",Street:"St",Boulevard:"Blvd",Drive:"Dr",Road:"Rd",Place:"Pl",Northeast:"NE",Northwest:"NW",Southwest:"SW",Southeast:"SE"})[k]||k[0]);
}

export function prepareVector(features){
  const shapes=new Map(),labels=[];
  for(const f of features){
    const {type,props,parts}=f,layer=f.layer.toLowerCase();
    const kind=String(props.class||props.kind||props.highway||props.type||props.place||props.natural||"").toLowerCase();
    const key=style(layer,type,kind,props);
    const name=String(props.name||props["name:en"]||props.name_en||props.ref||"").trim();
    f.style=key;f.name=name;f.kind=kind;
    if(type===1){
      if(!name||name.length>56)continue;
      const rank=pointRank[kind]??(layer.includes("place")?6:11);
      for(const [x,y] of parts)labels.push({name,x,y,kind,rank,poi:/poi|transit|station/.test(layer)});
      continue;
    }
    if(!shapes.has(key))shapes.set(key,new Path2D());
    const path=shapes.get(key);
    for(const p of parts){
      path.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2)path.lineTo(p[i],p[i+1]);
      if(type===3)path.closePath();
      if(name&&name.length<=48&&typeof key==="number"&&key<7&&labels.length<3000){
        const m=roadAnchor(p);
        if(m&&m[3]>64)labels.push({name:shorten(name),x:m[0],y:m[1],angle:m[2],span:m[3],rank:18-key});
      }
    }
  }
  return {features,shapes,labels};
}

export const colors=t=>paints[t]||paints.graphite;

export function paintTile(c,tile,view,tags){
  const {content,x,y,size}=tile,{zoom,theme,roads,buildings,places,limits,paths}=view;
  const p=colors(theme),unit=size/4096,scale=Math.max(.47,Math.min(3,2**((zoom-15)*.31)));
  c.save();
  c.beginPath();
  // Round clip edges to the same device pixel on adjacent tiles. Buffered
  // features still cross an edge, keeping road casings seamless.
  const d=c.getTransform().a,px=v=>Math.round(v*d)/d;
  c.rect(px(x),px(y),px(x+size)-px(x),px(y+size)-px(y));c.clip();
  c.translate(x,y);c.scale(unit,unit);
  c.lineJoin="round";c.lineCap="round";
  const shape=(key,fill,stroke,width,dash)=>{
    const path=content.shapes.get(key);
    if(!path)return;
    if(fill){c.fillStyle=fill;c.fill(path);}
    if(stroke){
      c.lineWidth=width/unit;c.strokeStyle=stroke;
      if(dash)c.setLineDash(dash.map(v=>v/unit));
      c.stroke(path);
      if(dash)c.setLineDash([]);
    }
  };
  shape("land",p.land,view.ocean?p.shore:null,.8);
  for(const key of ["work","forest","park","beach"])shape(key,p[key]);
  shape("water",p.water,p.shore,.72);
  shape("river",null,p.river,1.1*scale);
  shape("pier",p.pier,p.edge,.7);
  if(buildings)shape("footprint",p.footprint,zoom>14.8?p.edge:null,.55);
  if(limits){
    shape("city",null,p.admin,.75,[2,4]);
    shape("county",null,p.admin,1.3,[7,4,1,4]);
  }
  if(roads){
    shape("ferry",null,p.ferry,1.3,[6,5]);
    shape("rail",null,p.rail,1.2*scale,[5,2]);
    if(paths&&zoom>13.2)shape("walk",null,p.walk,.85*scale,[1.5,2.5]);
    for(const tunnel of [true,false]){
      c.globalAlpha=tunnel?.52:1;
      for(const border of [true,false])for(let k=0;k<7;k++){
        const width=[1,2.2,2.8,3.6,4.1,5,6][k]*scale;
        shape(k+(tunnel?7:0),null,border?p.casing:p.roads[k],width+(border?1.6*scale:0),tunnel?[4,3]:null);
      }
    }
  }
  c.restore();
  if(places)for(const t of content.labels){
    if(view.hiddenNames?.has(t.name))continue;
    if(t.span&&(!roads||t.span*unit<39||zoom<12))continue;
    if(t.poi&&zoom<13.7)continue;
    if(t.kind==="city"&&zoom>13)continue;
    if(view.ocean&&t.rank===1&&zoom<3.5&&t.name.length>12)continue;
    if(zoom<12&&/^(slip|cove)\s+\d/i.test(t.name))continue;
    if(t.x<0||t.x>=4096||t.y<0||t.y>=4096)continue;
    tags.push({...t,x:x+t.x*unit,y:y+t.y*unit,span:t.span*unit});
  }
}

export function labelMap(c,tags,view,w,h,obstacles=[]){
  const p=colors(view.theme),z=view.zoom;
  const taken=[...obstacles],used=new Map();
  c.save();c.lineJoin="round";c.textAlign="center";c.textBaseline="middle";
  tags.sort((a,b)=>a.rank-b.rank||(b.span||0)-(a.span||0));
  const cap=Math.min(480,Math.max(18,w*h/4200));
  for(const t of tags){
    if(taken.length>cap)break;
    const {x,y,kind,span,angle=0,rank,poi}=t;
    if(x<10||x>w-10||y<12||y>h-12)continue;
    const water=marine.includes(kind);
    const large=!span&&!poi&&rank<=6;
    const last=used.get(t.name);
    if(last&&(!span||Math.hypot(last.x-x,last.y-y)<330))continue;
    const name=large?t.name.toUpperCase():t.name;
    const size=span?(z>16?12:10.7):large?(rank<=2?17:13):poi?11.5:11;
    c.font=(large?"600 ":"500 ")+size+'px '+(large?'"IBM Plex Sans Condensed",sans-serif':'"Inter",sans-serif');
    if("letterSpacing" in c)c.letterSpacing=large?(water?"2.7px":"1.4px"):"0px";
    const width=c.measureText(name).width;
    if(span&&width+5>span)continue;
    const dx=Math.abs(Math.cos(angle)),dy=Math.abs(Math.sin(angle));
    const a=(dx*width+dy*size)/2+(poi?10:z<12?16:5),b=(dy*width+dx*size)/2+(z<12?14:poi?6:4);
    if(x-a<3||x+a>w-3||taken.some(r=>Math.abs(r.x-x)<a+r.a&&Math.abs(r.y-y)<b+r.b))continue;
    taken.push({x,y,a,b});used.set(t.name,t);
    c.save();c.translate(x,y);if(span)c.rotate(angle);
    if(poi){
      c.fillStyle=p.mark;c.fillRect(-width/2-7,-2,4,4);
    }
    c.lineWidth=large?4:3;
    c.strokeStyle=water?p.water:p.halo;c.strokeText(name,0,0);
    c.fillStyle=water?p.marine:large||poi?p.ink:p.hint;c.fillText(name,0,0);
    c.restore();
  }
  c.restore();
  return taken;
}
