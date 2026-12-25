// Classic, little-endian GeoTIFF 1.1. Both output layouts use four bytes
// per pixel. Keep strips small and leave the raster uncompressed so a GIS
// can read windows without special codecs. Transforms refer to corners.
import {MAX_PIXELS} from "./geotiff.js";

const align=n=>Math.ceil(n/8)*8;
const sizes={2:1,3:2,4:4,12:8};
const encoders={2:"setUint8",3:"setUint16",4:"setUint32",12:"setFloat64"};
const ascii=s=>new TextEncoder().encode(s.replace(/[^\x20-\x7e]/g," ").slice(0,1024)+"\0");

export function writeTiff({width,height,epsg,transform,values,rgba,vertical,credit="",measurement}){
  const dem=values instanceof Float32Array;
  if(measurement&&(!dem||!/^[a-z][a-z0-9_]{0,63}$/.test(measurement.name)||!["degree","m","1"].includes(measurement.unit))){
    throw new Error("Invalid analysis band.");
  }
  const description=measurement?"BloodMagic analysis | "+measurement.name:dem?"Elevation (m)":"Rendered map";
  if(!Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 ||
      width*height>MAX_PIXELS || (dem?values.length:rgba?.length/4)!==width*height){
    throw new Error("Invalid raster or more than 16 megapixels. Reduce the view size.");
  }
  const [x,a,b,y,c,d]=transform;
  if(transform.length!==6 || !transform.every(Number.isFinite) || !Number.isFinite(a*d-b*c) ||
     a*d===b*c || !Number.isInteger(epsg) || epsg<1 || epsg>=32767){
    throw new Error("Missing or invalid georeferencing.");
  }
  const rows=Math.min(height,Math.max(1,Math.floor(262144/(4*width))));
  const n=Math.ceil(height/rows);
  const offsets=Array(n).fill(0);
  const lengths=offsets.map((_,i)=>4*width*Math.min(rows,height-i*rows));
  // PixelIsArea. Only elevation bands carry a vertical datum. A signed
  // height difference has units of length but is never an absolute Z.
  const keys=[[1024,epsg===4326?2:1],[1025,1],[epsg===4326?2048:3072,epsg]];
  // A unit key on its own makes some readers invent a compound CRS.
  // The band always carries the unit, even for an unknown vertical datum.
  if(dem && !measurement && vertical===5703)keys.push([4096,5703],[4099,9001]);
  const tags=[
    [256,4,[width]],[257,4,[height]],[258,3,dem?[32]:[8,8,8,8]],
    [259,3,[1]],[262,3,[dem?1:2]],[270,2,ascii(description+" | "+credit)],
    [273,4,offsets],[277,3,[dem?1:4]],[278,4,[rows]],[279,4,lengths],[284,3,[1]],
    [305,2,ascii("BloodMagic Map Atlas")],
    [34735,3,[1,1,1,keys.length,...keys.flatMap(([id,value])=>[id,0,1,value])]],
  ];
  if(!b && !c && a>0 && d<0){
    tags.push([33550,12,[a,-d,dem?1:0]],[33922,12,[0,0,0,x,y,0]]);
  }else{
    tags.push([34264,12,[a,b,0,x,c,d,0,y,0,0,dem?1:0,0,0,0,0,1]]);
  }
  if(dem){
    const name=measurement?'<Item name="DESCRIPTION" sample="0" role="description">'+measurement.name+'</Item>':"";
    const unit='<Item name="UNITTYPE" sample="0" role="unittype">'+(measurement?.unit??"m")+'</Item>';
    tags.push([339,3,[3]],[42113,2,ascii("nan")],
      [42112,2,ascii('<GDALMetadata>'+name+unit+'</GDALMetadata>')]);
  }else tags.push([338,3,[2]]); // straight, unassociated alpha
  tags.sort((a,b)=>a[0]-b[0]);

  // Resolve the variable-length tag arrays before writing strip offsets.
  let end=align(8+2+12*tags.length+4);
  const locations=tags.map(([,type,data],i)=>{
    const size=sizes[type]*data.length;
    if(size<=4)return 18+12*i;
    const at=end;
    end=align(end+size);
    return at;
  });
  for(let i=0;i<n;i++)offsets[i]=end+4*rows*width*i;
  const head=new DataView(new ArrayBuffer(end));
  const u16=(i,v)=>head.setUint16(i,v,true);
  const u32=(i,v)=>head.setUint32(i,v,true);
  u16(0,0x4949);u16(2,42);u32(4,8);u16(8,tags.length);
  tags.forEach(([id,type,data],i)=>{
    const record=10+12*i,at=locations[i];
    u16(record,id);u16(record+2,type);u32(record+4,data.length);
    if(at!==record+8)u32(record+8,at);
    data.forEach((v,j)=>head[encoders[type]](at+j*sizes[type],v,true));
  });
  let pixels=dem?values:rgba;
  if(dem && new Uint8Array(Uint16Array.of(1).buffer)[0]!==1){
    pixels=new DataView(new ArrayBuffer(values.byteLength));
    values.forEach((v,i)=>pixels.setFloat32(4*i,v,true));
  }
  return new Blob([head,pixels],{type:"image/tiff"});
}

export function elevationTiff(grid,values,original){
  const {left,top,step,width,height}=grid;
  const src=original||{values,width,height,epsg:3857,transform:[left,step,0,top,0,-step]};
  return writeTiff({...src,vertical:grid.unit==="NAVD88"?5703:undefined,
    credit:(grid.credit||"USGS 3DEP")+" | "+grid.unit});
}

// Clip off any margins left by Fit. Export only the registered map layers.
// The cursor, measurement handles, scale and controls belong to the PNG.
export function viewTiff(grid,camera,canvas,credit){
  const ctx=canvas.getContext("2d"),dpr=ctx.getTransform().a;
  const [l,t]=camera.screen(0,0),[r,b]=camera.screen(grid.width,grid.height);
  const x=Math.max(0,Math.round(l*dpr)),y=Math.max(0,Math.round(t*dpr));
  const width=Math.min(canvas.width,Math.round(r*dpr))-x;
  const height=Math.min(canvas.height,Math.round(b*dpr))-y;
  const [u,v]=camera.world(x/dpr,y/dpr);
  const step=grid.step/(dpr*camera.scale);
  if(width*height>MAX_PIXELS)throw new Error("Reduce the view to 16 megapixels or less.");
  const rgba=ctx.getImageData(x,y,width,height).data;
  return writeTiff({width,height,epsg:3857,rgba,credit,
    transform:[grid.left+grid.step*u,step,0,grid.top-grid.step*v,0,-step]});
}
