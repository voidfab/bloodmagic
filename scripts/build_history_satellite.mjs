// node scripts/build_history_satellite.mjs /path/to/external/cache
// Contains modified Copernicus Sentinel data 2024. Earth Search COGs
// from the sentinel-2-l2a collection with BOA offsets already applied.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {SurveySource} from "../docs/web_map_studio/survey-bytes.js";
import {openTiff,tiffWindow} from "../docs/web_map_studio/geotiff.js";

const cache=process.argv[2];
if(!cache)throw Error("Supply an external cache for Sentinel data.");
const out=new URL("../docs/web_history_studio/data/",import.meta.url);
mkdirSync(out,{recursive:true});mkdirSync(cache,{recursive:true});
const n=768,step=10,west=558865,north=5120015;
const ids=["A0317","B0511","A0625","B0710","A0807","A0906","B1107"];
const frames=[];
const aliases={B04:"red",B03:"green",B02:"blue",SCL:"scl"};

function item(id,date){
  const path=join(cache,id+"-stac.json");
  if(!existsSync(path)){
    const url="https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/"+id;
    const raw=execFileSync("curl",["-fsSL","--retry","2","--max-time","30",url]);
    assert.equal(JSON.parse(raw).id,id);
    writeFileSync(path,raw);
  }
  const record=JSON.parse(readFileSync(path));
  assert.equal(record.id,id);
  assert.equal(record.collection,"sentinel-2-l2a");
  assert.equal(record.properties.datetime.slice(0,10),date);
  assert.equal(record.properties["earthsearch:boa_offset_applied"],true);
  return record;
}

// The scene classification has a 20 m grid aligned to pairs
// of 10 m pixels. Do not average adjacent land, cloud and snow classes.
async function band(record,name,month){
  const {id,assets}=record;
  const url=assets[aliases[name]].href;
  const root="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/10/T/ES/2024/";
  assert.equal(url,root+month+"/"+id+"/"+name+".tif");
  const p=join(cache,id+"-"+name+".f32");
  const unit=name==="SCL"?2:1;
  if(!existsSync(p)){
    const src=new SurveySource(url);
    const io=await src.open({signal:AbortSignal.timeout(120000)}),meta=await openTiff(io);
    assert.equal(meta.epsg,32610);
    const resolution=step*unit;
    assert.deepEqual(meta.transform,[499980,resolution,0,5200020,0,-resolution]);
    const x=(west-5-499980)/resolution,y=(5200020-north-5)/resolution;
    const window=await tiffWindow(io,meta,[x,y,x+n/unit,y+n/unit]);
    assert.equal(window.width,n/unit);assert.equal(window.height,n/unit);
    writeFileSync(p,new Uint8Array(window.values.buffer));
  }
  const data=readFileSync(p),a=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
  assert.equal(a.length,(n/unit)**2);
  return a;
}

const size=n*n,packed=Buffer.alloc(size*4*ids.length);
for(const [i,d] of ids.entries()){
  const month=Number(d.slice(1,3)),date="2024-"+d.slice(1,3)+"-"+d.slice(3);
  const id="S2"+d[0]+"_10TES_2024"+d.slice(1)+"_0_L2A";
  const record=item(id,date);
  const [r,g,b,scl]=await Promise.all(Object.keys(aliases).map(async name=>{
    for(let attempt=1;;attempt++){
      try{return await band(record,name,month);}
      catch(e){
        if(attempt>=4||!(e instanceof TypeError||e.name==="TimeoutError"))throw e;
        await new Promise(resolve=>setTimeout(resolve,500*attempt));
      }
    }
  }));
  const channels=[r,g,b],black=[95,130,175],codes=new Uint8Array(size);
  let valid=0,snow=0;
  for(let j=0;j<n;j++)for(let x=0;x<n;x++){
    const k=j*n+x;
    const code=scl[(j>>1)*(n/2)+(x>>1)];
    if(!Number.isFinite(r[k]+g[k]+b[k])||![2,4,5,6,7,11].includes(code))continue;
    codes[k]=code;
    if(code===11)snow++;
    valid++;
  }
  for(let channel=0;channel<4;channel++){
    const start=(4*i+channel)*size;
    for(let y=0;y<n;y++){
      let previous=0;
      for(let x=0;x<n;x++){
        const k=y*n+x;
        // One fixed display curve across all seven scenes. The shoulder
        // retains texture on bright snow without losing the dark valleys.
        let value=codes[k];
        if(value&&channel<3){
          const scaled=Math.max(0,(channels[channel][k]-black[channel])/10000);
          value=Math.round(255*Math.min(1,Math.asinh(11*scaled)/Math.asinh(11))**.78);
        }
        packed[start+k]=(value-previous)&255;
        previous=value;
      }
    }
  }
  console.log(id,valid,"valid,",snow,"snow / ice");
  frames.push({date,id,utc:record.properties.datetime,valid,snow});
}
assert.equal(createHash("sha256").update(packed).digest("hex"),
  "21a52475de2d85e2fc144c4673f42c73c0692f09781355e0cc7ad27bb01c24da",
  "The packed scenes have changed. Check the cached bands and source products.");
const bytes=gzipSync(packed,{level:9});
writeFileSync(new URL("snow.bin",out),bytes);
writeFileSync(new URL("snow.json",out),JSON.stringify({format:1,epsg:32610,n,step,west,north,frames},null,2)+"\n");
console.log(bytes.length+" compressed bytes");
