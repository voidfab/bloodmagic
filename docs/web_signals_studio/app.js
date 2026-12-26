import {$,date,number,time} from "./drawing.js";
import {signals} from "./bridge.js";
import {radar} from "./radar.js";
import {readRadar} from "./volume.js";
import {fromCSV,nearestRecord,sample} from "./observations.js";
import {dashboard} from "./dashboard.js";
import {readHeights,towerSite,boulderSite,siteGrid} from "./locator.js";
import {trace} from "./trace.js";
import {exportDialog} from "./export.js";
import {chooser} from "./sources.js";

async function resource(name,signal=AbortSignal.timeout(15000)){
  const r=await fetch(new URL("./data/"+name,import.meta.url),{signal});
  if(!r.ok)throw Error("Could not load "+name+".");
  return r;
}
// A selection loads one matched pair. Keep a good pair visible if switching
// fails, but allow either half of the initial example to work on its own.
async function example(key,signal,partial=false){
  const local=key==="boulder";
  const series=local?"boulder":"toutle",station=local?"KFTG":"KRTX";
  const credit=local?"USGS-06730200 · 2013-09-10 to 2013-09-16 UTC":"USGS-14242580 · 2023-12-03 to 2023-12-10 UTC";
  function recover(e){
    if(!partial)throw Error("Could not open the reference pair. The previous selection is unchanged.");
    console.warn("Reference layer unavailable",e.message);
    return null;
  }
  const [data,volume]=await Promise.all([
    resource(series+".csv",signal).then(r=>r.text()).then(fromCSV).catch(recover),
    resource(station.toLowerCase()+".bin",signal).then(r=>readRadar(r.body)).catch(recover)
  ]);
  if(data)Object.assign(data,{source:"USGS",credit});
  if(volume)volume.credit=local?"NOAA KFTG20130912_042509_V06":"NOAA KRTX20231205_221249_V06";
  return {data,volume};
}
function expose(snapshot){
  function click(id){
    const el=$(id);
    if(!el||el.disabled||el.closest("[hidden],[inert]")||el.tagName!=="BUTTON")return {ok:false};
    el.click();
    return {ok:true};
  }
  window.__bloodmagic={
    snapshot,click,navigate:n=>click(["radar","traces","connect"][Number(n)]),
    assertState(key,expected){const actual=snapshot()[key];return {ok:actual===expected,actual,expected}},
    mcpTools:()=>({app:"signals_studio",tools:["snapshot","click","navigate","assertState"]})
  };
}

async function start(){
  const main=document.querySelector("main"),params=new URLSearchParams(location.search);
  const [kernel,initial]=await Promise.all([
    signals(),example(params.get("event"),undefined,true),StudioUI.loadFonts()
  ]);
  let {data,volume}=initial;
  let stationIdx=0,stamp,ray,channel=0,linked,reading,fix;
  const requested=new WeakSet();
  const active=()=>data?.stations[stationIdx];
  // An imported station can overlap the archive by chance. Only carry a
  // radar mark into Channels after seeing this station alongside the scan.
  const marker=()=>linked===active()?ray?.time:null;
  const panel=dashboard(kernel,{move:t=>stamp=t,station:n=>{stationIdx=n;loadContext();return marker()}});
  function loadContext(){
    const site=active(),grid=siteGrid(site);
    if(!grid||requested.has(site))return;
    requested.add(site);
    resource(grid.file).then(r=>readHeights(r.body)).then(z=>panel.setTerrain(site,{...grid,z}))
      .catch(e=>console.warn("Station overview unavailable",e.message));
  }
  const plot=trace($("plot"),kernel,choose);
  const map=radar(kernel,field=>{
    ray=field;
    if(linked&&reading==null){
      const ch=linked.channels[channel];
      reading=Number(ch.times[nearestRecord(ch,field.time)]);
      stamp=reading;
    }
    nearby();
  });
  const inputs=chooser(accept,panel.stop,example,active);
  function examples(){
    if(data?.credit)$("siteID").value=active().id.slice(5);
    const creek=data?.credit?boulderSite(active()):volume?.station==="KFTG";
    $("sampleLog").href=creek?"data/boulder.csv":"data/toutle.csv";
    $("sampleRadar").href=creek?"data/kftg.bin":"data/krtx.bin";
    $("sampleRadar").download=creek?"KFTG.radar.gz":"KRTX.radar.gz";
  }

  function choose(ch,i){
    reading=Number(ch.times[i]);
    stamp=reading;
    nearby();
  }
  function nearby(){
    if(!linked){
      const s=volume.slices[ray.k];
      const values=s.codes.subarray(ray.ray*s.cols,(ray.ray+1)*s.cols);
      let high=-Infinity,count=0;
      for(const code of values)if(code){count++;high=Math.max(high,code/2-33)}
      $("rayInfo").textContent=count+" of "+s.cols+" gates have a return along this ray."+
        (count?" The strongest return is "+high.toFixed(1)+" dBZ.":"");
      return;
    }
    const ch=linked.channels[channel];
    const {r}=plot(ch,linked.start,linked.end,reading,ray.time);
    $("value").textContent=r?number(r.value):"—";
    $("unit").textContent=ch.unit;
    $("quality").textContent=r?(r.quality||"Unrated").toUpperCase()+"　/　"+number(ch.times.length):"NO READING";
    $("mark").textContent=r?date(r.t).slice(0,6)+"　/　"+time(r.t):"—";
    $("match").disabled=Math.abs(Number(ch.times[nearestRecord(ch,ray.time)])-ray.time)>ch.interval/2;
  }
  function link(){
    // Never imply a contemporary reading was captured during a historical scan.
    const station=active()?.start<=volume.end&&active()?.end>=volume.start?active():null;
    const changed=station!==linked;
    if(changed)channel=0;
    linked=station;
    fix=kernel.stationOffset(volume,linked?.pos);
    if(fix)fix.name=towerSite(linked)?"Tower Road":boulderSite(linked)?"N 75th St":"Station";
    $("nearby").hidden=!linked;
    $("unlinked").hidden=!!linked;
    reading=linked?stamp:null;
    if(linked){
      $("channel").replaceChildren(...linked.channels.map((ch,i)=>new Option(ch.label,i)));
      $("channel").value=channel;
      const label=data.credit&&fix?"USGS "+linked.id.slice(5)+"　·　"+fix.name.toUpperCase():
        data.source.toUpperCase()+"　·　"+(fix?"IN RANGE":"TIME MATCH");
      $("label").textContent="02　/　"+label;
      $("river").textContent=towerSite(linked)?"TOUTLE RIVER":boulderSite(linked)?"BOULDER CREEK":linked.id.toUpperCase();
    }
    $("origin").textContent="RECORDED　/　"+date(volume.start)+"　·　"+time(volume.start).slice(0,8)+"–"+time(volume.end);
    $("source").textContent=(volume.credit?"NOAA NEXRAD":"LOCAL RADAR")+"　/　"+volume.station+(linked?"　/　"+linked.id:"");
    $("hint").textContent=map.hint();
    return changed;
  }
  function show(channels,reload=false){
    const empty=!data&&!volume;
    main.hidden=empty;
    $("loading").hidden=!empty;
    $("export").disabled=empty;
    $("radar").disabled=!volume;
    $("traces").disabled=!data;
    if(empty){
      $("loading").textContent="Reference files unavailable. Use + Data to open your own observations or radar volume.";
      $("hint").textContent="";
      return;
    }
    channels=!!data&&(channels||!volume);
    $("weather").hidden=$("commands").hidden=channels;
    $("dashboard").hidden=!channels;
    main.classList.toggle("channels",channels);
    $("radar").setAttribute("aria-pressed",String(!channels));
    $("traces").setAttribute("aria-pressed",String(channels));
    loadContext();
    if(channels){
      panel.view(data,stationIdx,stamp,marker());
    }else{
      panel.stop();
      const changed=link();
      if(reload||!ray)map.load(volume,fix);
      else if(changed)map.setSite(fix);
      else map.draw();
    }
  }
  function accept(result){
    if(result.terrain){
      panel.setTerrain(active(),result.terrain);
      show(true);
    }else if(result.data){
      data=result.data;volume=result.volume;stationIdx=channel=0;stamp=undefined;
      examples();
      show(false,true);
    }else if(result.volume){
      volume=result.volume;
      if(active()?.start<=volume.end&&active()?.end>=volume.start)stamp=undefined;
      show(false,true);
    }else{
      data=result;stationIdx=0;
      stamp=active().end;
      show(true);
    }
  }
  $("radar").onclick=()=>show(false);
  $("traces").onclick=()=>show(true);
  $("full").onclick=()=>{
    stamp=reading;
    show(true);
  };
  $("pickData").onclick=inputs.open;
  $("refresh").onclick=()=>inputs.refresh(active().id,data.hours);
  $("channel").onchange=e=>{channel=+e.target.value;nearby()};
  $("match").onclick=()=>{const ch=linked.channels[channel];choose(ch,nearestRecord(ch,ray.time))};
  $("info").onclick=()=>{panel.stop();$("about").showModal()};
  for(const button of document.querySelectorAll(".close"))button.onclick=()=>button.closest("dialog").close();

  const isRadar=()=>$("dashboard").hidden;
  exportDialog(()=>({
    isRadar:isRadar(),original:!!volume?.credit,site:isRadar()?linked:active(),
    data:isRadar()&&!linked?null:data,volume,field:ray,channel,stamp:reading,
    map,kernel,snapshot,range:isRadar()?null:panel.window()
  }),panel.stop);
  function snapshot(){
    if(main.hidden)return {mode:2,view:"empty",channels:[],field:null};
    const radarView=isRadar();
    const t=radarView?reading:stamp;
    const selected=radarView?linked:active();
    const source=selected?data:null;
    const frame=radarView?null:panel.window();
    const aim=kernel.stationOffset(volume,selected?.pos);
    const offset=aim?{bearingDeg:aim.b,groundKm:aim.d}:null;
    return {format:"BloodMagic Field Signals 1",mode:radarView?0:1,view:radarView?"radar":"channels",site:selected?.id??null,
      recorded:!source?.connected,source:source?.source??null,checked:source?.checked??null,t:t??null,
      position:selected?.pos??null,window:frame?{first:frame.from,last:frame.until,page:frame.page+1}:null,
      radar:volume?.station??null,radarOrigin:volume?{lat:volume.lat,lon:volume.lon}:null,
      field:ray??null,camera:map.camera(),
      stationOffset:offset,terrain:frame?.terrain?.report()??null,
      sources:{observations:source?.credit??source?.url??source?.source??null,
        radar:volume?(volume.credit??"Local Level II"):null,
        radarInterval:volume?[volume.start,volume.end]:null,
        terrain:frame?.terrain?.grid.source??null},
      units:{timestamps:"Unix ms",angles:"degrees",distances:"km",height:"km above antenna",reflectivity:"dBZ",terrain:"m"},
      channels:selected?.channels.map(ch=>{
        const r=sample(ch,nearestRecord(ch,t));
        const near=Math.abs(r.t-t)<=ch.interval/2;
        return {label:ch.label,unit:ch.unit,t:near?r.t:null,
          value:near&&Number.isFinite(r.value)?r.value:null,quality:near?r.quality:null,qualifier:near?r.qualifier:null,
          seq:near?r.seq:null,intervalMs:ch.interval,latest:ch.latest?.t??null,
          freshness:kernel.state(!source.connected,ch.latest?.t,Date.now(),3600000)};
      })??[]};
  }
  addEventListener("resize",()=>{isRadar()?map.draw():panel.draw()});
  addEventListener("keydown",e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector("dialog[open]")||
       e.target.closest("input,select,button,a,[contenteditable]"))return;
    if(e.key===" "&&!isRadar()){e.preventDefault();$("play").click()}
    if(e.key==="?")$("info").click();
    if(e.key.toLowerCase()==="e")$("export").click();
  });

  examples();
  const t=Number(params.get("time"));
  if(data&&Number.isSafeInteger(t)&&t>=active().start&&t<=active().end)stamp=t;
  show(false,true);
  if(volume&&params.get("view")==="volume")await map.toggle(true);
  const interval=params.get("view")==="interval";
  if(data&&(interval||params.get("view")==="channels"||params.get("mode")==="1"))show(true);
  if(data&&interval&&params.get("mode")!=="2")await panel.compare(params.get("range")==="ray-peak");
  if(data&&!volume)$("hint").textContent="The archived radar is unavailable. Use + Data to open another volume.";
  expose(snapshot);
  document.body.dataset.ready="1";
  if(params.get("mode")==="2")inputs.open();
}

start().catch(e=>{
  document.querySelector("main").hidden=true;
  $("loading").hidden=false;$("loading").textContent=e.message;console.error(e);
});
