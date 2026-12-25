import {clamp} from "../web_strata_studio/geometry.js";
import {at,pen,ice,warm,white,grid} from "./marks.js";

export function tickAt(canvas,event,count){
  const box=canvas.getBoundingClientRect();
  return Math.round(clamp((event.clientX-box.left-9)/(box.width-18))*(count-1));
}

export function rail(canvas,s,w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,devicePixelRatio)){
  const {data,a,b}=s,{frames}=data,k=at(s);
  const values=frames.map(f=>data.track?data.track(f,s):f.z[k]);
  let low=Infinity,high=-Infinity;
  for(const v of values)if(Number.isFinite(v)){low=Math.min(low,v);high=Math.max(high,v);}
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const c=canvas.getContext("2d");c.scale(ratio,ratio);
  const {line,text,box,ring}=pen(c);
  const span=(w-18)/(frames.length-1),x=i=>9+span*i;
  const base=h-24,level=z=>base-6-(z-low)/Math.max(.001,high-low)*(h-44);
  box(x(a),6,x(b)-x(a),base-6,"#20293358");
  line(x(0),base,x(frames.length-1),base,grid);
  line(x(a),base,x(b),base,"#899aaa");
  let next=-5;
  for(const [i,v] of values.entries()){
    const px=x(i),ink=i===b?warm:i===a?ice:i>a&&i<b?"#9dadbd":"#526270";
    const label=data.tick?.(frames[i],i)??frames[i].date.slice(0,4);
    const prev=i?(data.tick?.(frames[i-1],i-1)??frames[i-1].date.slice(0,4)):null;
    const half=label.length*3+1;
    const centre=clamp(px,half,w-half);
    if(prev!==label&&centre>=next&&w>=half*2){
      text(label,centre,h-4,9.5,i===b?warm:"#9cabb8","center");
      next=centre+Math.max(39,label.length*7);
    }
    if(Number.isFinite(v)){
      const y=level(v);
      if(i&&Number.isFinite(values[i-1]))line(x(i-1),level(values[i-1]),px,y,"#8396a8",1);
      line(px,y,px,base,ink+"45");
      box(px-1.5,y-1.5,3,3,ink);
      if(s.classification&&frames[i].codes[k]===11)box(px-3,base-3,6,2,white);
    }else line(px,base-6,px,base,grid);
    line(px,base,px,base+5,ink);
  }
  for(const [i,color] of [[a,ice],[b,warm]]){
    const px=x(i),v=values[i];
    line(px,4,px,base+7,color,1.3);
    box(px-3,base-2,6,6,color);
    if(Number.isFinite(v))ring(px,level(v),4,color);
  }
  canvas.setAttribute("aria-valuemin",a+2);canvas.setAttribute("aria-valuemax",frames.length);
  canvas.setAttribute("aria-valuenow",b+1);canvas.setAttribute("aria-valuetext",frames[b].date);
}
