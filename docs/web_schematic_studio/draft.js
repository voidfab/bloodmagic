import {clamp, rect} from "./camera.js";
import {fade} from "./inks.js";

export const mono = n => `${n}px "JetBrains Mono",monospace`;
export const title = n => `600 ${n}px "IBM Plex Sans Condensed",sans-serif`;
export const pad = (n,digits = 2) => String(n).padStart(digits,"0");
export const count = n => n.toLocaleString("en-US");
export const measure = (n, unit) => {
  const v = Math.abs(n);
  const digits = v < .01 && v > 0 ? n.toPrecision(3) : v >= 10000 ? n.toExponential(2) : n.toFixed(v < 10 ? 3 : v < 100 ? 2 : 1);
  return digits+" "+unit;
};

export function pen(g, palette) {
  const {paper, pen: ink, hot} = palette;
  function line(x,y,u,v,color = ink, width = 1) {
    g.beginPath();
    g.moveTo(x,y); g.lineTo(u,v);
    g.lineWidth = width; g.strokeStyle = color; g.stroke();
  }
  function label(s,x,y,color = ink,font = mono(11),align = "left",max = 1e5) {
    g.fillStyle = color;
    g.font = font; g.textAlign = align; g.textBaseline = "middle";
    g.fillText(s,x,y,max);
  }
  function fill(x,y,w,h,color) {
    g.fillStyle = color; g.fillRect(x,y,w,h);
  }
  function box(x,y,w,h,color,width = 1) {
    g.lineWidth = width; g.strokeStyle = color; g.strokeRect(x,y,w,h);
  }
  function circle(x,y,r,color,fill = true,width = 1) {
    g.beginPath(); g.arc(x,y,r,0,Math.PI*2);
    if (fill) { g.fillStyle = color; g.fill(); }
    else { g.lineWidth = width; g.strokeStyle = color; g.stroke(); }
  }
  function cross(x,y,size,color,width = 1) {
    line(x-size,y,x+size,y,color,width);
    line(x,y-size,x,y+size,color,width);
  }
  function ground(r, step = 28) {
    const {x,y,w,h} = r;
    fill(x,y,w,h,paper);
    const cx = x+w/2, cy = y+h/2;
    for (let k = 0; k < 2; k++) {
      const spacing = k ? step : step*4;
      g.beginPath();
      for (let i = -Math.floor(w/(2*spacing)); i <= w/(2*spacing); i++) {
        if (k && i%4 === 0) continue;
        g.moveTo(cx+spacing*i,y); g.lineTo(cx+spacing*i,y+h);
      }
      for (let i = -Math.floor(h/(2*spacing)); i <= h/(2*spacing); i++) {
        if (k && i%4 === 0) continue;
        g.moveTo(x,cy+spacing*i); g.lineTo(x+w,cy+spacing*i);
      }
      g.lineWidth = 1; g.strokeStyle = fade(ink,k ? .033 : .075); g.stroke();
    }
  }
  function register(r, compact = false) {
    const {x,y,w,h} = r;
    const rule = fade(ink,.32);
    box(x,y,w,h,rule);
    for (const X of [x,x+w]) for (const Y of [y,y+h]) cross(X,Y,compact?4:7,fade(ink,.83));
    for (let j = 0; j < 2; ++j) {
      const k = j === 0 ? 1 : -1;
      const y0 = j === 0 ? y : y+h;
      const x0 = j === 0 ? x : x+w;
      for (let i = 1; i < w/15-1; ++i) line(x+15*i,y0,x+15*i,y0+k*(i%5?2:5),rule);
      for (let i = 1; i < h/15-1; ++i) line(x0,y+15*i,x0+k*(i%5?2:5),y+15*i,rule);
    }
  }
  return {g,paper,ink,hot,line,fill,box,circle,cross,label,ground,register};
}

export function rule(t, x, y, scale, unit, available) {
  const natural = available/scale;
  const step = 10**Math.floor(Math.log10(natural));
  const length = (natural >= 5*step ? 5 : natural >= 2*step ? 2 : 1)*step;
  const width = length*scale;
  t.line(x,y,x+width,y,t.ink);
  for (let i = 0; i <= 10; i++) {
    const left = x+width*i/10;
    t.line(left,y,left,y-(i%5 ? 4 : 8),t.ink);
  }
  t.label(String(+length.toPrecision(5))+" "+unit,x+width+10,y-3,t.ink,mono(10));
}

export function dimension(t, x, y, length, rise, caption, turn = false) {
  if (length < 12) return;
  t.g.save();
  t.g.translate(x,y);
  if (turn) t.g.rotate(-Math.PI/2);
  const color = fade(t.ink,.54);
  for (const [u,s] of [[0,1],[length,-1]]) {
    t.line(u,0,u,rise+4,color,.72);
    t.line(u,rise,u+4*s,rise-1.7,color,.85);
    t.line(u,rise,u+4*s,rise+1.7,color,.85);
  }
  t.line(0,rise,length,rise,color,.72);
  const textWidth = caption.length*5.75 + 9;
  if (length > textWidth+14) t.fill((length-textWidth)/2,rise-7,textWidth,14,t.paper);
  t.label(caption,length/2,rise+(length > textWidth+14 ? 0 : 9),fade(t.ink,.86),mono(9.5),"center");
  t.g.restore();
}

export function layout(width,height,solo = false) {
  const compact = width < 680 || height < 450;
  const margin = compact ? 9 : 18;
  const border = rect(margin, margin, width-2*margin, height-2*margin);
  const {x,y,w,h} = border;
  const horizontal = w/h > 1.18;
  const rail = solo || w < 310 || h < 370 ? 0 : horizontal
    ? clamp(Math.min(h*.485,w*.245),164,382)
    : clamp(Math.min(w*.325,h*.255),106,285);
  const main = rect(x,y,w-(horizontal?rail:0),h-(horizontal?0:rail));
  const views = [];
  if (rail) for (let i=0; i<3; ++i) {
    views.push(horizontal ? rect(x+w-rail,y+i*h/3,rail,h/3) : rect(x+i*w/3,y+h-rail,w/3,rail));
  }
  return {border,main,views,compact,horizontal};
}
