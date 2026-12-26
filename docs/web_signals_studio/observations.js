import {fields,line} from "../web_map_studio/csv-fields.js";

export const channelNames={
  "00060":["Discharge","ft^3/s","ft³/s"],
  "00065":["Gauge height","ft","ft"],
  "63680":["Turbidity","_FNU","FNU"]
};
export const archiveID="USGS-14242580";
export const MAX_ROWS=250000;
export const MAX_FILE=32*1024*1024;
const check=(ok,why)=>{if(!ok)throw Error(why)};
const maximum=253402300799999;

export function timestamp(s){
  if(typeof s==="number"){
    check(Number.isSafeInteger(s)&&s>=0&&s<=maximum,"Use whole UTC milliseconds since 1970.");
    return s;
  }
  const m=typeof s==="string"&&/^(\d{4})-(\d\d)-(\d\d)T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(s);
  check(m&&+m[1]>=1970&&+m[2]>=1&&+m[2]<=12&&+m[3]>=1&&
    +m[3]<=new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate(),"Use an ISO timestamp with Z or an explicit UTC offset.");
  return timestamp(Date.parse(s));
}
function text(v,kind,empty=false){
  if(empty&&v==null)return "";
  check(typeof v==="string","Expected a "+kind+".");
  const s=v.trim();
  check((s||empty)&&s.length<=(kind==="channel"?128:96)&&!/^[=+@-]|[\u0000-\u001f\u007f]/u.test(s),"Invalid "+kind+".");
  return s;
}
function numeric(v,kind){
  if(typeof v==="string"){
    check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v),"Invalid "+kind+".");
    v=Number(v);
  }
  check(Number.isFinite(v)&&Math.abs(v)<=1e100,"Invalid "+kind+".");
  return v;
}
function place(lat,lon){
  if((lat==null||lat==="")&&(lon==null||lon===""))return null;
  const x=numeric(lon,"longitude"),y=numeric(lat,"latitude");
  check(Math.abs(y)<=90&&Math.abs(x)<=180,"Check the station coordinates.");
  return {lat:y,lon:x};
}

function assemble(){
  const stations=new Map();
  let count=0,channelCount=0;
  function add(row){
    check(++count<=MAX_ROWS,"Choose at most 250,000 observations.");
    const id=text(row.station,"station"),label=text(row.channel,"channel");
    const pos=place(row.latitude,row.longitude);
    let station=stations.get(id);
    if(!station){
      check(stations.size<32,"Choose at most 32 stations.");
      station={id,pos,channels:new Map()};
      stations.set(id,station);
    }
    if(!station.pos)station.pos=pos;
    check(!pos||(station.pos.lat===pos.lat&&station.pos.lon===pos.lon),"A station moved. Group fixed positions separately.");
    const unit=text(row.unit,"unit",true);
    let channel=station.channels.get(label);
    if(!channel){
      check(++channelCount<=128&&station.channels.size<24,"Use at most 24 channels per station and 128 in total.");
      channel={label,unit,records:[]};station.channels.set(label,channel);
    }
    check(channel.unit===unit,"Use one unit per station and channel.");
    const quality=text(row.quality,"quality",true);
    const qualifier=text(row.qualifier,"qualifier",true);
    const value=row.value===null||row.value===""?NaN:numeric(row.value,"reading");
    const t=timestamp(row.time);
    let seq="";
    if(row.seq!==undefined&&row.seq!==""){
      seq=String(row.seq);
      check(/^\d{1,20}$/.test(seq)&&BigInt(seq)<=18446744073709551615n,"Invalid sequence number.");
    }
    channel.records.push({t,value,quality,qualifier,seq});
  }
  function finish(){
    check(count,"No field observations found.");
    for(const site of stations.values()){
      site.channels=[...site.channels.values()];
      const stamps=new Set();
      site.start=Infinity;site.end=-Infinity;
      for(const ch of site.channels){
        const r=ch.records.sort((a,b)=>a.t-b.t);
        const steps=[];
        for(let j=1;j<r.length;j++){
          const dt=r[j].t-r[j-1].t;
          check(dt>0,"Duplicate timestamp in "+site.id+" / "+ch.label+".");
          steps.push(dt);
        }
        steps.sort((a,b)=>a-b);
        ch.interval=steps.length?steps[(steps.length-1)>>1]:0;
        ch.gap=Math.floor(1.5*ch.interval);
        ch.times=BigUint64Array.from(r,a=>BigInt(a.t));
        ch.values=Float64Array.from(r,a=>a.value);
        // Only the display rows are materialised after import. Transfer the
        // original times and values directly from a worker for large files.
        const words=new Map([["",0]]);
        function key(s){
          if(!words.has(s))words.set(s,words.size);
          return words.get(s);
        }
        ch.quality=new Uint32Array(r.length);
        ch.qualifier=new Uint32Array(r.length);
        if(r.some(a=>a.seq))ch.sequence=new BigUint64Array(r.length);
        if(ch.sequence)ch.sequenced=new Uint8Array(r.length);
        for(let i=0;i<r.length;i++){
          const row=r[i];
          stamps.add(row.t);
          ch.quality[i]=key(row.quality);
          ch.qualifier[i]=key(row.qualifier);
          if(row.seq){
            ch.sequence[i]=BigInt(row.seq);
            ch.sequenced[i]=1;
          }
        }
        ch.words=[...words.keys()];
        ch.latest=r.findLast(a=>Number.isFinite(a.value))??null;
        delete ch.records;
        site.start=Math.min(site.start,r[0].t);
        site.end=Math.max(site.end,r.at(-1).t);
      }
      site.clock=Float64Array.from(stamps).sort();
    }
    return {stations:[...stations.values()],count};
  }
  return {add,finish};
}

const header=["time","station","channel","unit","value","quality","latitude","longitude","qualifier","seq"];
function* rows(source){
  let index=0,number=0;
  while(index<source.length){
    const end=source.indexOf("\n",index);
    const stop=end===-1?source.length:end;
    check(++number<=MAX_ROWS+1000&&stop-index<=65536,"Too many lines or an oversized row.");
    yield source.slice(index,stop).replace(/\r$/,"");
    index=stop+1;
  }
}

export function sample(ch,i){
  return {t:Number(ch.times[i]),value:ch.values[i],quality:ch.words[ch.quality[i]],qualifier:ch.words[ch.qualifier[i]],
    seq:ch.sequenced?.[i]?String(ch.sequence[i]):""};
}

export function fromCSV(source){
  const data=assemble();
  const lines=rows(source.replace(/^\ufeff/,""));
  const keys=fields(lines.next().value??"").map(s=>s.toLowerCase());
  check(keys.length===new Set(keys).size&&keys.every(k=>header.includes(k))&&
        ["time","station","channel","value"].every(k=>keys.includes(k)),
        "Use time, station, channel and value. Optional columns are unit, quality, qualifier, seq, latitude and longitude.");
  let i=0;
  for(const rowText of lines){
    i++;
    if(!rowText.trim())continue;
    try{
      const cells=fields(rowText);
      check(cells.length===keys.length,"Check the number of columns.");
      const row={};
      keys.forEach((k,i)=>row[k]=cells[i]);
      data.add(row);
    }catch(e){throw Error("Line "+(i+1)+". "+e.message)}
  }
  return data.finish();
}

export function toCSV(site,start=site.start,end=site.end){
  const rows=[line(header)];
  for(const ch of site.channels){
    for(let i=0;i<ch.times.length;i++){
      const r=sample(ch,i);
      if(r.t<start||r.t>end)continue;
      rows.push(line([new Date(r.t).toISOString(),site.id,ch.label,ch.unit,Number.isFinite(r.value)?r.value:"",
        r.quality,site.pos?.lat,site.pos?.lon,r.qualifier,r.seq]));
    }
  }
  return rows.join("");
}

// Numeric messages from the bm_sensor_bus wire format, one JSON object per line.
export function fromSensorLog(source){
  const data=assemble();
  let i=-1;
  const bytes=new TextEncoder();
  for(const s of rows(source)){
    i++;
    if(!s.trim())continue;
    try{
      const row=JSON.parse(s,(key,value,context)=>{
        // Retain unsigned 64-bit sequence tokens even outside JS integer precision.
        if(key==="seq"&&typeof value==="number"){
          if(Number.isSafeInteger(value))return String(value);
          check(context?.source&&/^\d+$/.test(context.source),"Use a decimal string for a large sequence number.");
          return context.source;
        }
        return value;
      });
      check(row&&typeof row.ts_ms==="number"&&Object.hasOwn(row,"value")&&typeof row.value==="number",
        "Expected a scalar topic, ts_ms and value.");
      check(typeof row.topic==="string"&&bytes.encode(row.topic).length<=128&&
        !/[\x00-\x20\x7f+#]/.test(row.topic)&&row.topic.split("/").length<=16,"Use a scalar sensor topic.");
      const q=row.quality;
      check(q===undefined||Number.isFinite(q)&&q>=0&&q<=1,"Use quality between zero and one.");
      data.add({time:row.ts_ms,station:row.station??"Sensor bus",channel:row.topic,unit:row.unit,
        quality:q===undefined?"":String(q),value:row.value,seq:row.seq});
    }catch(e){throw Error("Line "+(i+1)+". "+e.message)}
  }
  return data.finish();
}

export function fromUSGS(payload,expected){
  check(payload?.type==="FeatureCollection"&&Array.isArray(payload.features),"Choose USGS continuous observations in GeoJSON.");
  check(!payload.links?.some(l=>l.rel==="next")&&
    (payload.numberReturned==null||payload.numberReturned===payload.features.length),
    "The USGS response is incomplete. Choose a shorter period.");
  const data=assemble(),ids=new Map(),rows=payload.features;
  for(const code of Object.keys(channelNames).sort()){
    const [label,unit,display]=channelNames[code];
    for(const f of rows){
      const p=f?.properties;
      if(p?.parameter_code!==code)continue;
      const g=f.geometry,id=p.monitoring_location_id;
      check((!expected||expected===id)&&p.statistic_id==="00011"&&p.unit_of_measure===unit&&
        g?.type==="Point"&&Array.isArray(g.coordinates)&&g.coordinates.length>=2&&g.coordinates.slice(0,2).every(Number.isFinite),
        "Unexpected station, statistic, unit or location from USGS.");
      const key=id+"/"+code;
      if(!ids.has(key))ids.set(key,p.time_series_id);
      check(typeof p.time_series_id==="string"&&p.time_series_id.length>0&&ids.get(key)===p.time_series_id,"Choose one USGS series for each parameter.");
      data.add({station:id,channel:label,unit:display,time:p.time,value:p.value,
        latitude:g.coordinates[1],longitude:g.coordinates[0],quality:p.approval_status,
        qualifier:Array.isArray(p.qualifier)?p.qualifier.join(", "):p.qualifier});
    }
  }
  const out=data.finish();
  check(out.count===rows.length,"Only discharge (00060), gauge height (00065) and turbidity (63680) are supported in USGS GeoJSON.");
  return out;
}

export function nearestRecord(ch,t){
  const a=ch.times;
  let lo=0,hi=a.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(Number(a[mid])<t)lo=mid+1;
    else hi=mid;
  }
  if(lo===0)return 0;
  if(lo===a.length||t-Number(a[lo-1])<=Number(a[lo])-t)return lo-1;
  return lo;
}
