// Static SVG is generated only from checked geometry and escaped labels.
// Preserve text and physical dimensions through the browser's PDF printer.
import {sheets} from "./sheets.js";
import {basename} from "./linework.js";
import {download,gestures} from "../web_map_studio/atlas.js";
import {clamp} from "./geometry.js";

function drawing(svg){
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
  if(doc.querySelector("parsererror"))throw Error("Unable to lay out the sheet. Check the drawing labels.");
  return document.importNode(doc.documentElement,true);
}

export function publish(host,id=null){
  const {$,scene,state}=host;
  const pages=sheets(scene,state);
  const requested=pages.findIndex(s=>s.id===id);
  let index=requested>=0?requested:Math.max(0,pages.findIndex(s=>s.kind==="plan"&&s.index===scene.doc.active));
  const file=basename(scene.doc);
  host.modal("Drawing set    /    A1 landscape",`<div id="fac-publish">
    <div class="row" id="fac-sheetbar">
      <button id="fac-prev" title="Previous sheet" aria-label="Previous sheet">←</button>
      <select id="fac-sheet" aria-label="Sheet"></select>
      <button id="fac-next" title="Next sheet" aria-label="Next sheet">→</button>
      <button id="fac-paper" aria-pressed="false">Paper</button>
      <button id="fac-shrink" aria-label="Zoom out">−</button>
      <button id="fac-enlarge" aria-label="Zoom in">+</button>
      <button id="fac-fit-sheet">Fit</button>
    </div>
    <div id="fac-proof" tabindex="0" aria-label="Sheet proof. Drag to pan, scroll to zoom."></div>
    <div id="fac-issue" class="row">
      <p id="fac-scale-note">Print at 100% on A1 with no margins or headers. Verify the scale bar. Printing uses paper colours.</p>
      <button id="fac-svg">Save SVG</button>
      <button id="fac-print">Print sheet</button>
      <button id="fac-print-all" class="primary">Print set / PDF</button>
    </div></div>`);
  const select=$("sheet"),proof=$("proof"),paper=$("paper"),dialog=$("dialog");
  pages.forEach(({id,title},i)=>select.append(new Option(id+"   /   "+title,i)));
  let dark=true,svg,content,z=1,dx=0,dy=0;
  const position=()=>{
    if(!content)return;
    const aspect=841/594;
    const w=Math.min(proof.clientWidth,proof.clientHeight*aspect);
    const h=w/aspect;
    dx=clamp(dx,-w*z*.5,w*z*.5);dy=clamp(dy,-h*z*.5,h*z*.5);
    Object.assign(content.style,{width:w+"px",height:h+"px",transform:`translate(${dx}px,${dy}px) scale(${z})`});
  };
  const fit=()=>{z=1;dx=0;dy=0;position();};
  const zoom=(f,x=proof.clientWidth/2,y=proof.clientHeight/2)=>{
    const s=clamp(f*z,1,28)/z;
    dx+=(x-proof.clientWidth/2-dx)*(1-s);
    dy+=(y-proof.clientHeight/2-dy)*(1-s);z*=s;
    if(z<=1)fit();else position();
  };
  const drag=(x,y)=>{if(z>1){dx+=x;dy+=y;position();}};
  const show=(i,reset=true)=>{
    try{
      const markup=pages[i].svg(dark);
      const node=drawing(markup);
      index=i;select.value=i;
      $("prev").disabled=i===0;$("next").disabled=i===pages.length-1;
      host.set("dialog-title","Drawing set   /   "+(i+1)+" of "+pages.length);
      proof.replaceChildren(node);content=node;svg=markup;
      if(reset)fit();else position();
    }catch(e){host.fail(e.message);}
  };
  gestures(proof,{
    ready:true,drag,zoom,fit,pick:()=>{},
    key:e=>{
      const v={ArrowLeft:[45,0],ArrowRight:[-45,0],ArrowDown:[0,-45],ArrowUp:[0,45]}[e.key];
      if(v)drag(...v);
      return !!v;
    }
  });
  const resize=new ResizeObserver(position);resize.observe(proof);
  dialog.addEventListener("close",()=>resize.disconnect(),{once:true});
  select.onchange=()=>show(+select.value);
  $("prev").onclick=()=>show(index-1);$("next").onclick=()=>show(index+1);
  $("enlarge").onclick=()=>zoom(1.5);$("shrink").onclick=()=>zoom(1/1.5);
  $("fit-sheet").onclick=fit;
  paper.onclick=()=>{dark=!dark;paper.setAttribute("aria-pressed",String(!dark));show(index,false);};
  $("svg").onclick=()=>download(file+"-"+pages[index].id+".svg",svg,"image/svg+xml");
  $("print").onclick=()=>printSet([pages[index]]);
  $("print-all").onclick=()=>printSet(pages);
  async function printSet(set){
    const print=$("print"),all=$("print-all");
    print.disabled=all.disabled=true;
    const book=document.createElement("div");book.id="fac-book";
    const css=document.createElement("style");
    css.textContent="@page{size:841mm 594mm;margin:0}";
    const cleanup=()=>{
      book.remove();css.remove();delete document.body.dataset.plot;
      window.removeEventListener("afterprint",cleanup);
      print.disabled=all.disabled=false;
    };
    try{
      $("error").hidden=true;
      for(const page of set){
        if(!proof.isConnected||!dialog.open){cleanup();return;}
        host.set("scale-note","Preparing "+page.id+"…");
        await new Promise(requestAnimationFrame);
        book.append(drawing(page.svg(false)));
      }
      if(!proof.isConnected||!dialog.open){cleanup();return;}
      document.body.append(book);
      document.head.append(css);
      document.body.dataset.plot="";
      await document.fonts.ready;
      window.addEventListener("afterprint",cleanup,{once:true});
      window.print();
    }catch(e){cleanup();host.fail(e.message);}
    finally{
      if(proof.isConnected)host.set("scale-note","Print at 100% on A1 with no margins or headers. Verify the scale bar. Printing uses paper colours.");
    }
  }
  show(index);
}
