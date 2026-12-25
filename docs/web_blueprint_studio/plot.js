// A1 landscape plot primitives. Every coordinate and pen width in this
// module is a physical millimetre on the printed page.
import {disciplines} from "./fixtures.js";

export const page=[841,594];
const paper={
  background:"#ffffff",panel:"#f0f5f6",shading:"#e3edef",ink:"#142b38",mid:"#3b6074",
  fine:"#577789",grid:"#9ab0bb",accent:"#a33911",title:"#ffffff",
  opening:"#ad461a",security:"#aa2514",smart:"#14623e",network:"#593992",sensor:"#006879",safety:"#8b5300"
};
const night={
  background:"#0a141c",panel:"#0d1c26",shading:"#152833",ink:"#e3f3f8",mid:"#95bccd",
  fine:"#7599ab",grid:"#395569",accent:"#ff8248",title:"#091821",
  ...Object.fromEntries(Object.entries(disciplines).map(([k,v])=>[k,v.color]))
};

export const n=value=>+Number(value).toFixed(3);
export const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g," ")
  .replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[x]));
export const mm=value=>Math.round(value*1000).toLocaleString("en-US");
export const sign=z=>(z>0?"+":"")+Number(z.toFixed(3))+" m";
export const path=pts=>pts.map(([x,y],i)=>(i?"L":"M")+n(x)+","+n(y)).join("");
export const short=(s,k)=>s.length<=k?s:s.slice(0,k-1)+"…";

export function scale(span,max){
  const need=span*1000/max;
  if(!Number.isFinite(need)||need<=0)return 100;
  const unit=10**Math.floor(Math.log10(need));
  return [1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,10].map(t=>t*unit).find(q=>q>=need-1e-10)??unit*10;
}

export function plot(title,dark=false){
  const color=dark?night:paper;
  const ink=k=>color[k]??"none";
  const data=[`<svg xmlns="http://www.w3.org/2000/svg" width="841mm" height="594mm" viewBox="0 0 841 594" role="img" fill="none" stroke-linejoin="round">`,
    "<title>"+esc(title)+"</title>"];
  const out=s=>data.push(s);
  const rect=(x,y,w,h,fill="none",stroke="none",width=.24)=>out(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${ink(fill)}" stroke="${ink(stroke)}" stroke-width="${width}"/>`);
  const disc=(x,y,r,fill="background",stroke="mid",width=.28)=>out(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${ink(fill)}" stroke="${ink(stroke)}" stroke-width="${width}"/>`);
  function draw(d,stroke="ink",width=.25,dash="",fill="none"){
    if(d)out(`<path d="${d}" stroke="${ink(stroke)}" stroke-width="${width}" fill="${ink(fill)}"${dash?' stroke-dasharray="'+dash+'"':""}/>`);
  }
  const line=(x,y,a,b,stroke,width,dash)=>draw(path([[x,y],[a,b]]),stroke,width,dash);
  const text=(x,y,s,size=3.5,k="ink",anchor="start",face="mono",angle=0,max=Infinity)=>{
    // The UI never inserts raw project markup. Keep the exported plate
    // portable when opened without the studio's local fonts.
    const family=face==="mono"?"JetBrains Mono,monospace":"IBM Plex Sans Condensed,Arial,sans-serif";
    const squeeze=String(s).length*size*(face==="mono"?.615:.62)>max&&max>0;
    out(`<text x="${n(x)}" y="${n(y)}" fill="${ink(k)}" font-family="${family}" font-size="${size}" text-anchor="${anchor}"${angle?' transform="rotate('+angle+' '+n(x)+' '+n(y)+')"':""}${squeeze?' textLength="'+n(max)+'" lengthAdjust="spacingAndGlyphs"':""}${face==="head"?' font-weight="600"':""}>${esc(s)}</text>`);
  };
  const head=(x,y,s,size=5,k="ink",anchor="start",max)=>text(x,y,String(s).toUpperCase(),size,k,anchor,"head",0,max);
  const finish=()=>data.join("\n")+"\n</svg>\n";
  rect(0,0,841,594,"background");
  return {out,ink,rect,disc,line,draw,text,head,finish,dark};
}

export function frame(p,scene,sheet,scale,ordinal,total){
  const {rect,line,head,text,draw}=p,{doc}=scene;
  rect(12,12,817,570,"none","ink",.55);
  rect(12,12,817,15,"panel","ink",.35);
  rect(12,12,41,15,"accent");
  head(32.5,22.4,sheet.id,7,"title","middle");
  head(60,22.3,sheet.title,7,"ink","start",406);
  text(821,21.7,doc.title.toUpperCase()+"    /    "+sheet.id+"    /    "+String(ordinal).padStart(2,"0")+"  OF  "+String(total).padStart(2,"0"),3.5,"mid","end","mono",0,317);
  for(let i=0;i<12;i++){
    const x=12+(i+.5)*817/12;
    for(const y of [8.5,589])text(x,y,String(i+1).padStart(2,"0"),2.5,"fine","middle");
    if(i)for(const y of [12,582])line(x-817/24,y,x-817/24,y+(y===12?-5:5),"mid",.27);
  }
  for(let i=0;i<8;i++){
    const y=12+(i+.5)*570/8;
    for(const x of [6.5,835])text(x,y+1,String.fromCharCode(65+i),2.7,"mid","middle");
    if(i)for(const x of [12,829])line(x,y-570/16,x+(x===12?-5:5),y-570/16,"mid",.27);
  }
  rect(12,527,817,55,"panel","ink",.35);
  for(const x of [193,376,641,725])line(x,527,x,582,"ink",.34);
  head(20,537,"Graphic scale",4,"mid");
  if(scale){
    const m=scale/10,width=m*1000/scale;
    for(let i=0;i<5;i++){
      const x=21+width*i/5;
      rect(x,551,width/5,4,i%2?"panel":"ink","ink",.24);
      text(x,548,String(n(m*i/5)),3,"ink","middle");
    }
    text(22+width,548,n(m)+" m",3,"ink","middle");
    text(20,567,"100 mm at full size",3.2,"mid");
    text(20,575,"Check this bar before scaling.",3.2,"mid");
  }else text(20,555,"Refer to dimensions",3.6,"ink");
  if(sheet.kind==="plan"||sheet.kind==="site"||sheet.kind==="civil"){
    const bearing=doc.site?.bearing??0;
    p.out(`<g transform="translate(162 551) rotate(${-n(bearing)})">`);
    draw("M0,-12 L4,5 L0,3 L-4,5 Z","ink",.36);
    draw("M0,-12 L4,5 L0,3 Z","none",0,"","accent");
    head(0,-14,doc.site?"N":"Y",4.2,"ink","middle");p.out("</g>");
    text(162,575,doc.site?"TRUE NORTH":"LOCAL GRID",2.9,"mid","middle");
  }
  head(201,537,"Drawing notes",4,"mid");
  const notes=[
    sheet.kind==="plan"?"Dimensions in mm. Levels in metres.":sheet.kind==="civil"?"Local grid in metres. Heights in survey datum.":"Local grid in metres. Elevations from project zero.",
    "Verify dimensions and registration before use.",
    "Do not use for construction or field location.",
    doc.site?.sample?"Example placement on surveyed terrain.":"Local file. Verify the site control and height datum."
  ];
  notes.forEach((s,i)=>text(201,547+i*8.7,s,3.35,i===2?"accent":"ink"));
  head(386,537,"Project    /    BloodMagic Blueprint Studio",4,"mid");
  head(386,556,doc.title,14,"ink","start",245);
  head(386,574,sheet.title,7,"mid","start",245);
  head(649,537,"Sheet scale",4,"mid");
  head(649,555,scale?"1 : "+n(scale):"NTS",9.4,"ink","start",68);
  text(649,573,"A1   /   841 × 594",3.45,"mid");
  head(733,537,"Sheet number",4,"mid");
  head(733,560,sheet.id,18,"accent","start",88);
  text(733,574,doc.site?.sample?"STUDY  /  EXAMPLE":"STUDY  /  FOR REVIEW",3.35,"mid");
}

export function key(p,x,y,w,counts){
  const {rect,head,line,text}=p;
  head(x,y,"Systems",5,"ink");head(x+w,y,"Count",4,"mid","end");
  line(x,y+3,x+w,y+3,"mid",.32);
  Object.entries(disciplines).forEach(([id,sys],i)=>{
    const b=y+12+10.3*i;
    rect(x,b-3.5,4,4,id);
    text(x+8,b,sys.name,3.65,"ink");
    text(x+w,b,counts[id]??0,3.65,"mid","end");
  });
}
