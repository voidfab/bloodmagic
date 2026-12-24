// Small binary controls shared by the Node and optional browser checks.
// No geospatial SDK, network access or private survey file is needed.
const {deflateSync}=require("node:zlib");

function tiff({big=false,le=true,point=false,model=1,epsg=32610,compressed=true}={}){
  const buffer=Buffer.alloc(4096),v=new DataView(buffer.buffer);
  const short=(i,n)=>v.setUint16(i,n,le),long=(i,n)=>v.setUint32(i,n,le);
  const number=(i,n)=>v.setFloat64(i,n,le);
  const wide=(i,n)=>v.setBigUint64(i,BigInt(n),le),offset=big?wide:long;
  const width=8,height=8,pixels=new Uint8Array(width*height*2);
  const view=new DataView(pixels.buffer);
  for(let y=0;y<height;y++){
    let prev=0;
    for(let x=0;x<width;x++){
      const raw=x===3 && y===2?-9999:100+3*x-2*y;
      view.setInt16((y*width+x)*2,compressed?raw-prev:raw,le);
      prev=raw;
    }
  }
  const codes=[1024,0,1,model,1025,0,1,point?2:1,2048,0,1,4326,
    3072,0,1,epsg,4096,0,1,5703,4099,0,1,9001];
  const matrix=[10,1,0,562400,1,-10,0,5115600,0,0,1,0,0,0,0,1];
  const data=compressed?deflateSync(pixels):pixels;
  const entries=[
    [256,4,[width]],[257,4,[height]],[258,3,[16]],[259,3,[compressed?8:1]],
    [262,3,[1]],[273,4,[2048]],[277,3,[1]],[278,4,[height]],[279,4,[data.length]],
    [317,3,[compressed?2:1]],[339,3,[2]],[34264,12,matrix],
    [34735,3,[1,1,1,codes.length/4,...codes]],[42113,2,[...Buffer.from("-9999\0")]],
  ];
  short(0,le?0x4949:0x4d4d);short(2,big?43:42);
  if(big)short(4,8);
  offset(big?8:4,16);
  (big?wide:short)(16,entries.length);
  let i=big?24:18,extra=640;
  for(const [id,type,items] of entries){
    const bytes={2:1,3:2,4:4,12:8}[type],size=items.length*bytes;
    short(i,id);short(i+2,type);offset(i+4,items.length);
    const at=i+(big?12:8);
    let pos=at;
    if(size>(big?8:4)){pos=extra;offset(at,extra);extra+=size;}
    for(const value of items) {
      if(type===2)buffer[pos]=value;
      else ({3:short,4:long,12:number})[type](pos,value);
      pos+=bytes;
    }
    i+=big?20:12;
  }
  buffer.set(data,2048);
  return buffer.subarray(0,2048+data.length);
}

// A tiny LAS 1.4 grid in the same UTM neighbourhood. Include distinct RGB
// channels and one withheld point to exercise record stride and compaction.
function laser(count=64,code=32610){
  const wkt=Buffer.from(`PROJCS["Survey",GEOGCS["WGS 84",AUTHORITY["EPSG","4326"]],AUTHORITY["EPSG","${code}"]]\0`);
  const first=375+54+wkt.length;
  const b=Buffer.alloc(first+36*count);
  b.write("LASF");b.writeUInt16LE(16,6);b[24]=1;b[25]=4;
  b.writeUInt16LE(375,94);b.writeUInt32LE(first,96);b.writeUInt32LE(1,100);
  b[104]=7;b.writeUInt16LE(36,105);b.writeBigUInt64LE(BigInt(count),247);
  b.writeBigUInt64LE(BigInt(count),255);
  const origin=[562408,5115594,80],extent=[70,70,49.5];
  for(let i=0;i<3;i++){
    b.writeDoubleLE(.01,131+i*8);b.writeDoubleLE(origin[i],155+i*8);
    b.writeDoubleLE(origin[i]+extent[i],179+i*16);b.writeDoubleLE(origin[i],187+i*16);
  }
  b.write("LASF_Projection",377);b.writeUInt16LE(2112,393);
  b.writeUInt16LE(wkt.length,395);b.set(wkt,429);
  for(let i=0;i<count;i++){
    const k=first+i*36;
    b.writeInt32LE((i%8)*1000,k);b.writeInt32LE(((i>>>3)%8)*1000,k+4);
    b.writeInt32LE((i%100)*50,k+8);b.writeUInt16LE(i%1000,k+12);
    b[k+14]=17;b[k+15]=i===8?4:0;b[k+16]=i%2?2:5;
    b.writeUInt16LE(i&65535,k+30);b.writeUInt16LE(65535-(i&65535),k+32);b.writeUInt16LE(12290,k+34);
  }
  return b;
}

module.exports={tiff,laser};
