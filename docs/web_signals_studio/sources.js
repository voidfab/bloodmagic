import {archiveID,channelNames,fromCSV,fromSensorLog,fromUSGS,MAX_FILE} from "./observations.js";
import {bounded,readRadar} from "./volume.js";
import {$,iso} from "./drawing.js";

const decode=bytes=>new TextDecoder("utf-8",{fatal:true}).decode(bytes);

export function requestURL(station,now=Date.now(),hours=24){
  const id=station.trim().toUpperCase().replace(/^USGS-/,"");
  if(!/^\d{8,15}$/.test(id))throw Error("Enter the 8–15 digits of the USGS station number.");
  if(![6,24,168].includes(hours)||!Number.isSafeInteger(now))throw Error("Choose a supported time window.");
  const url=new URL("https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items");
  const end=Math.floor(now/60000)*60000;
  url.searchParams.set("monitoring_location_id","USGS-"+id);
  url.searchParams.set("parameter_code",Object.keys(channelNames).sort().join(","));
  url.searchParams.set("datetime",iso(end-hours*3600000).replace(".000Z","Z")+"/"+iso(end).replace(".000Z","Z"));
  url.searchParams.set("f","json");
  url.searchParams.set("limit","5000");
  return url;
}

export async function usgs(station,hours,signal){
  const url=requestURL(station,Date.now(),hours);
  const res=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store",signal});
  if(res.status===429)throw Error("USGS request limit reached. Try later or open a recording.");
  if(!res.ok||!res.body)throw Error("USGS returned HTTP "+res.status+". Try a shorter window or a different station.");
  const body=JSON.parse(decode(await bounded(res.body,8*1024*1024)));
  const id=url.searchParams.get("monitoring_location_id");
  if(body?.features?.length===0)throw Error("No readings for this station and period. Try a longer window or a different station.");
  const data=fromUSGS(body,id);
  return {...data,source:"USGS",connected:true,checked:Date.now(),hours,url:url.href};
}

export async function local(file,position){
  if(!file||!file.size||file.size>MAX_FILE)throw Error("Choose a non-empty file up to 32 MiB.");
  if(/\.tiff?$/i.test(file.name)){
    const {openTerrain}=await import("./terrain.js");
    return {terrain:await openTerrain(file,position)};
  }
  if(/\.radar\.gz$/i.test(file.name))return {volume:await readRadar(file.stream())};
  const source=decode(new Uint8Array(await file.arrayBuffer()));
  let data;
  if(/\.csv$/i.test(file.name))data=fromCSV(source);
  else if(/\.(?:ndjson|jsonl)$/i.test(file.name))data=fromSensorLog(source);
  else if(/\.(?:geo)?json$/i.test(file.name))data=fromUSGS(JSON.parse(source));
  else throw Error("Choose CSV, USGS GeoJSON, scalar NDJSON, an elevation GeoTIFF or a .radar.gz volume.");
  return {...data,source:"Local file"};
}

function openFile(file,signal,position){
  if(file.size<512*1024||typeof Worker==="undefined")return local(file,position);
  return new Promise((resolve,reject)=>{
    let worker;
    try{worker=new Worker(new URL("./ingest.js",import.meta.url),{type:"module"})}
    catch{resolve(local(file,position));return}
    function stop(){
      signal.removeEventListener("abort",cancel);
      worker.terminate();
    }
    function cancel(){stop();reject(Error("File read cancelled."))}
    worker.onmessage=e=>{
      stop();
      if(e.data.error)reject(Error(e.data.error));
      else resolve(e.data.data);
    };
    worker.onerror=()=>{stop();reject(Error("Could not read this file in the background."))};
    signal.addEventListener("abort",cancel,{once:true});
    worker.postMessage({file,position});
  });
}

// Source changes are atomic. Closing the dialog invalidates a pending read,
// including a local decompression that finishes after the user has cancelled.
export function chooser(accept,stop,example,active){
  const box=$("add"),note=$("note"),buttons=box.querySelectorAll(".sources button,.sources input,.sources select");
  let pending=null;
  function busy(active){
    box.setAttribute("aria-busy",String(active));
    for(const input of buttons)input.disabled=active;
  }
  function cancel(){
    pending?.abort();pending=null;busy(false);
  }
  function open(){
    stop();cancel();
    note.textContent="";note.className="";
    if(!box.open)box.showModal();
  }
  async function read(source,key){
    cancel();
    const request=new AbortController();
    pending=request;busy(true);
    const remote=!source&&!key;
    note.className="";
    note.textContent=key?"Opening the reference recording…":remote?"Reading USGS observations…":"Opening file on this device…";
    const timer=setTimeout(()=>request.abort(),30000);
    try{
      const data=key?await example(key,request.signal):remote?await usgs($("siteID").value,Number($("hours").value),request.signal):await openFile(source,request.signal,active()?.pos);
      if(request!==pending||!box.open)return;
      if(request.signal.aborted)throw Error("The request timed out.");
      accept(data);
      box.close();
    }catch(error){
      if(request!==pending)return;
      note.className="error";
      note.textContent=request.signal.aborted?"The request timed out. Try again or open a recording.":
        remote&&error instanceof TypeError?"Could not reach USGS. The previous data remains available.":String(error.message).slice(0,220);
    }finally{
      clearTimeout(timer);
      if(request===pending){pending=null;busy(false)}
    }
  }
  $("connect").onclick=$("change").onclick=open;
  $("restore").onclick=()=>read(null,"toutle");
  $("boulder").onclick=()=>read(null,"boulder");
  $("tower").onclick=()=>{$("siteID").value=archiveID.slice(5)};
  $("read").onclick=()=>read();
  $("choose").onclick=()=>$("local").click();
  $("local").onchange=e=>{
    const file=e.target.files[0];e.target.value="";
    if(file)read(file);
  };
  box.addEventListener("cancel",cancel);
  box.addEventListener("close",()=>{if(!box.open)cancel()});
  return {open,refresh(id,hours){
    $("siteID").value=id.replace(/^USGS-/,"");
    $("hours").value=String(hours);
    open();read();
  }};
}
