import {$,clamp,iso,date,time,number,surface,dim,white} from "./drawing.js";
import {trace,palette} from "./trace.js";
import {nearestRecord,sample as reading} from "./observations.js";
import {towerSite,boulderSite,locator} from "./locator.js";

const slots=3;
const AGE=3600000;
const duration=ms=>ms%3600000===0?ms/3600000+" h":ms%60000===0?ms/60000+" min":ms%1000===0?ms/1000+" s":ms+" ms";
function strip(host,kernel,choose){
  const node=document.createElement("div");
  node.className="strip";
  node.innerHTML=`<div class="stats">
    <h2></h2><small class="flag"></small>
    <div class="numeral"></div><div class="unit"></div>
    <div class="limits"><button class="hi"></button><button class="lo"></button></div>
  </div><div class="chart"><canvas tabindex="0"></canvas></div>`;
  host.append(node);
  const el=s=>node.querySelector(s);
  const draw=trace(el("canvas"),kernel,choose);
  function read(selector,s){const target=el(selector);target.title=s;target.textContent=s}
  return (ch,index,from,until,stamp,now,recorded,marker)=>{
    node.hidden=!ch;
    if(!ch)return;
    const colour=palette[index%palette.length];
    const {data,r}=draw(ch,from,until,stamp,marker,colour);
    read("h2",ch.label.toUpperCase());
    read(".numeral",r?number(r.value):"—");
    el(".numeral").style.color=colour;
    read(".unit",ch.unit||"No unit");
    const state=kernel.state(recorded,ch.latest?.t,now,AGE);
    const status=r?[r.quality||"Unrated",r.qualifier].filter(Boolean).join(" / "):"No reading";
    const flag=(!recorded?"FEED "+state.toUpperCase()+" · ":"")+status.toUpperCase();
    read(".flag",r&&r.t!==stamp?time(r.t)+" · "+flag:flag);
    if(r)el(".flag").title=iso(r.t)+" · "+flag+(r.seq?" · seq "+r.seq:"");
    el(".flag").dataset.state=state;
    for(const [selector,key] of [[".lo","low"],[".hi","high"]]){
      const button=el(selector),i=data[key];
      button.disabled=!data.count;
      const value=data.count?key.toUpperCase().padEnd(5," ")+number(ch.values[i]):key==="low"?"NO READINGS":"";
      if(button.textContent!==value)button.textContent=value;
      const when=data.count?iso(Number(ch.times[i])):"";
      button.title=data.count?"Go to "+ch.label+" "+key+" at "+when:"No readings";
      button.setAttribute("aria-label",button.title);
      button.onclick=data.count?()=>choose(ch,i):null;
    }
  };
}

export function timeRange(site,t,width){
  const span=width||site.end-site.start;
  const start=clamp(t-Math.floor(span/2),site.start,Math.max(site.start,site.end-span));
  return [start,Math.min(site.end,start+span)];
}

export function dashboard(kernel,callbacks){
  let bundle,site,clock,index=0,span=0,page=0,timer,terrain,reference;
  let from,until;
  const strips=Array.from({length:slots},()=>strip($("strips"),kernel,(ch,i)=>seek(Number(ch.times[i]))));

  const locators=new WeakMap();
  function attach(){
    const grid=locators.get(site);
    terrain=grid?locator(grid,site):null;
  }
  function setTerrain(station,grid){
    if(!grid.local&&locators.get(station)?.local)return;
    locators.set(station,grid);
    if(station===site){attach();draw()}
  }
  function paintTime(){
    const t=clock[index];
    $("dayCursor").textContent=date(t)+"　/　UTC";
    $("stamp").textContent=iso(t).slice(11,t%1000?23:19);
    $("position").value=index;
    $("position").disabled=clock.length===1;
    $("position").style.setProperty("--cursor",100*index/Math.max(1,clock.length-1)+"%");
    $("position").setAttribute("aria-valuetext",iso(t));
    $("prev").disabled=index===0;
    $("advance").disabled=$("latest").disabled=index===clock.length-1;
    const now=Date.now();
    $("strips").dataset.count=Math.min(slots,site.channels.length-page*slots);
    strips.forEach((draw,i)=>{
      const n=page*slots+i;
      draw(site.channels[n],n,from,until,t,now,!bundle.connected,reference);
    });
    $("period").textContent=[from,until].map(t=>iso(t).slice(0,t%1000?23:t%60000?19:16).replace("T"," ")).join(" — ")+" UTC";
  }
  function summary(){
    const now=Date.now(),recorded=!bundle.connected;
    const stamps=site.channels.map(ch=>ch.latest?.t).filter(Number.isFinite);
    const most=stamps.length?Math.max(...stamps):null;
    const state=kernel.state(recorded,most,now,AGE);
    const age=most==null?"":Math.max(0,Math.floor((now-most)/60000))+" MIN AGO";
    $("dataset").textContent=recorded?bundle.source.toUpperCase()+"　/　RECORDED":
      "USGS　/　"+state.toUpperCase()+(most!==null&&state!=="Future"?"　·　"+age:"");
    $("dataset").dataset.state=state;
    $("source").textContent=recorded?bundle.source+"　 /　 "+site.id:
      "USGS　/　CHECKED "+time(bundle.checked)+"　/　OBSERVED "+(most===null?"—":time(most));
  }
  function draw(){
    if($("dashboard").hidden||!site)return;
    const isTower=towerSite(site);
    $("stationName").textContent=isTower?"TOWER ROAD":boulderSite(site)?"BOULDER CREEK":site.id.toUpperCase();
    $("stationName").title=site.id;
    $("stationName").classList.toggle("long",!isTower&&site.id.length>16);
    $("coords").textContent=site.pos?[site.pos.lat.toFixed(5)+"°",site.pos.lon.toFixed(5)+"°"].join("　 /　 "):"NO POSITION SUPPLIED";
    $("terrain").hidden=!terrain;
    $("coverage").hidden=!$("terrain").hidden;
    $("refresh").hidden=!bundle.connected;
    $("channelCount").textContent=site.channels.length;
    $("readCount").textContent=number(site.readings);
    $("breaks").textContent=number(site.breaks);
    $("pager").hidden=site.channels.length<=slots;
    $("pageLeft").disabled=page===0;
    $("pageRight").disabled=(page+1)*slots>=site.channels.length;
    $("pageCount").textContent=(page+1)+" / "+Math.ceil(site.channels.length/slots);
    $("play").disabled=clock.length===1;
    $("measure").disabled=measuring || clock.length===1;
    $("measure").title=clock.length===1?"Measurement needs at least two recorded times":"Compare two timestamps and export an interval";
    $("hint").textContent=terrain?"Drag the locator to inspect the ground surface.":"Drag any trace to inspect the other channels at that time.";
    for(const b of document.querySelectorAll("[data-span]")){
      const w=Number(b.dataset.span);
      b.setAttribute("aria-pressed",String(w===span));
      b.disabled=w>0&&w>=site.end-site.start;
    }
    summary();paintTime();
    if(!$("terrain").hidden)terrain();
    else matrix(site,null,(t,channel)=>{
      const next=Math.floor(channel/slots);
      if(next!==page){page=next;seek(t);draw()}
      else seek(t);
    });
  }
  function stop(){
    clearInterval(timer);timer=null;
    $("playicon").setAttribute("href","#icon-play");$("play").setAttribute("aria-label","Play");
  }
  function position(i){
    index=clamp(i,0,clock.length-1);
    if(clock[index]<from||clock[index]>until)[from,until]=timeRange(site,clock[index],span);
    callbacks.move(clock[index]);paintTime();
  }
  function seek(t){
    stop();
    let l=0,h=clock.length;
    while(l<h){const m=(l+h)>>1;if(clock[m]<t)l=m+1;else h=m}
    if(l&&(l===clock.length||t-clock[l-1]<=clock[l]-t))l--;
    position(l);
  }
  function view(data,station=0,time,marker){
    stop();
    bundle=data;reference=marker??null;
    const changed=site!==data.stations[station];
    site=data.stations[station];
    if(changed){
      page=0;span=0;attach();
      delete $("matrix").dataset.channel;delete $("matrix").dataset.column;
      $("matrix").setAttribute("aria-label","Peak values by channel. Left and right move through time. Up and down change channels.");
      site.readings=site.breaks=0;
      for(const ch of site.channels){
        const stats=kernel.envelope(ch,site.start,site.end,1);
        site.readings+=stats.count;site.breaks+=stats.gaps;
      }
      clock=site.clock;
      $("position").max=clock.length-1;
      $("stationGroup").hidden=data.stations.length===1;
      $("stations").replaceChildren(...data.stations.map((s,i)=>new Option(s.id,i)));
      $("stations").value=station;
      from=site.start;until=site.end;
    }
    seek(time??site.end);draw();
  }

  let measure,measuring=false;
  async function compare(rise=false) {
    if (!site || clock.length<2 || $("measure").disabled) return;
    stop();
    const selected=site;
    measuring=true;
    $("measure").disabled=true;
    try {
      if (!measure) {
        const {measurePanel}=await import("./measure.js");
        measure=await measurePanel(kernel);
      }
      if (selected!==site || $("dashboard").hidden || document.querySelector("dialog[open]")) return;
      measure({site,from,until,ray:reference,rise,channel:page*slots,
        source:bundle.connected?"USGS":"RECORDED",
        apply:(a,b,i)=>{
          if (site!==selected) return;
          from=a;until=b;
          span=a===site.start && b===site.end?0:b-a;
          page=Math.floor(i/slots);
          seek(b);draw();
        }});
    } catch (e) {
      $("hint").textContent="Measurement unavailable. "+e.message;
    } finally { measuring=false;$("measure").disabled=clock.length<2; }
  }
  $("measure").onclick=()=>compare();

  $("stations").onchange=e=>{const n=Number(e.target.value);view(bundle,n,undefined,callbacks.station(n))};
  $("prev").onclick=()=>{stop();position(index-1)};
  $("advance").onclick=()=>{stop();position(index+1)};
  $("latest").onclick=()=>{stop();position(clock.length-1)};
  $("play").onclick=()=>{
    if(timer){stop();return}
    if(index===clock.length-1)position(0);
    $("playicon").setAttribute("href","#icon-pause");
    $("play").setAttribute("aria-label","Pause");
    timer=setInterval(()=>{position(index+1);if(index===clock.length-1)stop()},150);
  };
  $("position").oninput=e=>{stop();position(Number(e.target.value))};
  $("pageLeft").onclick=()=>{page--;draw()};
  $("pageRight").onclick=()=>{page++;draw()};
  for(const b of document.querySelectorAll("[data-span]"))b.onclick=()=>{
    span=+b.dataset.span;
    [from,until]=timeRange(site,clock[index],span);
    draw();
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
  setInterval(()=>{if(!document.hidden&&!$("dashboard").hidden&&bundle?.connected){summary();paintTime()}},30000);
  return {view,draw,stop,setTerrain,seek,compare,window:()=>({from,until,t:clock[index],page,span,site,terrain})};
}

// Fold the record into equal time bins so a narrow, isolated spike does not
// disappear. Each channel has its own scale. The exported matrix is static.
export function matrix(site,target,seek){
  const {c,w,h,text,box}=surface(target??"matrix");
  const groups=[],span=site.end-site.start;
  const stride=(h-28)/site.channels.length;
  const first=date(site.start),last=date(site.end);
  for(const [k,ch] of site.channels.entries()){
    const y=k*stride,pad=stride>29?20:0;
    const slots=ch.interval?Math.floor(span/ch.interval)+1:1;
    const cols=clamp(Math.floor(w/8),1,Math.min(100,slots));
    const lines=clamp(Math.floor((stride-pad)/9),1,Math.min(32,Math.floor(slots/cols))),n=lines*cols;
    const dx=w/cols,dy=(stride-pad)/lines;
    const cells=new Int32Array(n).fill(-1);
    let low=Infinity,high=-Infinity;
    for(let i=0;i<ch.times.length;i++){
      const v=ch.values[i];
      if(!Number.isFinite(v))continue;
      low=Math.min(low,v);high=Math.max(high,v);
      const slot=span?Math.min(n-1,Math.floor((Number(ch.times[i])-site.start)*n/span)):0;
      if(cells[slot]===-1||v>ch.values[cells[slot]])cells[slot]=i;
    }
    if(pad){
      text(ch.label.slice(0,Math.max(3,Math.floor((w-85)/6))).toUpperCase(),0,y+8,white,"left",10);
      if(ch.interval)text(duration(ch.interval),w,y+8,dim,"right",10);
    }
    for(const [i,index] of cells.entries()){
      const level=high===low?1:(ch.values[index]-low)/(high-low);
      c.globalAlpha=index===-1 ? .1 : .17+.83*Math.sqrt(level);
      box((i%cols)*dx,y+pad+Math.floor(i/cols)*dy,dx-1.2,dy-1.2,index===-1?dim:palette[k%palette.length]);
    }
    c.globalAlpha=1;
    groups.push({ch,cells,y:y+pad,dx,dy,lines,cols});
  }
  text(first===last?time(site.start):first,0,h-10);
  text(first===last?time(site.end):last,w,h-10,dim,"right");
  if(!target){
    const canvas=$("matrix");
    let channel=clamp(Number(canvas.dataset.channel)||0,0,groups.length-1);
    let column=clamp(Number(canvas.dataset.column)||0,0,groups[channel].cells.length-1);
    function describe(ch,i){
      return ch.label+" · "+(i<0?"No reading":number(ch.values[i])+" "+ch.unit+" · "+iso(Number(ch.times[i])));
    }
    function cell(e){
      const k=Math.floor(e.offsetY/stride),g=groups[k];
      if(!g||e.offsetY<g.y)return;
      const col=Math.floor((e.offsetY-g.y)/g.dy)*g.cols+Math.floor(e.offsetX/g.dx);
      if(col<0||col>=g.cells.length)return;
      return {k,col};
    }
    function select(k,col){
      channel=k;column=col;
      canvas.dataset.channel=k;canvas.dataset.column=col;
      const {ch,cells}=groups[k],i=cells[col];
      canvas.setAttribute("aria-label",describe(ch,i)+". Arrows move through the matrix.");
      if(i>=0)seek(Number(ch.times[i]),k);
    }
    canvas.onpointermove=e=>{
      const at=cell(e);
      canvas.title=at?describe(groups[at.k].ch,groups[at.k].cells[at.col]):"";
    };
    canvas.onclick=e=>{const at=cell(e);if(at)select(at.k,at.col)};
    canvas.onkeydown=e=>{
      if(!e.key.startsWith("Arrow"))return;
      e.preventDefault();
      const vertical=e.key==="ArrowUp"||e.key==="ArrowDown";
      const shift=e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:1;
      const k=vertical?clamp(channel+shift,0,groups.length-1):channel;
      const cells=groups[k].cells;
      let col=vertical?Math.floor(column*cells.length/groups[channel].cells.length):column+shift;
      while(col>=0&&col<cells.length&&cells[col]<0)col+=shift;
      if(col>=0&&col<cells.length)select(k,col);
    };
  }
}
