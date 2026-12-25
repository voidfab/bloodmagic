import {context,number,mono,download} from "./atlas.js";
import {formats,xyz,tileCentre} from "./tile-source.js";
import {address,tileBounds} from "./spherical.js";
import {tileId} from "./pmtiles.js";

export function bytes(n){
  return n>=1048576?number(n/1048576,2)+" MiB":n>=1024?number(n/1024,1)+" KiB":number(n)+" B";
}

export class Inspector{
  constructor(chart){
    this.chart=chart;
    const el=chart.el;
    el.jump.onsubmit=e=>{
      e.preventDefault();this.go(xyz(el.xyz.value));
    };
    el.bounds.onclick=()=>chart.coverage();
    el.parent.onclick=()=>this.relative(-1);
    for(let i=0;i<4;i++)el["child"+i].onclick=()=>this.relative(i);
    el.hilbertGrid.onclick=e=>{
      const r=el.hilbertGrid.getBoundingClientRect(),{side,x0,y0}=this.neighbors;
      const x=x0+Math.floor((e.clientX-r.left)/r.width*side),y=y0+Math.floor((e.clientY-r.top)/r.height*side);
      this.go(xyz(this.target.z+"/"+x+"/"+y));
    };
    el.metadata.onclick=()=>this.meta();
    chart.resize.observe(el.hilbertGrid);
  }
  get target(){
    const chart=this.chart;
    return address(...(chart.pin?.pos||chart.cam.center),chart.cam.z);
  }
  relative(dir){
    const {z,x,y}=this.target;
    const next=dir===-1?[z-1,Math.floor(x/2),Math.floor(y/2)]:[z+1,x*2+dir%2,y*2+(dir>>1)];
    this.go(xyz(next.join("/")));
  }
  go(t){
    const c=this.chart,{cam}=c,h=c.archive.h;
    if(!t)return c.feedback("Enter a tile ID or Z/X/Y.");
    if(t.z<h.minZoom||t.z>h.maxZoom)return c.feedback("Choose zoom "+h.minZoom+"–"+h.maxZoom+" for this archive.");
    const [w,s,e,n]=tileBounds(t.z,t.x,t.y),b=h.bounds;
    const west=Math.max(w,b[0]),east=Math.min(e,b[2]),south=Math.max(s,b[1]),north=Math.min(n,b[3]);
    if(west>=east||south>=north)return c.feedback("That tile lies outside this archive.");
    const center=tileCentre(t);
    const pos=cam.contains(center)?center:[(west+east)/2,(south+north)/2];
    c.unpin();c.cam.set(pos,t.z+.42);c.feedback("");c.invalidate();
    c.el.xyz.blur();
  }
  meta(){
    const {h,meta}=this.chart.archive;
    download("pmtiles-metadata.json",JSON.stringify({header:h,metadata:meta},null,2),"application/json");
  }
  sync(){
    const c=this.chart,el=c.el,{h,pm}=c.archive;
    const t=this.target,row=c.pool.cache.get(t.key);
    if(document.activeElement!==el.xyz)el.xyz.value=t.key;
    c.text("hilbert",String(t.id));c.text("zoomLevel","Z"+t.z);
    c.text("codec",formats[h.type][0]+" · "+(h.compression===2?"gzip":"plain"));
    c.text("range",h.minZoom+" – "+h.maxZoom);
    c.text("totals",(h.count?number(h.count):"unknown")+" / "+bytes(pm.source.size));
    c.text("rootSize",number(pm.index.length)+(h.leaves.length?" + leaves":" · direct"));
    c.text("bytes",row?.span?row.span.offset+"–"+(row.span.offset+row.span.length-1):"—");
    c.text("lengths",row?.span?bytes(row.span.length)+" / "+bytes(row.raw):"—");
    c.text("content",!row?"Loading…":row.error?"Read failed":row.missing?"Empty":
      row.bitmap?row.bitmap.width+" × "+row.bitmap.height+" px":number(row.content.features.length)+" features");
    el.parent.disabled=t.z<=h.minZoom;
    for(let i=0;i<4;i++)el["child"+i].disabled=t.z>=h.maxZoom;
    if(this.prev!==row){
      this.prev=row;
      el.layers.replaceChildren();
      if(row?.layers)for(const [key,info] of row.layers){
        const item=document.createElement("div"),label=document.createElement("span");
        label.textContent=key;item.title="MVT v"+info.version+" · "+info.extent+" units";
        item.append(label,number(info.count));el.layers.append(item);
      }
      el.layers.hidden=!row?.layers?.size;
    }
    this.diagram(t);
  }
  diagram(t){
    const {c,w,h}=context(this.chart.el.hilbertGrid);
    const side=Math.min(4,2**t.z),x0=t.x-t.x%side,y0=t.y-t.y%side;
    this.neighbors={side,x0,y0};
    const a=w/side,b=h/side,points=[];
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      const id=tileId(t.z,x0+x,y0+y);
      c.fillStyle=id===t.id?"#653521":"#171f25";c.fillRect(x*a+1,y*b+1,a-2,b-2);
      points.push({id,x:(x+.5)*a,y:(y+.5)*b});
    }
    points.sort((a,b)=>a.id-b.id);
    c.lineWidth=1.2;c.strokeStyle="#697f8c";c.beginPath();
    for(const p of points)c.lineTo(p.x,p.y);
    c.stroke();c.textAlign="center";c.textBaseline="middle";c.font="10px "+mono;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      c.fillStyle=p.id===t.id?"#ff8049":"#171f25";c.fillRect(p.x-8,p.y-7,16,14);
      c.fillStyle=p.id===t.id?"#0e1011":"#d1d9df";c.fillText(i,p.x,p.y+.5);
    }
    this.chart.el.hilbertGrid.title="Local Hilbert order from ID "+points[0].id+". Choose a neighbor.";
  }
  files(){
    const {pm,h}=this.chart.archive,t=this.target;
    const {z,x,y,key}=t,span=this.chart.pool.cache.get(key)?.span;
    const [format,ext,mime]=formats[h.type],stem="tile-"+[z,x,y].join("-");
    const [w,s,e,n]=tileBounds(z,x,y);
    const polygon=[[w,s],[e,s],[e,n],[w,n],[w,s]];
    const feature={type:"Feature",properties:{z,x,y,tile_id:t.id,...span},geometry:{type:"Polygon",coordinates:[polygon]}};
    return [
      ["Tile payload",format,async()=>download(stem+"."+ext,await pm.tile(z,x,y),mime),!span],
      ["Stored bytes",h.compression===2?"GZ":"BIN",async()=>download(stem+(h.compression===2?"."+ext+".gz":".bin"),
        await pm.source.read(span.offset,span.length)),!span],
      ["Tile footprint","GeoJSON",()=>download(stem+".geojson",JSON.stringify(feature),"application/geo+json")],
      ["Archive metadata","JSON",()=>this.meta()],
    ];
  }
}
