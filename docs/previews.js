import {firstUTC,stepMs,flow} from "./web_signals_studio/data/discharge.js";
import {section} from "./web_history_studio/data/section.js";

// The playground uses a small schematic. Storybook supplies Blackpine
// samples and an orthographic frame from the Blood module on demand.
let sketch;
function reliefSketch() {
  if (sketch) return sketch;
  const n = 81;
  const z = new Float32Array(n*n);
  for (let j=0; j<n; ++j) for (let i=0; i<n; ++i) {
    const u=i/(n-1), v=j/(n-1);
    const hill=(x,y,w)=>Math.exp(-((u-x)**2+(v-y)**2)*w);
    const crest=.2*hill(.23,.27,16)+.16*hill(.75,.55,24)+.1*hill(.25,.78,40);
    const bank=Math.min(1,Math.abs(u-.5-.09*Math.sin(v*7))*7);
    z[j*n+i]=bank*crest*(1+.1*Math.cos(36*u+4*Math.sin(10*v))+.035*Math.sin(69*v-104*u));
  }
  return sketch=z;
}

export function reliefDrawing(ctx, colors, camera, z, section) {
  const {bg, text, accent, muted} = colors;
  const n = Math.sqrt(z.length), d = n-1;
  const [rx, ry, , dx, dy, dz] = camera;
  const w = 334 / (Math.abs(rx)+Math.abs(ry));
  const h = 161 / (Math.abs(dx)+Math.abs(dy)-.25*dz);
  const step = d/40;
  function line(row, selected) {
    const y = row/d-.5;
    const left = 200+w*(ry*y-rx*.5), right = left+w*rx;
    const base = 87+h*(dy*y+dx*.5-.125*dz);
    ctx.beginPath();
    for (let i=0; i<n; i++) {
      ctx.lineTo(left+w*rx*i/d, base+h*(dx*(i/d-1)+dz*z[row*n+i]));
    }
    ctx.lineTo(right,base);
    ctx.lineTo(left,base-h*dx);
    ctx.closePath();
    ctx.fillStyle=bg;
    ctx.fill();
    ctx.strokeStyle=selected?accent:row%4?muted:text;
    ctx.globalAlpha=selected?1:.75;
    ctx.lineWidth=selected?1.8:.72;
    ctx.stroke();
    ctx.globalAlpha=1;
  }
  ctx.save();
  ctx.lineJoin="round";
  const cut = Math.round(section*d);
  for (let j=0; j<=40; j++) line(Math.round(step*j),false);
  line(cut,true);
  ctx.restore();
}

// The same 673 measured values as the discharge strip in Field Signals.
export function signalsDrawing(ctx,colors,index) {
  const {text,muted,border,accent}=colors, ice=colors.accent2||"#66bdf2";
  const x=i=>9+382*i/(flow.length-1), y=v=>146-.0054*v;
  const stamp=firstUTC+index*stepMs;
  const iso=new Date(stamp).toISOString(), value=flow[index].toLocaleString("en-US")+" ft³/s";
  const reading=iso.slice(8,10)+" DEC  /  "+iso.slice(11,16)+" UTC";
  function line(l,v,r,w,ink,weight=1) {
    ctx.strokeStyle=ink; ctx.lineWidth=weight;
    ctx.beginPath();ctx.moveTo(l,v);ctx.lineTo(r,w);ctx.stroke();
  }
  ctx.save();
  ctx.textAlign="left";ctx.textBaseline="alphabetic";ctx.font='10px "JetBrains Mono"';
  for (let d=0;d<8;d++) {
    const u=x(d*96);
    line(u,27,u,149,border);
    ctx.fillStyle=muted;ctx.fillText(String(d+3).padStart(2,"0"),u-6,166);
    for (let i=0;d<7 && i<96;i+=4) line(x(d*96+i),146,x(d*96+i),i%24?148:151,muted,.65);
  }
  for(let h=0;h<=20000;h+=5000)line(x(0),y(h),x(flow.length-1),y(h),border,.8);
  ctx.beginPath();
  flow.forEach((v,i)=>i ? ctx.lineTo(x(i),y(v)) : ctx.moveTo(x(i),y(v)));
  ctx.strokeStyle=ice;ctx.lineWidth=1.7;ctx.stroke();
  ctx.lineTo(x(flow.length-1),146);ctx.lineTo(x(0),146);ctx.closePath();
  ctx.fillStyle=ice;ctx.globalAlpha=.15;ctx.fill();ctx.globalAlpha=1;
  const u=x(index), v=y(flow[index]);
  line(u,26,u,152,accent,1.3);
  ctx.fillStyle=accent;ctx.fillRect(u-4,v-4,8,8);ctx.fillText(reading,9,17);
  ctx.fillStyle=text;ctx.fillRect(u-2,v-2,4,4);
  ctx.font='600 19px "IBM Plex Sans Condensed"';ctx.textAlign="right";ctx.fillText(value,391,18);
  ctx.restore();
  return {reading,value,stamp};
}

// A measured cross-section from USGS OFR 2008-1169. Leave gaps in each
// line where a flight did not cover this part of the dome.
export function historyDrawing(ctx, colors, a, b, probe) {
  const {text, muted, border, accent} = colors;
  const ice = colors.accent2 || "#66bdf2";
  const x = i => 8 + 4*i, y = z => 143 - .39*(z-2080);
  function line(l, v, r, w, ink, width=1) {
    ctx.strokeStyle=ink; ctx.lineWidth=width;
    ctx.beginPath(); ctx.moveTo(l,v); ctx.lineTo(r,w); ctx.stroke();
  }
  function label(str, u, v, ink, align="left", big=false) {
    ctx.textAlign=align;
    ctx.font=big?'600 19px "IBM Plex Sans Condensed"':'10px "JetBrains Mono"';
    ctx.fillStyle=ink; ctx.fillText(str,u,v);
  }
  ctx.save();
  ctx.textBaseline="alphabetic";
  for (let i=0;i<=96;i+=8) line(x(i),31,x(i),145,border,.7);
  for (let h=2100;h<=2350;h+=50) line(x(0),y(h),x(96),y(h),border,.7);
  const first=section[a], last=section[b];
  ctx.globalAlpha=.24;
  for (let i=0;i<=96;i++) {
    const s=first.z[i], t=last.z[i];
    if (s!=null && t!=null) line(x(i),y(s),x(i),y(t),s>t?ice:accent,2.4);
  }
  for (let j=a;j<=b;j++) {
    ctx.strokeStyle=j===a?ice:j===b?accent:muted;
    ctx.globalAlpha=j===a||j===b?1:.31;
    ctx.lineWidth=j===a||j===b?1.65:.7;
    let gap=true;
    ctx.beginPath();
    section[j].z.forEach((h,i)=>{
      if (h==null) { gap=true; return; }
      if (gap) ctx.moveTo(x(i),y(h)); else ctx.lineTo(x(i),y(h));
      gap=false;
    });
    ctx.stroke();
  }
  const u=x(probe);
  line(u,28,u,148,text);
  for (const frame of [first,last]) {
    const h=frame.z[probe];
    if (h!=null) {
      ctx.fillStyle=text;
      ctx.fillRect(u-2.5,y(h)-2.5,5,5);
    }
  }
  const d=first.z[probe]==null||last.z[probe]==null?null:last.z[probe]-first.z[probe];
  const value=d==null?"NO PAIR":(d>0?"+":"")+d.toFixed(1)+" m";
  label("A  "+first.date,8,19,ice);
  label("B  "+last.date,117,19,accent);
  label(value,392,20,text,"right",true);
  line(8,150,392,150,muted);
  for (let i=0;i<=96;i+=2) line(x(i),150,x(i),i%8?152:155,muted);
  label("W   /   0 m",8,169,muted);
  label("USGS   2008–1169",200,169,muted,"center");
  label("960 m   /   E",392,169,muted,"right");
  ctx.restore();
  return value;
}

// Lightweight gallery diagrams. These use the active playground theme.
// Real modules are loaded on demand in each card's iframe.
// Cache a single real dial face and the envelope of a four-second voice.
// The gallery only requests the control module when this card is visible.
let lightPreview;
function instrumentThumbnail(ready) {
  if (lightPreview) return lightPreview;
  const preview = lightPreview = {};
  import("./components/light/controls.js").then(async m => {
    const controls = await m.loadControls();
    const surface = document.createElement("canvas");
    surface.width = surface.height = 384;
    const g = surface.getContext("2d");
    const scale = {min:-36,max:6,step:.1,value:-6};
    m.drawDial(g,384,384,2,{
      cursor:controls.adjust(scale,4,-6),
      origin:controls.adjust(scale,4,0)
    });
    preview.face = surface;
    preview.envelope = controls.envelope(controls.strike(1.8,2,0),192);
    ready?.();
  }).catch(() => { /* Vector ticks and scale stay visible offline. */ });
  return preview;
}

export function drawDiagram(ctx, id, width, height, c, t, modules = "", ready) {
  const {bg, surface, text, muted, border, accent, accent2} = c;
  const dark = StudioUI.rgb(bg)[0] < .5;
  const ok = dark ? StudioUI.palette.ok : "#206647";
  const fault = dark ? StudioUI.palette.fault : "#a33431";
  const colors = [accent2, ok, text, fault, accent];
  const TAU = Math.PI * 2;
  const scale = Math.min((width - 16) / 400, (height - 92) / 174);
  ctx.save();
  ctx.translate((width - scale*400) / 2, (height - scale*174) / 2 - 8);
  ctx.scale(scale, scale);
  function path(points, ink, weight = 1) {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  function panel(x, y, w, h, fill = surface, edge = border) {
    ctx.beginPath();
    StudioUI.panelPath(ctx, x, y, w, h, 6);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  function rect(x, y, w, h, ink) {
    ctx.fillStyle = ink;
    ctx.fillRect(x, y, w, h);
  }
  function label(str, x, y, ink = text, size = 11) {
    ctx.font = size > 11 ? '600 ' + size + 'px "IBM Plex Sans Condensed"' : size + 'px "JetBrains Mono"';
    ctx.fillStyle = ink;
    ctx.textBaseline = "middle";
    ctx.fillText(str, x, y);
  }
  function grid() {
    for (let x = 0; x <= 400; x += 40) rect(x, 7, 1, 160, border+"88");
    for (let y = 7; y <= 167; y += 40) rect(0, y, 400, 1, border+"88");
  }
  function patch(x,y,ex,ey,ink) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    const mid = (x+ex)/2;
    ctx.bezierCurveTo(mid,y,mid,ey,ex,ey);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (const [px,py] of [[x,y],[ex,ey]]) {
      ctx.beginPath();
      ctx.arc(px,py,2.5,0,TAU);
      ctx.fillStyle = ink;
      ctx.fill();
    }
  }
  function node(x,y,title,ink,phase) {
    panel(x, y, 102, 57);
    rect(x, y+21, 102, 1, border);
    label(title, x+8, y+11, text, 12);
    rect(x+91, y+9, 4, 4, ink);
    for (let i=0; i<2; i++) {
      const power = .52 + .34*Math.sin(1.65*t+phase+i);
      rect(x+9, y+35+i*8, 84, 3, border);
      rect(x+9, y+35+i*8, 84*power, 3, i ? muted : ink);
    }
  }
  function graph() {
    grid();
    node(4, 58, "AUDIO INPUT", ok, 0);
    node(149, 6, "FFT ANALYZER", accent2, .7);
    node(149, 110, "CURL FIELD", fault, 1.3);
    node(294, 58, "OUTPUT", accent, 1.9);
    for (const y of [44, 145]) {
      patch(106, y===44 ? 86 : 98, 149, y, y===44 ? ok : fault);
      patch(251, y, 294, y===44 ? 86 : 98, y===44 ? accent2 : text);
    }
  }
  function trace(x,y,w,h,color,phase) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i=0; i<=96; i++) {
      const u = i/96, a = phase + u*12 + t*1.8;
      ctx.lineTo(x+w*u,y+h*(.47+.22*Math.sin(a)+.16*Math.sin(2.4*a)*Math.cos(3*u)));
    }
    ctx.stroke();
  }
  function contour(color, flow) {
    for (let row = 0; row < 26; row++) {
      ctx.beginPath();
      for (let j=0; j<=84; j++) {
        const a = TAU*j/84, u = row/26;
        const radius = (7+62*u) * (1+.1*Math.cos(6*a+u*6) + .16*Math.sin(3*a+t*.34) + .05*Math.sin(9*a));
        const dx = flow ? 70*Math.sin(t*.55+u*4) : 48*u;
        ctx.lineTo(181+dx+Math.sin(a)*radius*1.80, 86+Math.cos(a)*radius);
      }
      ctx.closePath();
      ctx.lineWidth = row%6 === 0 ? 1.4 : .8;
      ctx.strokeStyle = row%6 === 0 ? color : muted+"a0";
      ctx.stroke();
    }
  }
  function pane(x,y,w,h,caption) {
    panel(x,y,w,h);
    label(caption, x+12,y+15,text,13);
    rect(x,y+28,w,1,border);
  }
  function list(x,y,w,items) {
    items.forEach((line,i) => {
      const yy = y+i*22;
      rect(x+3, yy-2, 4,4,colors[i%5]);
      label(line, x+18, yy);
      rect(x, yy+11, w, 1, border);
    });
  }
  if (id === "nodegraph_studio") {
    graph();
  } else if (id === "optics_glass" || id === "signature_showcase") {
    grid();
    const x = 150+48*Math.sin(t*.7);
    const glass = ctx.createLinearGradient(x-10,15,x+122,160);
    glass.addColorStop(0, muted+"33");
    glass.addColorStop(.13, text+"70");
    glass.addColorStop(.32, accent2+"25");
    glass.addColorStop(.78, muted+"1a");
    glass.addColorStop(1, text+"56");
    panel(x, 18, 112, 138, glass, muted);
    const y = 88+22*Math.cos(t*.74);
    path([[4,y],[x,y]],text,1.6);
    for (const [i,color] of [fault,ok,accent2].entries()) {
      path([[x,y],[x+112,85+(i-1)*10],[392,85+(i-1)*54]], color, 1.5);
    }
    if (id === "signature_showcase") {
      node(5,6,"PRISM",accent2,1);
      node(293,109,"VIEWPORT",accent,2);
    }
  } else if (id === "timeline_studio") {
    grid();
    ["IOR","ANGLE","RAMP"].forEach((str,i) => {
      label(str, 8, 38+i*48, muted);
      trace(76, 11+i*48, 318, 50, colors[i], i);
    });
    const cursor = 76+(t*36+85)%318;
    rect(cursor, 8, 1.5, 158, accent);
    rect(cursor-3, 7, 7, 5, accent);
  } else if (id === "dock_studio") {
    pane(4, 8, 110, 158, "BROWSER");
    list(12, 56, 94, ["Assembly", "  Rotor", "  Axle", "  Drum"]);
    pane(122, 8, 274, 158, "VIEWPORT");
    const lens = .50 + .15*Math.cos(t*.6);
    ctx.translate(260,102);
    ctx.rotate(-.29);
    for (let j=0; j<=23; j++) {
      ctx.beginPath();
      ctx.ellipse(j*3-35, 0, 50*lens, 50, 0, 0, TAU);
      ctx.strokeStyle = j===23 ? accent : muted+"9a";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(34, 0, 22*lens, 22, 0, 0, TAU);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.stroke();
  } else if (id === "overlay_studio") {
    pane(12,10,226,153,"WORKSPACE");
    list(22,57,192,["Cut", "Copy", "Paste", "Export       ›"]);
    const y = 31 + 5*Math.sin(t);
    pane(186,y,180,115,"EXPORT");
    rect(187,y+39,178,22,border);
    rect(187,y+39,3,22,accent);
    label("Selection",200,y+49);
    label("Current frame",200,y+73,muted);
    label("All frames",200,y+97,muted);
  } else if (id === "form_studio") {
    pane(18,10,364,154,"SURFACE FINISH");
    const ramp = ctx.createLinearGradient(28,43,148,150);
    ramp.addColorStop(0,text);
    ramp.addColorStop(.46,accent);
    ramp.addColorStop(1,bg);
    panel(30,46,121,104,ramp);
    for (let i=0; i<3; i++) {
      const x = 174, y = 58+34*i;
      const v = .53+.27*Math.sin(t*.8+i*2);
      label(["Lightness","Chroma","Hue"][i],x,y,muted);
      rect(x+72,y-1,117,3,border);
      rect(x+72,y-1,117*v,3,text);
      rect(x+70+117*v,y-6,4,13,text);
    }
  } else if (id === "devtools_studio") {
    pane(4,9,220,156,"BOX MODEL");
    for (let i=0; i<3; i++) {
      panel(18+i*20,49+i*12,192-i*40,102-i*24,colors[i]+"14",colors[i]);
    }
    label("128 × 56",83,100);
    pane(236,9,160,156,"AUDIT");
    list(246,61,140,["FOCUS ORDER","CONTRAST","LABELS","HIT AREA"]);
  } else if (id === "effects_studio" || id === "agent_driver") {
    const driver = id === "agent_driver";
    pane(18,10,364,154, driver ? "DRIVER  /  EVENT LOG" : "SERVICES  /  EFFECT HANDLERS");
    list(32,60,336,driver
      ? ["@e1   window   Studio", "@e2   slider   Gain", "@e3   button   Apply", "      action   click @e3"]
      : ["provide   ThemeService", "require   Theme", "ensure    Layout", "verify    Frame"]);
    rect(330, 55+22*Math.floor((t*1.5)%4), 30, 5, accent);
  } else if (id === "canvas_pro" || id === "prism_canvas") {
    grid();
    const prism = id === "prism_canvas";
    if (prism) {
      pane(6, 8, 116, 157, "LAYERS");
      list(16,58,92,["Scene","Transform","Box","Light"]);
    }
    for (let i=0; i<7; i++) {
      const x = (prism ? 142 : 10) + i*(prism ? 31 : 50);
      const y = 64+43*Math.sin(i*2.3+t*.4);
      panel(x,y,58,45,colors[i%5]+"28",colors[i%5]);
      if (i===3) for (const a of [0,58]) for (const b of [0,45]) rect(x+a-3,y+b-3,6,6,text);
    }
  } else if (id === "markdown_studio") {
    pane(24,7,352,160,"MARKDOWN  /  STREAM");
    label("BLOODMAGIC",42,59,text,22);
    for (let i=0;i<3;i++) rect(42,83+11*i,[252,306,186][i],3,muted);
    rect(42,121,316,32,bg);
    label("let graph = Graph.new()",54,137,accent2);
    rect(220,131,2,12,accent);
  } else if (id === "tree_studio") {
    pane(24,7,352,160,"OUTLINER");
    ["Scene", "Lighting", "Key light","Fill light","Camera"].forEach((str,i)=>{
      const x = [42,64,86,86,64][i], y = 54+i*22;
      if (i===2) rect(25,y-10,350,20,border);
      if (i>0) path([[x-16,y-22],[x-16,y],[x-3,y]],muted);
      rect(x,y-3,6,6,i===2 ? accent : accent2);
      label(str,x+14,y);
    });
  } else if (id === "toast_studio") {
    [0,1,2].forEach(i=>{
      const dy = 9 + i*54;
      panel(41,dy,318,45);
      rect(41,dy,3,45,colors[i+1]);
      label(["Snapshot saved","Exporting","Task interrupted"][i],56,dy+21);
      rect(56,dy+38,270*(1-(.12*t+.19*i)%1),2,colors[i+1]);
    });
  } else if (id === "collab_studio") {
    for (const i of [0,1]) {
      const x = 4+224*i;
      pane(x,10,168,154,i ? "PEER  B" : "PEER  A");
      rect(x+21,62,73,47,ok+"35");
      rect(x+64+20*Math.sin(t-.2*i),82,69,58,accent+"88");
    }
    patch(172,87,228,87,accent2);
    rect(173+(t*20)%50,84,6,6,text);
  } else if (id === "magic_page" || id === "synth_rig") {
    pane(5,7,390,160,id === "magic_page" ? "SYSTEM PULSE" : "OSCILLATOR  /  FFT");
    trace(16,50,216,98,accent2,0);
    for (let i=0; i<20; i++) {
      const h = (1+Math.sin(i*.8+t*2))*(45-i*1.9)+6;
      rect(252+6.5*i,146-h,4,h, i===3 ? accent : muted);
    }
  } else if (id === "map_studio" || id === "fluid_sdf") {
    grid();
    contour(id === "map_studio" ? ok : accent2, id === "fluid_sdf");
  } else if (id === "signals_studio") {
    signalsDrawing(ctx,c,Math.round(316+146*Math.sin(.47*t)));
  } else if (id === "history_studio") {
    historyDrawing(ctx,c,0,section.length-1,Math.round(43+29*Math.sin(.46*t)));
  } else if (id === "umbra_studio") {
    const sample = instrumentThumbnail(ready);
    ctx.save();
    ctx.translate(94,87);
    if (sample.face && dark) {
      ctx.globalCompositeOperation = "screen";
      ctx.drawImage(sample.face,-91,-91,182,182);
    } else {
      for (let i=0; i<=80; ++i) {
        const angle = Math.PI*(i/80*1.5-1.25);
        const point = r => [r*Math.cos(angle),r*Math.sin(angle)];
        path([point(76),point(i%10?81:88)], i>56 && i<70?accent:muted,1);
      }
      const a=Math.PI*(1.5*30/42-1.25);
      path([[63*Math.cos(a),63*Math.sin(a)],[91*Math.cos(a),91*Math.sin(a)]],accent,3);
    }
    ctx.textAlign="center";
    label("−6.0",0,-5,text,24);
    label("dB",0,15,muted,10);
    ctx.restore();
    label("OUTPUT GAIN",206,28,text,13);
    label("48 kHz    /    STEREO",206,49,muted,10);
    for (let k=0;k<5;k++) rect(206+47*k,67,1,63,border);
    rect(206,98,189,1,border);
    const progress=(t%4)/4, trace=sample.envelope;
    if (trace) for (let k=0;k<192;k++) {
      const i=k*2, top=98-177*trace[i+1];
      rect(206+188*k/192,top,1,Math.max(1,98-top-177*trace[i]),k/192<progress?accent:muted);
    }
    rect(206+188*progress,67,1.2,63,accent);
    label("0:00",206,148,muted,10);
    label("0:04",367,148,muted,10);
  } else if (id === "schematic_studio") {
    grid();
    const aperture = 22 + 15*Math.sin(t*.84);
    const swing = Math.asin(aperture/64);
    function ring(r, ink, weight = .9, x = 0, y = 0) {
      ctx.beginPath(); ctx.arc(x,y,r,0,TAU);
      ctx.strokeStyle = ink; ctx.lineWidth = weight; ctx.stroke();
    }
    ctx.save();
    ctx.translate(121,87);
    for (let i=0; i<120; i++) {
      const r = i%10 ? 79 : 75;
      rect(-.4,r,.8,82-r,i%10 ? muted : text);
      ctx.rotate(TAU/120);
    }
    for (const r of [52,55,65,66,72,73]) ring(r,text,r===72?1.7:.7);
    for (let i=0; i<12; i++) {
      ring(3.6,muted,1,61);
      ring(1.7,text,.8,61);
      ctx.rotate(TAU/12);
    }
    // Each edge is tangent to the aperture and passes through a pin.
    ctx.save();
    ctx.beginPath(); ctx.arc(0,0,51,0,TAU); ctx.clip();
    ctx.rotate(-swing);
    const r = aperture*.77, a = r*Math.tan(Math.PI/12);
    for (let i=0; i<12; i++) {
      ctx.beginPath(); ctx.moveTo(-a,r); ctx.lineTo(54,r);
      ctx.lineTo(54*Math.cos(TAU/12)-r*.5,27+r*Math.cos(TAU/12));
      ctx.closePath();
      ctx.fillStyle = accent+"15"; ctx.fill();
      path([[-a,r],[54,r]],accent,1.25);
      ctx.rotate(TAU/12);
    }
    ctx.restore();
    for (const r of [5,8,14]) ring(r,text,.85,83,0);
    for (let i=0; i<18; i++) {
      const a = i*TAU/18;
      path([[83+14*Math.cos(a),14*Math.sin(a)],[83+16*Math.cos(a),16*Math.sin(a)]],muted,2.4);
    }
    ctx.restore();
    path([[13,87],[65,87]],muted,.7);
    path([[121,60],[121,114]],text+"75",.7);
    path([[145,55],[208,15],[243,15]],accent,.9);
    rect(143,53,4,4,accent);
    label("03   /   IRIS",254,15,accent,10);
    label("Ø "+aperture.toFixed(1)+" mm",253,37,text,19);
    for (let i=0; i<4; ++i) {
      const x = 244+i*39;
      const d = [13,9,6,12][i];
      for (const a of [0,4,28,32,64,68]) rect(x,65+a,d,1,muted);
      for (const a of [0,d*.36,d]) rect(x+a,65,1,69,i===2 ? accent : text);
      if (i!==3) path([[x+d+4,99],[x+33,99]],muted,.7);
    }
    path([[244,141],[244,149],[373,149],[373,141]],muted,.9);
    label("SECTION  A–A",271,162,muted,10);
  } else if (id === "strata_studio") {
    const yaw = -.57+.15*Math.sin(.42*t);
    const a = Math.cos(yaw), b = Math.sin(yaw);
    reliefDrawing(ctx, c, [a,-b,0,b*.41,a*.41,-.912], reliefSketch(), .49+.31*Math.sin(.65*t));
  } else if (id === "blueprint_studio") {
    grid();
    // Cascade 17 ground plan and orbit. Keep card previews independent of the model bundle.
    const outline=[[0,0],[18,0],[18,4],[42,4],[42,0],[60,0],[60,32],[48,32],
      [48,24],[42,24],[42,28],[18,28],[18,32],[0,32],[0,0]];
    const plan=([x,y])=>[12+2.56*x,125-2.56*y];
    const trace=(pts,ink=muted,weight=1)=>path(pts.map(plan),ink,weight);
    for(let x=0;x<=60;x+=6) trace([[x,-4],[x,36]],muted+"60");
    for(let y=0;y<=32;y+=8) trace([[-3,y],[63,y]],muted+"60");
    for(const x of [18,42]) trace([[x,4],[x,28]],text);
    for(const y of [8,16,24]){
      trace([[0,y],[18,y]]);
      trace([[42,y],[60,y]]);
    }
    trace([[6,0],[6,16],[12,16],[12,32]]);
    trace([[48,24],[48,8],[54,8],[54,0]]);
    for(const x of [23,30,37])for(const y of [13,21.5]){
      ctx.beginPath();ctx.arc(...plan([x,y]),4.75,0,TAU);
      ctx.strokeStyle=accent;ctx.lineWidth=1.4;ctx.stroke();
    }
    trace(outline,accent2,1.6);
    trace([[27,4],[27,-4],[33,-4],[33,4]],accent);
    for(const [x,y] of [[9,0],[18,28],[42,4],[48,24],[60,32]]){
      const [u,v]=plan([x,y]);rect(u-2,v-2,4,4,text);
    }
    label("A-101",12,25,text,11);
    label("02  /  06",112,25,muted,10);
    const angle=.53+.16*Math.sin(t*.56),a=Math.cos(angle),b=Math.sin(angle);
    const xyz=([x,y,z])=>[289+2.99*((x-30)*a+(y-16)*b),111+1.41*((x-30)*b-(y-16)*a)-2.79*z];
    const edge=(pts,ink=muted,w=1)=>path(pts.map(xyz),ink,w);
    const deck=(pts,z,ink)=>edge(pts.map(([x,y])=>[x,y,z]),ink,1.25);
    const wing=(x,y,l,d,h)=>{
      const rim=[[x,y],[x+l,y],[x+l,y+d],[x,y+d],[x,y]];
      for(const z of [5.4,10.2,15,19.6])if(z<=h)deck(rim,z,z===h?text:accent2+"bc");
      for(let u=x;u<=x+l;u+=6)for(const v of [y,y+d]) edge([[u,v,0],[u,v,h]],accent2);
      for(let v=y+8;v<y+d;v+=8)edge([[x+l,v,0],[x+l,v,h]],accent2);
    };
    for(const z of [-3.6,5.4,10.2])deck(outline,z,z<0?muted:accent2+"ac");
    wing(48,24,12,8,19.6);
    edge([[51,28,19.6],[52,28,30.6],[53,28,19.6]],text);
    for(const z of [24,27])edge([[50,28,z],[54,28,z]],accent);
    wing(0,0,18,32,15);
    for(let y=4;y<22;y+=5)edge([[2,y,15],[2,y+3,16],[16,y+3,16],[16,y,15]],accent2);
    for(let y=4;y<28;y+=8){
      for(let x=18;x<=42;x+=6)edge([[x,y,10.2],[x,y+8,13.42],[x,y+8,10.2]],accent2);
      edge([[18,y+8,13.42],[42,y+8,13.42]],text,1.3);
    }
    wing(42,0,18,24,10.2);
    edge([[27,4,0],[27,4,4],[33,4,4],[33,4,0]],accent,1.4);
    deck(outline,0,accent);
  } else if (id === "cinema_studio") {
    grid();
    panel(82,15,236,144,surface,muted);
    for (let j=0; j<16; j++) {
      ctx.beginPath();
      ctx.ellipse(200,87,74,28,.5*Math.sin(t)+j*.10,0,TAU);
      ctx.strokeStyle = j===6 ? accent : accent2+"92";
      ctx.stroke();
    }
    rect(82,147,236*((t*.13)%1),2,accent);
  } else if (id === "xpbd_motion") {
    grid();
    // A pinned cloth strip with the free edge moving in the wind.
    function point(i, j) {
      const s = i/20, u = j/9, free = Math.sin(Math.PI*s);
      return [49+302*s+u*8*Math.sin(s*8+t), 15+u*107+free*(28+u*14*Math.cos(s*8-t*1.6))];
    }
    for (let j=0; j<=9; j++) {
      path(Array.from({length:21}, (_,i) => point(i,j)), j===9 ? accent : accent2+"a0");
    }
    for (let i=0; i<=20; i++) {
      path(Array.from({length:10}, (_,j) => point(i,j)), muted+"94");
    }
    for (const x of [49,351]) rect(x-3,12,6,6,text);
  } else if (id === "avatar_voxel") {
    grid();
    const cube = (x,y,ink) => {
      const top = [[x-14,y],[x,y-7],[x+14,y],[x,y+7]];
      for (const [face,color] of [[top,ink],[[top[0],top[3],[x,y+22],[x-14,y+15]],muted],
          [[top[2],top[3],[x,y+22],[x+14,y+15]],border]]) {
        path([...face,face[0]],bg);
        ctx.fillStyle = color;
        ctx.fill();
      }
    };
    for (let i=0; i<7; i++) for (let j=0; j<7; j++) {
      const count = 1+Math.floor(3.1*Math.exp(-((i-2)**2+(j-2)**2)/5));
      for (let k=0; k<count; k++) cube(130+(i-j)*14,58+(i+j)*7-15*k,
        i===2 && j===2 ? accent : k ? text : accent2);
    }
    pane(262,28,126,119,"SHADER GRAPH");
    list(272,76,100,["SDF","ALBEDO","OCCLUSION"]);
  } else if (id === "ocean_vol" || id === "terrain_audio") {
    grid();
    const ocean = id === "ocean_vol";
    for (let j=0; j<21; j++) {
      const y = j/20;
      ctx.beginPath();
      for (let i=0; i<=100; i++) {
        const x = i/100;
        const wave = Math.sin(20*x+5*y-t*1.5)+.65*Math.cos(32*x-9*y-t);
        const ridge = Math.exp(-((x-.43-.13*y)**2)*23)*(44+8*Math.cos(11*x+3*y));
        ctx.lineTo(200+(x-.5)*(260+134*y), 73+y*74-(ocean ? 14*wave : ridge+6*wave));
      }
      ctx.strokeStyle = j===13 ? accent : j%4===0 ? accent2 : muted+"6b";
      ctx.lineWidth = j===13 ? 2 : 1;
      ctx.stroke();
    }
    if (!ocean) trace(248,8,124,42,ok,0);
  } else if (id === "csg_nav") {
    grid();
    for (const [x,y,w,h] of [[85,11,54,83],[201,76,53,89],[305,30,57,52]]) {
      panel(x,y,w,h,surface,muted);
      path([[x,y],[x+w,y+h]],border);
    }
    const route = [[16,45],[78,104],[148,104],[193,66],[263,66],[299,90],[383,137]];
    path(route,accent,2);
    for (const [x,y] of route) rect(x-2,y-2,4,4,text);
    const p = t%6, i = Math.floor(p), [x,y] = route[i], [a,b] = route[i+1];
    rect(x+(a-x)*(p-i)-3,y+(b-y)*(p-i)-3,6,6,ok);
  } else if (id === "atmos_cmd") {
    grid();
    for (let i=0; i<12; i++) {
      ctx.beginPath();
      ctx.arc(116,277,166+i*5.6,-2.16,-1.04);
      ctx.strokeStyle = i===0 ? text : accent2+"66";
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(90+32*Math.sin(.4*t),65,12,0,TAU);
    ctx.fillStyle = accent;
    ctx.fill();
    pane(212,16,176,142,"COMMAND PALETTE");
    const idx = Math.floor(t*.75)%4;
    rect(213,54+22*idx,174,21,border);
    list(224,65,146,["Sky exposure","Sun elevation","Decal atlas","Undo history"]);
  } else if (id === "cine_lod") {
    grid();
    const rail = u => [24+352*u,76-36*Math.sin(7*u-.6)];
    path(Array.from({length:97},(_,i) => rail(i/96)),accent2,1.6);
    for (let i=0; i<7; i++) {
      const [x,y] = rail(i/6);
      rect(x-2,y-2,4,4,text);
    }
    const [x,y] = rail(.5-.5*Math.cos(t*.7));
    panel(x-7,y-5,14,10,accent,accent);
    path([[x+7,y-4],[x+23,y-13],[x+23,y+13],[x+7,y+4]],accent,1.5);
    for (let i=0;i<3;i++) {
      rect(24+i*118,136,112,2,i===Math.min(2,Math.floor((x-24)/118)) ? accent : border);
      label("LOD 0"+i,24+i*118,153,muted);
    }
  } else if (id === "strand_hsm") {
    grid();
    const gust = 18*Math.sin(t*1.1);
    for (let i=0; i<18; i++) {
      const start = 44+i*7;
      ctx.beginPath();
      ctx.moveTo(start,20);
      ctx.bezierCurveTo(start-12,82,start+42+gust,64,start+32+gust+6*Math.cos(i*.48+t),146+8*Math.sin(i*.3+t));
      ctx.strokeStyle = i===9 ? accent : i%3===0 ? text : accent2+"99";
      ctx.lineWidth = i===9 ? 2 : 1;
      ctx.stroke();
      rect(start-1,18,3,3,muted);
    }
    pane(242,13,146,148,"STATE MACHINE");
    const steps = ["Rest","Drag","Release"];
    const active = Math.floor(t*.8)%steps.length;
    rect(267,59,1,76,muted);
    for (let i=0; i<steps.length; i++) {
      const y = 59+i*36;
      panel(262,y-5,11,11,i===active ? accent : bg,i===active ? accent : muted);
      label(steps[i],287,y,i===active ? text : muted,12);
    }
  } else if (id === "vfx_icons") {
    grid();
    for (let i=0; i<260; i++) {
      const life = (i*.013+t*.27)%1;
      const angle = life*4+i*2.399;
      rect(200+life*172*Math.cos(angle),86+life*78*Math.sin(angle),2,2,colors[i%5]);
    }
  } else if (id === "shadow_midi") {
    pane(10, 8, 380, 158, "MIDI SEQUENCER");
    const step = Math.floor(t * 4) % 16;
    const sequence = [3,1,2,4,2,1,0,2,5,4,1,0,3,4,2,4];
    label("16 STEPS", 313, 23, muted);
    for (let i=0; i<16; i++) {
      const x = 22 + i*22.4;
      if (i === step) rect(x-1, 42, 21, 115, accent+"35");
      for (let lane=0; lane<6; lane++) {
        const hit = sequence[i] === lane;
        rect(x, 46+lane*14, 19, 11, hit ? (step===i ? accent : text) : border+"8a");
      }
      const v = 5 + 16*Math.abs(Math.sin(i*.78+.52));
      rect(x, 154-v, 19, v, i===step ? accent : i%4 ? muted : accent2);
    }
  } else if (id === "probe_graph") {
    grid();
    const cx = 178 + Math.sin(.83*t)*62, cy = 82 + Math.cos(t)*42;
    for (let j=0; j<5; j++) for (let i=0; i<8; i++) {
      const x = 18+i*36, y = 19+j*34;
      const weight = Math.max(0, 1-Math.hypot(x-cx, y-cy)/154);
      if (i<7) path([[x,y],[x+36,y]],border);
      if (j<4) path([[x,y],[x,y+34]],border);
      ctx.beginPath();
      ctx.arc(x,y,2+8*weight,0,TAU);
      ctx.fillStyle = weight>.7 ? accent : weight>.3 ? text : muted;
      ctx.fill();
    }
    pane(294, 9, 98, 156, "SH / L2");
    for (let i=0; i<9; i++) {
      rect(306, 48+i*12, 73, 4, border);
      rect(306, 48+i*12, 36+30*Math.cos(t*.8+i*2.4), 4, i===0 ? accent : accent2);
    }
  } else if (id === "fluid_sheet") {
    panel(8, 8, 156, 156);
    for (let j=0; j<16; j++) for (let i=0; i<16; i++) {
      const y = j/16, x = i-7.5-2.1*Math.sin(5*y-t*1.4)*(1-y);
      const density = Math.exp(-x*x/(6+12*(1-y)))*(.56+.43*y);
      rect(15+i*9, 15+j*9, 8, 8, border+"66");
      ctx.globalAlpha = density;
      rect(15+i*9, 15+j*9, 8, 8, density>.79 ? text : accent);
      ctx.globalAlpha = 1;
    }
    pane(179, 8, 212, 156, "SHEET / FORMULAS");
    for (let row=0; row<4; row++) {
      const y = 44+row*29, a = 41+row*16+Math.round(4*Math.sin(t+row)), b = 24-row*3;
      for (const [col,v] of [a,b,a+b].entries()) {
        const x = 190+col*65;
        panel(x, y, 60, 24, bg, row===1 && col===2 ? accent : border);
        label(String(v), x+10, y+12, col===2 ? accent : text);
      }
    }
  } else if (id === "gpui_agent") {
    pane(6, 8, 173, 158, "INSPECTOR");
    const rows = [["Window",0],["Dock",1],["Canvas",2],["Panel",2],["Button",3]];
    for (const [i,[name,depth]] of rows.entries()) {
      const x = 20+15*depth, y = 53+24*i;
      if (i===2) rect(11,y-10,163,20,accent+"22");
      if (depth) path([[x-12,y-15],[x-12,y],[x-4,y]],muted);
      rect(x,y-3,7,7,i===2 ? accent : muted);
      label(name,x+15,y,i===2 ? accent : text);
    }
    pane(194, 8, 200, 158, "FRAME PROFILE");
    const flame = (x,y,w,ink) => rect(205+x, y, w-2, 12, ink);
    const span = 88+Math.sin(t)*12;
    flame(0,140,180,muted);
    flame(0,126,span,accent2);
    flame(span,126,180-span,ok);
    flame(0,112,32,muted);
    flame(32,112,span-32,accent);
    flame(span,112,35,ok);
    flame(span+35,112,145-span,muted);
    flame(32,98,span-48,accent);
    flame(32,84,span-58,accent);
    flame(span+35,98,28,accent2);
    label("CPU",205,58,muted);
    label("GPU",315,58,muted);
    rect(205,71,180,1,border);
  } else if (id === "sync_telemetry") {
    pane(6, 8, 194, 80, "WIRE RPC");
    const blocks = [[14,44,accent],[62,22,muted],[88,78,accent2],[170,22,ok]];
    for (const [x,w,ink] of blocks) rect(x, 42, w, 18, ink);
    rect(14, 68, 178, 8, bg);
    rect(14, 68, 70+45*Math.sin(t*.9), 8, ok);
    pane(6, 96, 194, 70, "CRDT 3-NODE");
    const pts = [[38,140],[102,126],[168,140]];
    path([pts[0],pts[1],pts[2],pts[0]], accent2);
    for (const [i,[x,y]] of pts.entries()) rect(x-7, y-7, 14, 14, i===2 ? accent : ok);
    pane(208, 8, 186, 158, "TSDB GORILLA");
    for (let k=0; k<4; k++) rect(216, 46+k*28, 170, 1, border);
    const trace = [];
    for (let i=0; i<34; i++) {
      const spike = (i===9 || i===24) ? -34 : 0;
      const y = 112 + 12*Math.sin(i*.45+t*1.1) + spike;
      trace.push([216+i*5, y]);
    }
    path(trace, accent, 1.5);
    rect(259, 64, 5, 5, text);
    rect(334, 64, 5, 5, text);
    rect(216, 146, 170, 6, border);
    rect(216, 146, 118, 6, ok);
  } else if (id === "data_query") {
    pane(6, 8, 192, 78, "BM25F HITS");
    const scores = [0.92, 0.74, 0.51];
    for (let i=0; i<3; i++) {
      const y = 40+i*14;
      rect(14, y, 174, 8, bg);
      rect(14, y, Math.round(174*scores[i]*(.9+.08*Math.sin(t+i))), 8, i===0 ? accent : (i===1 ? accent2 : ok));
    }
    pane(6, 94, 192, 72, "BTREE MVCC");
    rect(78, 116, 48, 12, surface, accent);
    path([[102,128],[46,144]], muted);
    path([[102,128],[102,144]], muted);
    path([[102,128],[158,144]], muted);
    for (const [x,ink] of [[24,accent2],[80,ok],[136,accent2]]) rect(x, 144, 44, 12, ink);
    pane(206, 8, 188, 158, "SQL / JSON");
    for (let r=0; r<4; r++) {
      const y = 42+r*22;
      panel(214, y, 82, 16, bg, r===0 ? accent : border);
      panel(302, y, 82, 16, bg, r===2 ? ok : border);
      label(r===0 ? "JOIN" : (r===1 ? "GROUP" : (r===2 ? "ORDER" : "LIMIT")), 224, y+8, r===0 ? accent : text, 9);
      label(r===0 ? "$.svc" : (r===1 ? "map()" : (r===2 ? "REDACT" : "DIFF")), 312, y+8, r===2 ? ok : text, 9);
    }
    rect(214, 138, 170, 14, bg, accent2);
    label("3-VAL NULL  ·  CRC32C", 224, 145, accent2, 9);
  } else if (id === "vault_cas") {
    pane(6, 8, 198, 158, "MERKLE PROOF");
    rect(82, 42, 46, 14, bg, ok);
    path([[105,56],[60,78]], accent, 1.8);
    path([[105,56],[150,78]], muted);
    rect(38, 78, 44, 14, bg, accent);
    rect(128, 78, 44, 14, bg, accent2);
    path([[60,92],[34,116]], muted);
    path([[60,92],[84,116]], accent, 1.8);
    path([[150,92],[128,116]], muted);
    path([[150,92],[174,116]], muted);
    for (const [x,ink] of [[18,muted],[68,accent],[112,ok],[158,accent]]) rect(x, 116, 32, 14, ink);
    label("0x00 / 0x01  ·  SHA-256", 24, 148, muted, 9);
    pane(212, 8, 182, 76, "LZ4F / ENTROPY");
    for (const [i,[w,ink]] of [[160,muted],[102,accent2],[32,ok]].entries()) {
      rect(222, 40+i*12, 162, 7, bg);
      rect(222, 40+i*12, Math.max(16, w-Math.round(8*Math.sin(t+i))), 7, ink);
    }
    pane(212, 92, 182, 74, "BPD1 / DIFF3");
    rect(222, 120, 110, 10, ok);
    rect(334, 120, 50, 10, accent);
    label("-raw  +lz4f  ·  CRC32C", 222, 146, text, 9);
  } else if (id === "net_proto") {
    pane(6, 8, 198, 76, "HTTP / WS + DNS");
    panel(16, 36, 86, 16, bg, accent);
    label("101 UPGRADE", 24, 44, accent, 9);
    panel(108, 36, 86, 16, bg, ok);
    label("0xC0 PTR", 118, 44, ok, 9);
    rect(16, 60, 178, 8, bg);
    rect(16, 60, 118, 8, accent2);
    pane(6, 92, 198, 74, "PCAP / BPF-LITE");
    for (let i=0; i<4; i++) {
      const y = 114+i*12;
      rect(16, y, i===0 ? 156 : (i===1 ? 112 : (i===2 ? 128 : 88)), 6, i===0 ? accent : (i===2 ? ok : accent2));
    }
    pane(212, 8, 182, 158, "3-HOP NET SIM");
    const cw = [];
    for (let i=0; i<=16; i++) {
      const v = i < 6 ? 120-i*11 : (i < 12 ? 98-(i-6)*6 : 86-(i-12)*7);
      cw.push([222+i*10, v+Math.round(3*Math.sin(t+i*0.6))]);
    }
    path(cw, accent, 1.8);
    for (let i=0; i<16; i++) {
      rect(222+i*10, 134, 8, 10, (i===5||i===6||i===11) ? accent : ok);
    }
    label("AIMD · RFC 6298", 224, 154, muted, 9);
  } else if (id === "transport_raft") {
    pane(6, 8, 198, 158, "RAFT 5-NODE SPLIT");
    path([[46,56],[46,118]], accent, 1.8);
    path([[132,48],[172,88]], ok, 1.5);
    path([[172,88],[132,126]], ok, 1.5);
    path([[132,48],[132,126]], accent, 1.8);
    path([[86,34],[86,144]], "#ff4d4d", 1.5);
    for (const [x,y,ink] of [[46,56,accent],[46,118,"#ff4d4d"],[132,48,ok],[172,88,ok],[132,126,accent]]) {
      rect(x-12, y-12, 24, 24, bg, ink);
      rect(x-5, y-5, 10, 10, ink);
    }
    label("MIN 2/5  |  MAJ 3/5", 22, 152, muted, 9);
    pane(212, 8, 182, 76, "QUIC / TLS 1.3 WIRE");
    for (const [i,[w,ink]] of [[44,accent2],[76,accent],[124,ok],[158,muted]].entries()) {
      rect(222, 34+i*11, 162, 6, bg);
      rect(222, 34+i*11, w, 6, ink);
    }
    pane(212, 92, 182, 74, "SDP / RTP JITTER");
    const jt = [];
    for (let i=0; i<=15; i++) {
      jt.push([222+i*10, 142-Math.round(i*1.8+6*Math.sin(t+i*0.7))]);
    }
    path(jt, ok, 1.8);
    label("SEQ WRAP · SSRC", 224, 154, muted, 9);
  } else if (id === "ai_sandbox") {
    pane(6, 8, 198, 76, "TENSOR / ROPE");
    for (let r=0; r<4; r++) for (let c=0; c<8; c++) {
      const v = Math.sin(t + r*0.8 + c*0.5);
      rect(16+c*22, 32+r*11, 18, 8, v > 0.2 ? accent : (v < -0.2 ? accent2 : ok));
    }
    pane(6, 92, 198, 74, "BPE / EXPR VM");
    for (const [i,[x,w,ink]] of [[16,42,accent],[62,56,ok],[122,36,accent2],[162,32,muted]].entries()) {
      rect(x, 118, w, 14, bg, ink);
      label(i===0 ? "BOS" : (i===1 ? "tok" : (i===2 ? "xF0" : "EOS")), x+6, 125, ink, 9);
    }
    rect(16, 140, 178, 10, bg);
    rect(16, 140, 122, 10, ok);
    label("BXVM · FUEL OK", 22, 158, muted, 9);
    pane(212, 8, 182, 158, "IVF-FLAT ANN");
    const cpts = [[256,56,accent],[342,58,accent2],[260,124,ok],[344,126,muted]];
    path([[302,90],[256,56]], accent, 1.6);
    path([[302,90],[342,58]], accent2, 1.6);
    for (const [cx,cy,ink] of cpts) {
      rect(cx-5, cy-5, 10, 10, bg, ink);
      rect(cx-16, cy-12, 4, 4, ink);
      rect(cx+12, cy+8, 4, 4, ink);
    }
    rect(298, 86, 8, 8, accent);
    label("RECALL@5 · 100%", 224, 154, muted, 9);
  } else if (id === "robotics_slam") {
    pane(6, 8, 198, 76, "PID / MPC");
    const sp = [];
    for (let i=0; i<=18; i++) {
      const y = 72 - Math.round(32*(1 - Math.exp(-i*0.32)*Math.cos(i*0.45)));
      sp.push([16+i*9, y]);
    }
    path(sp, accent, 1.8);
    pane(6, 92, 198, 74, "A* COSTMAP");
    for (const [rx,ry,rw,rh] of [[52,116,12,26],[104,122,12,30],[146,112,14,18]]) rect(rx, ry, rw, rh, "#5a2424", "#ff4d4d");
    path([[18,122],[44,148],[94,158],[136,154],[186,144]], ok, 1.8);
    rect(16, 120, 5, 5, ok); rect(184, 142, 5, 5, accent);
    pane(212, 8, 182, 158, "6-DOF + 2D SLAM");
    path([[252,120],[262,82],[298,64],[318,76]], text, 2.2);
    for (const [jx,jy,ink] of [[252,120,ok],[262,82,accent],[298,64,accent2],[318,76,accent]]) rect(jx-3, jy-3, 6, 6, ink);
    rect(330, 102, 48, 42, bg, ok);
    path([[324,108],[372,96],[384,140],[334,148],[326,102]], "#ff4d4d", 1.2);
    label("ICP · LOOP CLOSED", 224, 154, muted, 9);
  } else if (id === "spatial_master") {
    pane(6, 8, 198, 76, "HRTF / FOA");
    const itd = [];
    for (let i=0; i<=18; i++) itd.push([16+i*9, 54-Math.round(14*Math.sin((i/18)*Math.PI*2-Math.PI/2+t*0.3))]);
    path(itd, accent, 1.8);
    pane(6, 92, 198, 74, "PITCH / GRANULAR");
    for (let i=0; i<4; i++) rect(16+i*46, 114, 38, 18-i*2, bg, i===0?accent:(i===1?accent2:(i===2?ok:muted)));
    const gr = [];
    for (let i=0; i<=16; i++) gr.push([16+i*10, 148-Math.round(8*Math.sin(t+i*0.9))]);
    path(gr, ok, 1.6);
    pane(212, 8, 182, 158, "4X TRUE-PEAK LIMITER");
    path([[222,52],[384,52]], "#ff4d4d", 1.2);
    const lim = [];
    for (let i=0; i<=20; i++) {
      const raw = 96 - Math.round(52*Math.abs(Math.sin(i*0.65+t*0.4)));
      lim.push([222+i*8, Math.max(52, raw)]);
    }
    path(lim, ok, 1.8);
    for (const [gx,gy,ink] of [[248,122,accent],[288,136,accent2],[334,120,ok],[362,138,accent]]) rect(gx-3, gy-3, 6, 6, ink);
    label("CEIL -1.0 dBTP", 224, 154, muted, 9);
  } else if (id === "policy_mesh") {
    pane(6, 8, 198, 76, "POLICY / TOKEN");
    for (const [i,[w,ink]] of [[148,ok],[96,"#ff4d4d"],[124,accent2]].entries()) rect(16, 36+i*12, w, 7, ink);
    label("DENY WINS · REDACTED", 16, 74, muted, 9);
    pane(6, 92, 198, 74, "RATE GOVERNOR");
    for (let i=0; i<16; i++) rect(16+i*11, 118, 8, 22, (i===4||i===5||i===11) ? "#ff4d4d" : ok);
    label("TB · LB · SW · GCRA", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "CIRCUIT MESH");
    panel(222, 66, 46, 36, bg, accent);
    label("MESH", 232, 84, accent, 9);
    for (const [y,lbl,ink] of [[34,"OK",ok],[74,"OPEN","#ff4d4d"],[114,"HALF",accent2]]) {
      path([[268,84],[312,y+12]], ink, 1.5);
      panel(312, y, 70, 24, bg, ink);
      label(lbl, 330, y+12, ink, 9);
    }
    label("RETRY BUDGET · 4 LB", 224, 154, muted, 9);
  } else if (id === "compiler_graph") {
    pane(6, 8, 198, 76, "PEG / AST");
    panel(80, 26, 52, 16, bg, accent);
    label("EXPR", 92, 34, accent, 8);
    path([[96,42],[50,56]], accent2, 1.5);
    path([[116,42],[160,56]], ok, 1.5);
    panel(24, 56, 52, 16, bg, accent2);
    panel(134, 56, 52, 16, bg, ok);
    label("MEMO", 38, 64, accent2, 8);
    label("EVAL", 148, 64, ok, 8);
    pane(6, 92, 198, 74, "CRON / SCHEMA");
    for (let i=0; i<16; i++) rect(16+i*11, 118, 8, 18, (i===2||i===5||i===9||i===13) ? accent : (i>10 ? ok : muted));
    label("RFC 6901 · $REF GUARD", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "GRAPH ALGOS");
    for (const [[x1,y1],[x2,y2],ink] of [[[238,52],[298,42],accent],[[298,42],[358,72],accent],[[238,52],[288,112],ok],[[288,112],[358,72],accent2],[[298,42],[288,112],muted]]) {
      path([[x1,y1],[x2,y2]], ink, 1.6);
    }
    for (const [x,y,ink] of [[238,52,accent],[298,42,accent],[358,72,ok],[288,112,accent2]]) {
      rect(x-7, y-7, 14, 14, ink);
    }
    label("SCC · MST · MAX-FLOW", 224, 154, muted, 9);
  } else if (id === "rf_bus") {
    pane(6, 8, 198, 76, "RF WELCH PSD");
    const pts = [];
    for (let i=0; i<=24; i++) {
      const x = 16 + i*7.4;
      const pk = Math.exp(-Math.pow((i-12)/2.2, 2)) * 34 + Math.exp(-Math.pow((i-19)/1.8, 2)) * 22;
      pts.push([x, 70 - pk - 4*Math.sin(i*1.3)]);
    }
    path(pts, accent, 1.8);
    label("NCO DDC · -98 dB LPF", 16, 74, muted, 9);
    pane(6, 92, 198, 74, "RS(255,223) / BLE");
    for (const [i,[w,ink]] of [[152,ok],[118,accent2],[168,"#ff4d4d"]].entries()) rect(16, 118+i*11, w, 6, ink);
    label("t=16 FIX · FRAMING ONLY", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "CAN-FD / ISO-TP");
    for (const [i,[lbl,val,ink]] of [["RPM","3420",accent],["NM","245.5",accent2],["BUS","32.4%",ok]].entries()) {
      panel(222, 34+i*36, 162, 28, bg, ink);
      label(lbl + " " + val, 232, 48+i*36, ink, 9);
    }
    label("64B BRS · DBC · SF/FF/CF", 224, 154, muted, 9);
  } else if (id === "vision_doc") {
    pane(6, 8, 198, 76, "CANNY / OTSU / FAST");
    panel(18, 28, 36, 30, bg, accent);
    panel(68, 30, 32, 26, bg, ok);
    panel(114, 28, 34, 30, bg, accent2);
    for (const [cx,cy] of [[18,28],[54,58],[68,30],[100,56],[114,28],[148,58]]) rect(cx-2, cy-2, 4, 4, accent);
    label("4 BLOBS · 19 CORNERS", 16, 74, muted, 9);
    pane(6, 92, 198, 74, "QR V3 / %PDF-1.4");
    for (let r=0; r<5; r++) for (let c=0; c<5; c++) if (((r*7+c*3)%2===0) || (r<2&&c<2)) rect(18+c*7, 114+r*7, 5, 5, "#f3f2eb");
    for (let i=0; i<12; i++) rect(66+i*10, 116, (i%3===0?4:2), 28, "#f3f2eb");
    label("RS/BCH · 9 XREF OK", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "OKLCH / HDR CURVES");
    const c1 = [], c2 = [];
    for (let i=0; i<=16; i++) {
      const x = 224 + i*9.5, u = i/16;
      c1.push([x, 134 - (u/(u+0.35))*92]);
      c2.push([x, 134 - Math.tanh(u*2.2)*92]);
    }
    path(c1, accent, 1.8);
    path(c2, accent2, 1.5);
    label("ACES · AgX · WCAG AAA", 224, 154, muted, 9);
  } else if (id === "sci_compute") {
    pane(6, 8, 198, 76, "STATS / LINALG");
    const bell = [];
    for (let i=0; i<=20; i++) {
      const u = (i-10)/3.5;
      bell.push([18+i*8.6, 68 - Math.exp(-0.5*u*u)*36]);
    }
    path(bell, accent, 1.8);
    label("OLS · CHOL · SVD · PINV", 16, 74, muted, 9);
    pane(6, 92, 198, 74, "BFGS / SIMPLEX LP");
    path([[20,146],[48,136],[86,120],[132,126],[172,112]], accent2, 1.8);
    rect(169, 109, 6, 6, ok);
    label("ROSENBROCK · OPT (2,6)", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "LORENZ / VERLET");
    const orb = [];
    for (let i=0; i<=36; i++) {
      const a = (i/36)*Math.PI*2;
      orb.push([303 + Math.cos(a)*48, 86 + Math.sin(a)*40]);
    }
    path(orb, accent2, 1.6);
    rect(299, 82, 8, 8, accent);
    label("RK45 · KEPLER · STIFF", 224, 154, muted, 9);
  } else if (id === "reach_mesh") {
    pane(6, 8, 198, 76, "REACH CORE / 4001..4009");
    for (const [i,[w,ink]] of [[152,ok],[118,accent],[138,accent2]].entries()) rect(16, 36+i*12, w, 7, ink);
    label("13 ALPN · DOOR · REDACTED", 16, 74, muted, 9);
    pane(6, 92, 198, 74, "CONFORMANCE / FAULT");
    for (let i=0; i<16; i++) rect(16+i*11, 118, 8, 22, (i>=7&&i<=10) ? "#ff4d4d" : (i%4===0 ? accent2 : ok));
    label("7/7 PASS · OUTAGE SIM", 16, 154, muted, 9);
    pane(212, 8, 182, 158, "CONNECTRACE / MEDIA");
    for (const [i,[x1,w,ink]] of [[226,48,"#ff4d4d"],[246,72,ok],[266,34,accent2],[286,24,muted]].entries()) {
      rect(x1, 36+i*24, w, 12, ink);
    }
    label("VERIFIED · AES67 · RTP", 224, 154, muted, 9);
  } else if (id === "cad_nurbs") {
    grid();
    const project = (u,v) => {
      const z = 56*(u*u-v*v) + 9*Math.cos(t+u*2.4)*Math.cos(v*1.8);
      return [132+73*u-46*v, 88+24*u+24*v-.78*z];
    };
    for (let i=0; i<=12; i++) {
      const u = i/6-1, rows = [], cols = [];
      for (let j=0; j<=24; j++) {
        const v = j/12-1;
        rows.push(project(u,v));
        cols.push(project(v,u));
      }
      path(rows, i===6 ? accent : muted);
      path(cols, i===6 ? accent : accent2);
    }
    for (let i=0; i<=3; i++) for (let j=0; j<=3; j++) {
      const [x,y] = project(i*2/3-1,j*2/3-1);
      rect(x-2,y-2,4,4,text);
    }
    pane(267, 10, 126, 154, "CONSTRAINTS");
    path([[286,112],[286,66],[350,66],[374,112],[286,112]],text,1.4);
    path([[286,103],[295,103],[295,112]],ok);
    for (const x of [286,374]) rect(x,120,1,24,muted);
    path([[286,132],[374,132]],muted);
    rect(311,124,38,16,surface);
    label("88.0",317,132,accent);
    for (const [x,y] of [[286,112],[286,66],[350,66],[374,112]]) rect(x-2,y-2,5,5,accent);
  } else if (id === "motion_comp") {
    grid();
    node(5, 17, "KEY", accent, .2);
    node(5, 100, "PLATE", accent2, 2);
    pane(133, 17, 136, 140, "COMPOSITE");
    const phase = .5 + .5*Math.sin(t*1.2);
    for (let j=0; j<8; j++) for (let i=0; i<10; i++) {
      rect(141+i*12,55+j*11,12,11,(i+j)%2 ? border : bg);
    }
    rect(154, 79, 63, 50, accent2);
    ctx.globalAlpha = .55 + .45*phase;
    rect(178+17*phase, 63, 50, 50, accent);
    ctx.globalAlpha = 1;
    label("Aa", 160, 106, bg, 34);
    pane(295, 17, 100, 140, "WAVEFORM");
    for (let k=0; k<5; k++) rect(303, 57+k*21, 84, 1, border);
    for (let i=0; i<3; i++) {
      const trace = [];
      for (let j=0; j<84; j++) {
        const signal = .43*Math.sin(.16*j+t+.2*i) + .18*Math.cos(.46*j-t+i);
        const gain = j>26+12*phase && j<61+12*phase ? 1 : .36;
        trace.push([303+j, 103 + 54*signal*gain + 5*(i-1)]);
      }
      path(trace, [accent,ok,accent2][i]);
    }
    patch(107,46,133,75,accent);
    patch(107,129,133,119,accent2);
    patch(269,97,295,97,muted);
  } else if (id === "voice_vqe") {
    pane(8, 8, 240, 158, "MEL SPECTRUM");
    for (let x=0; x<46; x++) for (let y=0; y<15; y++) {
      const sample = x*.17+t;
      const f = y + 2*Math.sin(sample) + .53*Math.sin(6*sample);
      const band = Math.max(0, Math.cos(f*1.4))**4;
      const strength = (.09+.88*band)*(.5+.5*Math.cos(sample*2))+.034*y;
      ctx.globalAlpha = Math.min(strength,1);
      rect(14+x*5, 44+y*7.5, 4, 6.5, strength>.87 ? text : accent);
    }
    ctx.globalAlpha = 1;
    pane(258, 8, 132, 158, "MIC ARRAY");
    const theta = -.7+.6*Math.sin(.9*t);
    for (let r=15; r<=45; r+=15) {
      ctx.beginPath();
      ctx.arc(324, 101, r, 0, TAU);
      ctx.strokeStyle = border;
      ctx.stroke();
    }
    for (let i=0; i<8; i++) {
      const a = i*TAU/8;
      rect(321+45*Math.cos(a), 98+45*Math.sin(a), 6, 6, muted);
    }
    path([[324,101],[324+52*Math.cos(theta),101+52*Math.sin(theta)]],accent,2);
    rect(321,98,6,6,text);
  } else if (id === "audio_pro") {
    pane(8, 8, 278, 158, "STEREO INPUT");
    const x = 18 + 256 * ((.32+t*.13)%1);
    for (let ch=0; ch<2; ch++) {
      const y = 68 + 57*ch;
      rect(18, y, 256, 1, border);
      for (let i=0; i<128; i++) {
        const envelope = .5+.31*Math.sin(i*.15+ch)+.19*Math.sin(i*.49);
        const peak = 2+23*envelope*Math.abs(Math.cos(i*27.26+ch*.67));
        rect(18+2*i, y-peak, 1, peak*2, 18+2*i<x ? accent : muted);
      }
    }
    rect(x, 39, 1, 121, text);
    pane(296, 8, 96, 158, "LUFS");
    for (let i=0; i<14; i++) {
      const level = Math.round(9+2*Math.sin(1.7*t+i*.23));
      for (let k=0; k<2; k++) {
        rect(310+k*36, 143-i*7.5, 31, 5, i<level+k ? (i<9 ? ok : accent) : border);
      }
    }
    label("L", 322, 156, muted, 10);
    label("R", 358, 156, muted, 10);
  } else if (id === "sigint_feed") {
    const bars = [text, "#d6b856", "#58aec3", "#5e997b", "#98639c", "#b35244", "#455f9d"];
    panel(8, 8, 239, 158, surface, accent);
    for (const [i,ink] of bars.entries()) rect(15+i*32, 15, 32, 105, ink);
    for (let i=0; i<7; i++) rect(15+i*32, 120, 32, 13, i%2 ? bg : bars[6-i]);
    rect(17, 145, 6, 6, accent);
    label("PROGRAM   01", 33, 148);
    for (let j=0; j<3; j++) {
      const y = 8+j*54;
      panel(258, y, 134, 50);
      label(["RSSI","TEMP","LINK"][j], 267, y+25, muted);
      const points = Array.from({length:36}, (_,i) => [311+i*2, y+25+8*Math.sin(i*.52+t*2+j)+4*Math.cos(i*.87-t*4)]);
      path(points, [ok, accent2, text][j], 1.4);
    }
  } else if (id === "film_render") {
    pane(6, 8, 224, 92, "NLE TIMELINE");
    const clips = [
      ["V2", [[34, 58, accent], [108, 72, accent2], [186, 36, ok]]],
      ["V1", [[26, 94, accent2], [126, 96, text]]],
      ["FX", [[52, 66, ok], [134, 54, fault]]],
      ["A1", [[26, 196, muted]]]
    ];
    clips.forEach(([tag, segs], r) => {
      const y = 41 + r * 14;
      label(tag, 12, y + 4, muted, 9);
      rect(26, y, 196, 9, bg);
      for (const [x, w, ink] of segs) rect(x, y + 1, w, 7, ink);
    });
    const ph = 26 + ((t * 34) % 196);
    rect(ph, 36, 1.5, 60, accent);
    rect(ph - 3, 34, 7, 4, accent);
    pane(6, 106, 224, 60, "SPRING EASING");
    const sp = [];
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const v = 1 - Math.exp(-4.2 * u) * Math.cos(15 * u);
      sp.push([16 + u * 202, 158 - v * 20]);
    }
    path([[16, 138], [218, 138]], ok + "88", 1);
    path(sp, accent2, 1.6);
    const su = (t * 0.45) % 1;
    const sv = 1 - Math.exp(-4.2 * su) * Math.cos(15 * su);
    rect(14 + su * 202, 156 - sv * 20, 5, 5, accent);
    pane(238, 8, 156, 158, "SDF FRAME");
    const cx = 316, cy = 96;
    const shift = 16 * Math.sin(t * 1.1);
    for (let k = 0; k < 6; k++) {
      const r = 14 + k * 9;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * TAU;
        const morph = 1 + 0.14 * Math.cos(4 * a + t) + 0.08 * Math.sin(2 * a - t * 1.4);
        ctx.lineTo(cx + shift * 0.25 + Math.cos(a) * r * morph, cy + Math.sin(a) * r * 0.85 * morph);
      }
      ctx.closePath();
      ctx.strokeStyle = k === 0 ? accent : (k === 2 ? ok : (k % 2 ? accent2 : muted));
      ctx.lineWidth = k === 0 ? 1.8 : 1;
      ctx.stroke();
    }
    panel(cx - 18 - shift * 0.35, cy - 12, 24, 24, bg + "aa", text);
    label("SDF · 24 FPS", 250, 154, muted, 9);
  } else if (id === "broadcast_show") {
    pane(6, 8, 226, 76, "ISO BMFF BOXES");
    const boxes = [["ftyp", 32, accent2], ["moov", 42, ok], ["moof", 38, accent], ["mdat", 64, text], ["sidx", 26, muted]];
    const act = Math.floor(t * 1.4) % boxes.length;
    let bx = 14;
    boxes.forEach(([name, w, ink], i) => {
      panel(bx, 42, w - 3, 28, i === act ? ink + "30" : bg, i === act ? accent : ink);
      label(name, bx + 4, 56, i === act ? text : ink, 9);
      bx += w;
    });
    pane(6, 90, 226, 76, "ABR LADDER");
    const steps = [[14, 154], [52, 154], [52, 144], [98, 144], [98, 132], [154, 132], [154, 124], [220, 124]];
    path(steps, accent2, 1.8);
    const buf = [];
    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      buf.push([14 + u * 206, 146 - 16 * (0.5 + 0.4 * Math.sin(u * 6 + t * 1.3))]);
    }
    path(buf, ok, 1.4);
    path([[14, 156], [220, 156]], fault + "99", 1);
    label("4K · 12.4 Mbps", 132, 158, muted, 9);
    pane(240, 8, 154, 158, "DMX512 BANK");
    for (let i = 0; i < 8; i++) {
      const x = 250 + i * 17;
      const lvl = 0.18 + 0.72 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 0.72));
      const h = Math.round(92 * lvl);
      rect(x + 4, 44, 4, 96, border);
      const ink = i < 2 ? accent : (i < 5 ? accent2 : (i < 7 ? ok : fault));
      rect(x + 4, 140 - h, 4, h, ink);
      panel(x, 136 - h, 12, 8, surface, text);
    }
    label("UNIV 01 · 512 CH", 252, 154, muted, 9);
  } else if (id === "pipeline_ops") {
    pane(6, 8, 388, 106, "KAHN DAG / CRITICAL PATH");
    const nodes = [
      [18, 56, "SRC", ok, true],
      [96, 42, "PARSE", accent, true],
      [176, 42, "BUILD", accent, true],
      [136, 82, "LINT", accent2, false],
      [256, 42, "TEST", accent, true],
      [334, 56, "PACK", ok, true]
    ];
    const edges = [[0, 1, accent], [1, 2, accent], [2, 4, accent], [4, 5, accent], [0, 3, accent2], [3, 4, accent2]];
    for (const [a, b, ink] of edges) {
      patch(nodes[a][0] + 46, nodes[a][1] + 10, nodes[b][0], nodes[b][1] + 10, ink);
    }
    for (const [x, y, name, ink, crit] of nodes) {
      panel(x, y, 46, 20, crit ? ink + "22" : bg, ink);
      label(name, x + 6, y + 10, text, 9);
    }
    const seg = Math.floor(t * 1.8) % 4;
    const f = (t * 1.8) % 1;
    const critIdx = [0, 1, 2, 4, 5];
    const pA = nodes[critIdx[seg]], pB = nodes[critIdx[seg + 1]];
    rect(pA[0] + 46 + (pB[0] - pA[0] - 46) * f - 3, pA[1] + 10 + (pB[1] - pA[1]) * f - 3, 6, 6, text);
    pane(6, 120, 388, 46, "SAGA CHECKPOINT");
    const stages = ["INIT", "STAGE", "EXEC", "VERIFY", "COMMIT"];
    const cur = Math.floor(t * 1.1) % 5;
    stages.forEach((s, i) => {
      const x = 16 + i * 74;
      const ink = i < cur ? ok : (i === cur ? accent : border);
      panel(x, 149, 64, 13, i <= cur ? ink + "28" : bg, ink);
      label(s, x + 8, 155, i <= cur ? text : muted, 8);
    });
    path([[308, 148], [260, 142], [212, 148]], fault, 1.2);
  } else if (id === "industrial_bus") {
    pane(6, 8, 198, 76, "MODBUS 0x03 REGS");
    const hi = Math.floor(t * 3.2) % 12;
    for (let r = 0; r < 3; r++) for (let col = 0; col < 4; col++) {
      const idx = r * 4 + col;
      const x = 14 + col * 46, y = 39 + r * 14;
      const ink = idx === hi ? accent : (idx % 5 === 0 ? ok : (idx % 3 === 0 ? accent2 : border));
      panel(x, y, 42, 11, idx === hi ? accent + "28" : bg, ink);
      label("40" + String(idx + 1).padStart(2, "0"), x + 6, y + 6, idx === hi ? text : muted, 8);
    }
    pane(6, 90, 198, 76, "G-CODE G02/G03");
    path([[18, 152], [58, 152]], muted, 1);
    const arcPts = [];
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI - (i / 24) * Math.PI;
      arcPts.push([108 + Math.cos(a) * 50, 152 - Math.sin(a) * 26]);
    }
    path(arcPts, accent, 1.8);
    path([[158, 152], [190, 130]], ok, 1.6);
    const ga = Math.PI - ((t * 0.7) % 1) * Math.PI;
    rect(105 + Math.cos(ga) * 50, 149 - Math.sin(ga) * 26, 6, 6, text);
    pane(212, 8, 182, 158, "GNSS SKYPLOT");
    const gx = 303, gy = 98;
    for (const r of [16, 32, 48]) {
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, TAU);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    path([[gx - 50, gy], [gx + 50, gy]], border, 1);
    path([[gx, gy - 50], [gx, gy + 50]], border, 1);
    const sats = [[0.4, 24, ok], [1.7, 36, accent2], [2.6, 18, ok], [3.9, 41, accent], [5.1, 29, accent2], [5.9, 44, fault]];
    for (const [ang, rad, ink] of sats) {
      const a = ang + t * 0.25;
      const sx = gx + Math.cos(a) * rad, sy = gy + Math.sin(a) * rad;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, TAU);
      ctx.fillStyle = ink;
      ctx.fill();
    }
    label("HDOP 0.8 · 6 SV", 246, 156, muted, 9);
  } else if (id === "audio_master") {
    pane(6, 8, 250, 82, "STEREO WAVEFORM");
    const px = 16 + ((t * 44) % 230);
    for (let ch = 0; ch < 2; ch++) {
      const y = 51 + ch * 24;
      rect(16, y, 230, 1, border);
      for (let i = 0; i < 76; i++) {
        const amp = 2 + 8 * Math.abs(Math.sin(i * 0.34 + ch * 1.1) * Math.cos(i * 0.11 + t * 0.4));
        const x = 16 + i * 3;
        rect(x, y - amp, 2, amp * 2, x < px ? (ch ? accent2 : accent) : muted);
      }
    }
    rect(px, 38, 1.5, 48, text);
    pane(6, 96, 250, 70, "FDN REVERB TAIL");
    const env = [];
    for (let i = 0; i < 36; i++) {
      const u = i / 35;
      const dec = Math.exp(-3.1 * u) * (0.7 + 0.3 * Math.abs(Math.sin(i * 1.9 + t * 2.2)));
      const h = Math.max(2, Math.round(dec * 30));
      rect(16 + i * 6.4, 158 - h, 4, h, u < 0.25 ? ok : (u < 0.6 ? accent2 : muted));
      env.push([18 + i * 6.4, 158 - Math.exp(-3.1 * u) * 30]);
    }
    path(env, accent, 1.4);
    pane(264, 8, 130, 158, "LUFS METERS");
    const cols = ["M", "S", "I"];
    cols.forEach((lbl, k) => {
      const x = 278 + k * 36;
      const lv = Math.round(7 + 4 * Math.sin(t * (1.8 - k * 0.4) + k));
      for (let s = 0; s < 13; s++) {
        const ink = s < lv ? (s < 7 ? ok : (s < 10 ? accent2 : (s < 12 ? accent : fault))) : border;
        rect(x, 140 - s * 7.5, 24, 5, ink);
      }
      label(lbl, x + 9, 154, muted, 9);
    });
  } else if (id === "quant_ledger") {
    pane(6, 8, 196, 158, "L2 DEPTH BOOK");
    const mid = 104 + Math.round(6 * Math.sin(t * 0.9));
    for (let i = 0; i < 9; i++) {
      const bh = 10 + i * 10 + Math.round(4 * Math.sin(t + i));
      const ah = 10 + i * 10 + Math.round(4 * Math.cos(t + i));
      rect(mid - 8 - i * 9, 148 - bh, 8, bh, ok + "aa");
      rect(mid + 2 + i * 9, 148 - ah, 8, ah, fault + "aa");
    }
    rect(mid, 40, 1.5, 110, accent);
    label("BID", 16, 156, ok, 9);
    label("MID", mid - 8, 156, accent, 9);
    label("ASK", 172, 156, fault, 9);
    pane(210, 8, 184, 82, "BSM VOL SMILE");
    const smile = [];
    for (let i = 0; i <= 24; i++) {
      const u = (i - 12) / 12;
      smile.push([220 + i * 6.8, 76 - (10 + 24 * u * u + 4 * u)]);
    }
    path(smile, accent2, 1.8);
    path([[302, 40], [302, 82]], border, 1);
    const si = Math.round(12 + 8 * Math.sin(t * 0.9));
    rect(smile[si][0] - 3, smile[si][1] - 3, 6, 6, accent);
    pane(210, 96, 184, 70, "HASH CHAIN");
    for (let i = 0; i < 3; i++) {
      const x = 218 + i * 58;
      panel(x, 128, 48, 30, bg, i === 2 ? accent : ok);
      label("#10" + (4 + i), x + 6, 138, text, 9);
      rect(x + 6, 147, 36, 5, i === 2 ? accent : accent2);
      if (i < 2) path([[x + 48, 143], [x + 58, 143]], ok, 1.5);
    }
  } else if (id === "storage_engine") {
    pane(6, 8, 212, 86, "LSM COMPACTION");
    const tiers = [["L0", 54, accent], ["L1", 112, accent2], ["L2", 164, ok]];
    tiers.forEach(([nm, w, ink], i) => {
      const y = 41 + i * 16;
      label(nm, 14, y + 5, muted, 9);
      rect(34, y, 174, 10, bg);
      const pulse = Math.round(8 * Math.sin(t * 1.4 - i));
      rect(34, y + 1, Math.min(172, Math.max(24, w + pulse)), 8, ink);
    });
    pane(6, 100, 212, 66, "BLOOM FILTER");
    const probe = Math.floor(t * 2.2) % 16;
    for (let i = 0; i < 16; i++) {
      const set = ((i * 7 + 3) % 3 === 0) || i === probe || i === (probe + 5) % 16;
      const hit = i === probe || i === (probe + 5) % 16 || i === (probe + 11) % 16;
      rect(14 + i * 12, 138, 10, 18, hit ? accent : (set ? accent2 : bg));
    }
    pane(226, 8, 168, 158, "CONSISTENT RING");
    const rx = 310, ry = 98, rr = 46;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, TAU);
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, rr, t * 0.6, t * 0.6 + 1.15);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      rect(rx + Math.cos(a) * rr - 4, ry + Math.sin(a) * rr - 4, 8, 8, i % 2 ? ok : accent2);
    }
    const ka = t * 0.6;
    path([[rx, ry], [rx + Math.cos(ka) * (rr - 6), ry + Math.sin(ka) * (rr - 6)]], text, 1.5);
    label("6 VNODES · RF=3", 256, 156, muted, 9);
  } else if (id === "sigint_sdr") {
    pane(6, 8, 178, 158, "RF WATERFALL");
    for (let r = 0; r < 14; r++) for (let col = 0; col < 18; col++) {
      const rowPhase = r * 0.45 - t * 2.4;
      const c1 = Math.exp(-Math.pow(col - 5 - 1.5 * Math.sin(rowPhase * 0.5), 2) / 2.2);
      const c2 = Math.exp(-Math.pow(col - 13, 2) / 1.4);
      const p = Math.min(1, c1 + c2 * 0.85 + 0.12 * Math.sin(col * 3 + rowPhase));
      const ink = p > 0.78 ? text : (p > 0.55 ? accent : (p > 0.34 ? ok : (p > 0.18 ? accent2 : bg)));
      rect(14 + col * 9, 41 + r * 8.5, 8, 7.5, ink);
    }
    pane(192, 8, 202, 76, "16-QAM / QPSK");
    path([[293, 39], [293, 79]], border, 1);
    path([[204, 59], [382, 59]], border, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const qx = 236 + i * 38, qy = 44 + j * 10;
      const jx = 2.2 * Math.sin(t * 2.5 + i * 3 + j), jy = 1.6 * Math.cos(t * 2.1 + j * 4);
      rect(qx + jx - 2, qy + jy - 2, 4, 4, (i + j) % 2 ? accent2 : ok);
    }
    rect(236 + 38 * 2 - 2, 44 + 10 - 2, 5, 5, accent);
    pane(192, 90, 202, 76, "ADS-B RADAR");
    const ax = 248, ay = 138;
    for (const r of [11, 22]) {
      ctx.beginPath();
      ctx.arc(ax, ay, r, 0, TAU);
      ctx.strokeStyle = border;
      ctx.stroke();
    }
    const sw = t * 1.8;
    path([[ax, ay], [ax + Math.cos(sw) * 22, ay + Math.sin(sw) * 22]], ok, 1.5);
    for (const [dx, dy, ink] of [[-12, -8, accent], [14, -10, accent2], [8, 12, text]]) {
      rect(ax + dx - 2, ay + dy - 2, 4, 4, ink);
    }
    label("FL340 · 482 KT", 294, 134, accent2, 9);
    label("3 TRACKS LOCK", 294, 150, ok, 9);
  } else if (id === "flight_control") {
    pane(6, 8, 156, 158, "ATTITUDE ADI");
    const cx = 84, cy = 98, rad = 46;
    const roll = 0.24 * Math.sin(t * 0.9), pitch = 10 * Math.cos(t * 0.7);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, TAU);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(roll);
    rect(-60, -60, 120, 60 + pitch, accent2 + "30");
    rect(-60, pitch, 120, 60, accent + "28");
    path([[-54, pitch], [54, pitch]], text, 1.6);
    for (const d of [-18, -9, 9, 18]) path([[-14, pitch + d], [14, pitch + d]], muted, 1);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, TAU);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    path([[cx - 20, cy], [cx - 6, cy], [cx - 6, cy + 5]], ok, 2);
    path([[cx + 20, cy], [cx + 6, cy], [cx + 6, cy + 5]], ok, 2);
    rect(cx - 2, cy - 2, 4, 4, accent);
    pane(170, 8, 224, 76, "9-STATE EKF");
    const ekf = [];
    for (let i = 0; i <= 24; i++) ekf.push([180 + i * 8.4, 62 - 14 * Math.sin(i * 0.28 + t * 0.5)]);
    path(ekf, ok, 1.6);
    for (let i = 2; i < 24; i += 4) rect(ekf[i][0] - 2, ekf[i][1] + (i % 8 ? 5 : -6), 4, 4, fault);
    const ep = ekf[14];
    ctx.save();
    ctx.translate(ep[0], ep[1]);
    ctx.rotate(0.4 * Math.sin(t));
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 8, 0, 0, TAU);
    ctx.strokeStyle = accent2;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    rect(ep[0] - 3, ep[1] - 3, 6, 6, accent);
    pane(170, 90, 224, 76, "DUBINS PATH");
    for (const [dx, dy] of [[214, 140], [344, 138]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 16, 0, TAU);
      ctx.strokeStyle = muted;
      ctx.stroke();
    }
    const dpts = [[198, 140], [214, 124], [344, 122], [360, 138]];
    path(dpts, accent, 1.8);
    const du = (t * 0.5) % 1;
    rect(214 + du * 130 - 3, 120, 6, 6, ok);
    label("RSL · MIN TURN", 232, 155, muted, 9);
  } else if (id === "crypto_wire") {
    pane(6, 8, 174, 158, "ASN.1 DER TLV");
    const tlv = [["SEQ 0x30", 0, accent], ["OID 0x06", 1, accent2], ["BIT 0x03", 1, ok], ["OCT 0x04", 2, text], ["SIG 0x03", 1, accent]];
    tlv.forEach(([txt, d, ink], i) => {
      const x = 16 + d * 16, y = 46 + i * 22;
      if (d > 0) path([[x - 10, y - 12], [x - 10, y], [x - 2, y]], muted, 1);
      panel(x, y - 8, 148 - d * 16, 17, bg, i === Math.floor(t * 1.4) % 5 ? accent : ink);
      label(txt, x + 7, y, ink, 9);
    });
    pane(188, 8, 206, 86, "CHACHA20 QR");
    const diag = Math.floor(t * 2) % 4;
    for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++) {
      const hit = (col - r + 4) % 4 === diag;
      const ink = hit ? accent : (r === 0 ? accent2 : (r < 3 ? ok : muted));
      rect(200 + col * 46, 39 + r * 12, 40, 9, hit ? accent : ink + "55");
    }
    pane(188, 100, 206, 66, "SSHSIG VERIFY");
    panel(198, 132, 24, 24, ok + "28", ok);
    path([[204, 144], [208, 149], [216, 139]], ok, 2);
    label("ED25519 · VALID", 230, 139, ok, 10);
    rect(230, 149, 152, 6, bg);
    rect(230, 149, 64 + Math.round(78 * (0.5 + 0.5 * Math.sin(t * 1.2))), 6, accent2);
  } else if (id === "physics_sim") {
    pane(6, 8, 212, 76, "GROUND TRACK");
    for (let i = 0; i < 4; i++) rect(16, 40 + i * 11, 192, 1, border);
    const gt = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      gt.push([16 + u * 192, 57 - 15 * Math.sin(u * TAU + t * 0.6)]);
    }
    path(gt, accent2, 1.6);
    const si = Math.floor(((t * 8) % 32));
    ctx.beginPath();
    ctx.arc(gt[si][0], gt[si][1], 8, 0, TAU);
    ctx.strokeStyle = ok;
    ctx.stroke();
    rect(gt[si][0] - 3, gt[si][1] - 3, 6, 6, accent);
    pane(6, 90, 212, 76, "THERMAL FEM");
    for (let col = 0; col < 8; col++) for (let r = 0; r < 3; r++) {
      const heat = 0.5 + 0.5 * Math.sin(col * 0.45 - t * 1.2 + r * 0.4);
      const ink = heat > 0.72 ? fault : (heat > 0.48 ? accent : (heat > 0.25 ? ok : accent2));
      rect(16 + col * 24, 123 + r * 12, 22, 10, ink + "bb");
      path([[16 + col * 24, 123 + r * 12], [38 + col * 24, 133 + r * 12]], bg + "88", 1);
    }
    pane(226, 8, 168, 158, "YEE 2D FDTD");
    for (let r = 0; r < 14; r++) for (let col = 0; col < 15; col++) {
      const d1 = Math.hypot(col - 4.5, r - 6.5);
      const d2 = Math.hypot(col - 10.5, r - 6.5);
      const w = Math.sin(d1 * 1.5 - t * 3.2) + Math.sin(d2 * 1.5 - t * 3.2);
      const ink = w > 1.1 ? text : (w > 0.35 ? accent2 : (w < -1.1 ? fault : (w < -0.35 ? accent : bg)));
      rect(236 + col * 10, 41 + r * 8.5, 9, 7.5, ink);
    }
  } else if (id === "formal_verify") {
    pane(6, 8, 198, 100, "CDCL IMPLICATION");
    const gn = [[22, 48, "x1", accent2], [78, 42, "x2", ok], [78, 74, "x3", ok], [142, 56, "K", fault]];
    for (const [a, b, ink] of [[0, 1, accent2], [0, 2, accent2], [1, 3, accent], [2, 3, fault]]) {
      path([[gn[a][0] + 24, gn[a][1] + 9], [gn[b][0], gn[b][1] + 9]], ink, 1.5);
    }
    patch(156, 74, 34, 66, fault);
    for (const [x, y, s, ink] of gn) {
      panel(x, y, 26, 18, ink + "24", ink);
      label(s, x + 7, y + 9, text, 9);
    }
    pane(6, 114, 198, 52, "WASM STACK");
    const depth = Math.round(5 + 4 * Math.sin(t * 1.8));
    for (let i = 0; i < 12; i++) {
      rect(14 + i * 15, 145, 12, 13, i < depth ? (i < 6 ? ok : (i < 9 ? accent2 : accent)) : border);
    }
    pane(212, 8, 182, 158, "SIMPLEX POLYTOPE");
    const poly = [[236, 142], [244, 78], [296, 54], [358, 76], [368, 136], [236, 142]];
    ctx.beginPath();
    poly.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fillStyle = accent2 + "24";
    ctx.fill();
    path(poly, accent2, 1.5);
    const walk = [[236, 142], [244, 78], [296, 54]];
    path(walk, accent, 2);
    const wi = Math.floor(t * 1.3) % 3;
    for (const [i, [x, y]] of walk.entries()) rect(x - 4, y - 4, 8, 8, i === wi ? accent : ok);
    label("OPT VERTEX · LP", 236, 156, muted, 9);
  } else if (id === "genomics_bio") {
    pane(6, 8, 388, 56, "DNA / PROTEIN ALIGN");
    const seq1 = "ACGTACGTTAGCCGAT";
    const seq2 = "ACGTTCGTAGACCGAT";
    const baseInk = {A: ok, C: accent2, G: accent, T: fault};
    const win = Math.floor(t * 2.4) % 12;
    rect(16 + win * 23, 38, 92, 22, accent + "22");
    for (let i = 0; i < 16; i++) {
      const x = 18 + i * 23;
      const b1 = seq1[i], b2 = seq2[i];
      label(b1, x, 44, baseInk[b1], 9);
      label(b2, x, 55, b1 === b2 ? baseInk[b2] : fault, 9);
    }
    pane(6, 70, 182, 96, "PHYLOGENY");
    path([[20, 128], [58, 128]], accent2, 1.5);
    path([[58, 108], [58, 148]], accent2, 1.5);
    path([[58, 108], [104, 108]], ok, 1.5);
    path([[104, 98], [104, 118]], ok, 1.5);
    path([[104, 98], [156, 98]], ok, 1.5);
    path([[104, 118], [156, 118]], accent, 1.5);
    path([[58, 148], [118, 148]], accent2, 1.5);
    path([[118, 138], [118, 156]], accent2, 1.5);
    path([[118, 138], [156, 138]], accent2, 1.5);
    path([[118, 156], [156, 156]], fault, 1.5);
    for (const [y, ink] of [[98, ok], [118, accent], [138, accent2], [156, fault]]) rect(156, y - 3, 6, 6, ink);
    pane(196, 70, 198, 96, "RNA ARC PAIRS");
    path([[208, 154], [382, 154]], text, 1.4);
    const arcs = [[216, 372, accent2], [230, 356, ok], [248, 300, accent], [312, 344, accent], [268, 326, fault]];
    arcs.forEach(([x1, x2, ink], i) => {
      const mx = (x1 + x2) / 2, rx = (x2 - x1) / 2;
      ctx.beginPath();
      ctx.ellipse(mx, 154, rx, Math.min(44, rx * 0.55), 0, Math.PI, TAU);
      ctx.strokeStyle = ink;
      ctx.lineWidth = i === Math.floor(t * 1.5) % arcs.length ? 2.2 : 1.2;
      ctx.stroke();
    });
  } else if (id === "mech_aero") {
    pane(6, 8, 198, 76, "PRATT TRUSS");
    const defl = 8 * (0.5 + 0.5 * Math.sin(t * 1.6));
    const top = [[22, 48], [62, 48 + defl * 0.5], [102, 48 + defl], [142, 48 + defl * 0.5], [182, 48]];
    const bot = [[22, 70], [62, 70 + defl * 0.5], [102, 70 + defl], [142, 70 + defl * 0.5], [182, 70]];
    path([[22, 48], [182, 48]], border, 1);
    path(top, fault, 1.8);
    path(bot, ok, 1.8);
    for (let i = 0; i < 5; i++) {
      path([top[i], bot[i]], accent2, 1.2);
      if (i < 4) path(i < 2 ? [top[i], bot[i + 1]] : [bot[i], top[i + 1]], accent, 1.2);
    }
    pane(6, 90, 198, 76, "NACA AIRFOIL");
    const foil = [[32, 144], [52, 134], [96, 132], [150, 139], [182, 144], [140, 147], [76, 148], [32, 144]];
    ctx.beginPath();
    foil.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fillStyle = surface;
    ctx.fill();
    path(foil, text, 1.6);
    for (let k = 0; k < 3; k++) {
      const st = [];
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const bump = Math.exp(-Math.pow((u - 0.38) * 3.8, 2)) * (14 - k * 3);
        st.push([16 + u * 178, 126 + k * 6 - bump + 1.5 * Math.sin(u * 10 - t * 3)]);
      }
      path(st, k === 0 ? accent : (k === 1 ? accent2 : ok), 1.2);
    }
    pane(212, 8, 182, 158, "LBM KARMAN WAKE");
    ctx.beginPath();
    ctx.arc(244, 100, 12, 0, TAU);
    ctx.fillStyle = text;
    ctx.fill();
    for (let k = 0; k < 6; k++) {
      const shift = ((t * 36 + k * 24) % 130);
      const vx = 258 + shift;
      const vy = 100 + (k % 2 ? -18 : 18) * (0.6 + shift / 240);
      ctx.beginPath();
      ctx.arc(vx, vy, 8 + shift * 0.05, 0, TAU);
      ctx.strokeStyle = k % 2 ? accent : accent2;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const wake = [];
    for (let i = 0; i <= 24; i++) wake.push([258 + i * 5.2, 100 + 16 * Math.sin(i * 0.55 - t * 2.8)]);
    path(wake, ok, 1.4);
  } else if (id === "algebra_compute") {
    pane(6, 8, 198, 158, "RADIX-2 NTT");
    const stg = Math.floor(t * 1.4) % 3;
    const xs = [24, 78, 132, 186];
    for (let s = 0; s < 3; s++) {
      const span = 1 << s;
      const ink = s === stg ? accent : (s === 0 ? accent2 : ok);
      for (let i = 0; i < 8; i++) {
        const y1 = 44 + i * 16;
        const j = i ^ span;
        const y2 = 44 + j * 16;
        path([[xs[s], y1], [xs[s + 1], y1]], border, 1);
        path([[xs[s], y1], [xs[s + 1], y2]], ink, s === stg ? 1.5 : 1);
      }
    }
    for (const x of xs) for (let i = 0; i < 8; i++) rect(x - 2, 42 + i * 16, 4, 4, text);
    pane(212, 8, 182, 76, "SYMBOLIC d/dx AST");
    path([[303, 50], [254, 68]], accent, 1.5);
    path([[303, 50], [352, 68]], ok, 1.5);
    panel(286, 38, 34, 15, accent + "28", accent);
    label("+", 300, 45, text, 10);
    panel(228, 62, 52, 15, bg, accent2);
    label("2*x", 242, 69, accent2, 9);
    panel(324, 62, 56, 15, bg, ok);
    label("cos(x)", 332, 69, ok, 9);
    pane(212, 90, 182, 76, "INTERVAL B&B");
    const pulse = Math.round(3 * Math.sin(t * 2));
    panel(224, 122, 158, 36, bg, border);
    panel(232, 126, 86, 28, accent2 + "1c", accent2);
    panel(324, 126, 52, 28, fault + "1a", fault);
    panel(244, 131, 46, 18, ok + "24", ok);
    panel(256 + pulse, 135, 18, 10, accent + "40", accent);
    label("MIN", 296, 141, accent, 8);
  } else if (id === "quantum_sim") {
    pane(6, 8, 240, 158, "4-QUBIT CIRCUIT");
    for (let q = 0; q < 4; q++) {
      const y = 52 + q * 28;
      label("q" + q, 14, y, muted, 9);
      path([[32, y], [234, y]], border, 1.3);
    }
    const gates = [[48, 0, "H", accent2], [48, 2, "H", accent2], [116, 1, "Rz", ok], [174, 3, "T", accent]];
    for (const [x, q, nm, ink] of gates) {
      const y = 52 + q * 28;
      panel(x, y - 9, 24, 18, surface, ink);
      label(nm, x + (nm.length > 1 ? 5 : 8), y, ink, 9);
    }
    for (const [cx, q1, q2, ink] of [[92, 0, 1, accent], [154, 1, 2, accent2], [208, 2, 3, ok]]) {
      const y1 = 52 + q1 * 28, y2 = 52 + q2 * 28;
      path([[cx, y1], [cx, y2]], ink, 1.6);
      ctx.beginPath(); ctx.arc(cx, y1, 3.5, 0, TAU); ctx.fillStyle = ink; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, y2, 6, 0, TAU); ctx.strokeStyle = ink; ctx.stroke();
      path([[cx - 6, y2], [cx + 6, y2]], ink, 1.2);
    }
    const scan = 36 + ((t * 40) % 196);
    rect(scan, 40, 1.5, 112, accent);
    pane(254, 8, 140, 158, "BLOCH SPHERE");
    const bx = 324, by = 98, br = 42;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.strokeStyle = border; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx, by, br, 13, 0, 0, TAU); ctx.strokeStyle = muted; ctx.stroke();
    path([[bx, by - br - 4], [bx, by + br + 4]], border, 1);
    const theta = 0.7 + 0.5 * Math.sin(t * 0.9), phi = t * 1.4;
    const px = bx + br * Math.sin(theta) * Math.cos(phi);
    const py = by - br * Math.cos(theta) + 8 * Math.sin(theta) * Math.sin(phi);
    path([[bx, by], [px, py]], accent, 2);
    ctx.beginPath(); ctx.arc(px, py, 4, 0, TAU); ctx.fillStyle = ok; ctx.fill();
    label("|0>", bx - 7, 48, muted, 9);
    label("|1>", bx - 7, 152, muted, 9);
  } else if (id === "glyphfit") {
    pane(6, 8, 126, 158, "6D SHAPE CELL");
    for (let r = 0; r < 3; r++) for (let col = 0; col < 2; col++) {
      const v = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.5 + r * 1.1 + col * 2.1));
      const ink = v > 0.7 ? accent : (v > 0.45 ? accent2 : ok);
      panel(20 + col * 48, 42 + r * 30, 42, 24, bg, border);
      rect(22 + col * 48, 44 + r * 30, Math.round(38 * v), 20, ink + "88");
    }
    label("2x3 SEXTANT", 24, 152, muted, 9);
    pane(140, 8, 154, 158, "SEXTANT TORUS");
    const cx = 217, cy = 100;
    const ca = Math.cos(t * 0.9), sa = Math.sin(t * 0.9);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 10; j++) {
      const u = (i / 16) * TAU, v = (j / 10) * TAU;
      const rr = 34 + 14 * Math.cos(v);
      const x0 = rr * Math.cos(u), y0 = rr * Math.sin(u), z0 = 14 * Math.sin(v);
      const y1 = y0 * ca - z0 * sa, z1 = y0 * sa + z0 * ca;
      const sx = cx + x0 * 1.15, sy = cy + y1 * 0.78;
      const lit = (z1 + 26) / 52;
      if (lit > 0.2) {
        const ink = lit > 0.76 ? text : (lit > 0.56 ? accent : (lit > 0.38 ? accent2 : muted));
        rect(Math.round(sx / 4) * 4, Math.round(sy / 4) * 4, 3, 3, ink);
      }
    }
    pane(302, 8, 92, 158, "STABILITY");
    [["LCK", 0.92, ok], ["FIT", 0.78, accent2], ["HYS", 0.64, accent]].forEach(([nm, base, ink], i) => {
      const x = 312 + i * 26;
      const h = Math.round(84 * (base + 0.06 * Math.sin(t * 2 + i)));
      rect(x + 4, 46, 12, 88, bg);
      rect(x + 4, 134 - h, 12, h, ink);
      label(nm, x + 2, 150, muted, 8);
    });
  } else if (id === "edge_ml") {
    pane(6, 8, 192, 78, "Q8 / Q4 WEIGHTS");
    const act = Math.floor(t * 2.5) % 8;
    for (let r = 0; r < 4; r++) for (let col = 0; col < 8; col++) {
      const w = Math.sin(r * 1.3 + col * 0.9 + t * 0.5);
      const ink = col === act ? accent : (w > 0.2 ? accent2 : (w < -0.2 ? ok : border));
      rect(16 + col * 21, 40 + r * 10, 18, 8, ink);
    }
    pane(6, 92, 192, 74, "80-BIN MEL");
    for (let col = 0; col < 18; col++) for (let r = 0; r < 5; r++) {
      const e = 0.5 + 0.5 * Math.sin(col * 0.55 - t * 2 + r * 0.9);
      const ink = e > 0.78 ? text : (e > 0.55 ? accent : (e > 0.3 ? accent2 : ok + "55"));
      rect(16 + col * 9.6, 124 + r * 7, 8, 5.5, ink);
    }
    pane(206, 8, 188, 158, "GQA CAUSAL MASK");
    const step = Math.floor(t * 1.8) % 8;
    for (let r = 0; r < 8; r++) for (let col = 0; col < 8; col++) {
      const x = 236 + col * 18, y = 42 + r * 14;
      if (col > r) {
        rect(x, y, 15, 11, bg);
      } else {
        const att = Math.exp(-Math.abs(r - col) * 0.45);
        const ink = r === step ? accent : (att > 0.65 ? ok : (att > 0.38 ? accent2 : muted));
        rect(x, y, 15, 11, ink);
      }
    }
    for (let g = 0; g < 4; g++) {
      path([[228, 44 + g * 28], [222, 44 + g * 28], [222, 66 + g * 28], [228, 66 + g * 28]], g % 2 ? accent2 : ok, 1.4);
    }
  } else if (id === "cad_geom") {
    pane(6, 8, 144, 158, "GEODESIC MESH");
    const cx = 78, cy = 98, rad = 42;
    const verts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t * 0.55;
      verts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.72]);
      verts.push([cx + Math.cos(a + 0.52) * rad * 0.52, cy + Math.sin(a + 0.52) * rad * 0.38]);
    }
    for (let i = 0; i < 6; i++) {
      const o1 = verts[i * 2], in1 = verts[i * 2 + 1], o2 = verts[((i + 1) % 6) * 2], in2 = verts[((i + 1) % 6) * 2 + 1];
      path([o1, o2], accent2, 1.2);
      path([in1, in2], ok, 1.2);
      path([o1, in1], muted, 1);
      path([o2, in1], border, 1);
    }
    path([verts[0], verts[2], verts[1], verts[0]], accent, 1.8);
    for (const [x, y] of verts) rect(x - 2, y - 2, 4, 4, text);
    pane(158, 8, 236, 76, "VORONOI / DELAUNAY");
    const sites = [
      [188, 52 + 3 * Math.sin(t)], [248, 44], [312, 50 + 3 * Math.cos(t)],
      [366, 56], [218, 72], [282, 70], [344, 74]
    ];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [4, 5], [5, 6]]) {
      path([sites[a], sites[b]], accent2, 1);
    }
    path([[216, 40], [234, 58], [268, 56], [298, 42]], ok, 1.4);
    path([[234, 58], [250, 78]], ok, 1.4);
    path([[268, 56], [318, 66], [354, 42]], ok, 1.4);
    for (const [x, y] of sites) rect(x - 2.5, y - 2.5, 5, 5, accent);
    pane(158, 90, 236, 76, "RATIONAL NURBS");
    const cp = [[172, 152], [218, 122], [284, 156], [340, 122], [380, 146]];
    path(cp, muted, 1);
    const nb = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32, m = 1 - u;
      const x = m**4*cp[0][0] + 4*m**3*u*cp[1][0] + 6*m**2*u**2*cp[2][0] + 4*m*u**3*cp[3][0] + u**4*cp[4][0];
      const y = m**4*cp[0][1] + 4*m**3*u*cp[1][1] + 6*m**2*u**2*cp[2][1] + 4*m*u**3*cp[3][1] + u**4*cp[4][1];
      nb.push([x, y]);
    }
    path(nb, accent, 2);
    for (const [x, y] of cp) rect(x - 2, y - 2, 4, 4, text);
    const ni = Math.floor(((t * 14) % 32));
    rect(nb[ni][0] - 3, nb[ni][1] - 3, 6, 6, ok);
  } else if (id === "compiler_ssa") {
    pane(6, 8, 188, 158, "CFG / SSA PHI");
    const br = Math.floor(t * 0.9) % 2;
    panel(68, 40, 62, 18, bg, ok); label("ENTRY", 82, 49, ok, 9);
    panel(16, 78, 66, 20, br === 0 ? accent + "24" : bg, br === 0 ? accent : accent2);
    label("v1 = add", 24, 88, text, 9);
    panel(116, 78, 68, 20, br === 1 ? accent + "24" : bg, br === 1 ? accent : accent2);
    label("v2 = sub", 124, 88, text, 9);
    panel(48, 122, 102, 22, bg, accent);
    label("phi(v1, v2)", 64, 133, accent, 9);
    path([[86, 58], [48, 78]], br === 0 ? accent : accent2, 1.5);
    path([[112, 58], [150, 78]], br === 1 ? accent : accent2, 1.5);
    path([[48, 98], [86, 122]], br === 0 ? accent : ok, 1.5);
    path([[150, 98], [112, 122]], br === 1 ? accent : ok, 1.5);
    path([[150, 133], [186, 133], [186, 49], [130, 49]], fault, 1.2);
    pane(202, 8, 192, 158, "LINEAR SCAN REG");
    const regs = [
      ["r0", 12, 86, accent], ["r1", 28, 114, accent2], ["r2", 46, 68, ok],
      ["r3", 84, 62, accent2], ["r4", 18, 124, ok], ["sp", 60, 78, fault]
    ];
    regs.forEach(([nm, s, w, ink], i) => {
      const y = 44 + i * 19;
      label(nm, 210, y + 4, muted, 9);
      rect(232, y, 152, 9, bg);
      rect(232 + s, y + 1, w, 7, ink);
    });
    const cur = 232 + ((t * 36) % 152);
    rect(cur, 40, 1.5, 116, text);
  } else if (id === "vision_cv") {
    pane(6, 8, 214, 158, "CANNY / HARRIS / H");
    const contourPts = [[24, 134], [38, 66], [94, 48], [132, 62], [118, 132], [24, 134]];
    path(contourPts, accent2, 1.4);
    const quad = [[86, 58], [198, 48], [184, 146], [96, 134], [86, 58]];
    path(quad, ok, 1.6);
    for (let i = 0; i < 4; i++) {
      path([contourPts[i], quad[i]], muted + "88", 1);
      const [hx, hy] = quad[i];
      const pulse = i === Math.floor(t * 2) % 4 ? fault : accent;
      path([[hx - 5, hy], [hx + 5, hy]], pulse, 1.5);
      path([[hx, hy - 5], [hx, hy + 5]], pulse, 1.5);
    }
    label("RANSAC H · 4/4 INL", 18, 154, muted, 9);
    pane(228, 8, 166, 158, "HDR TONE CURVE");
    for (let i = 0; i < 16; i++) {
      const h = 10 + Math.round(42 * Math.exp(-Math.pow((i - 7) / 4.2, 2)));
      rect(238 + i * 9, 148 - h, 7, h, border);
    }
    path([[238, 148], [382, 46]], muted, 1);
    const aces = [], agx = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      aces.push([238 + u * 144, 148 - (u * (2.51 * u + 0.03) / (u * (2.43 * u + 0.59) + 0.14)) * 100]);
      agx.push([238 + u * 144, 148 - Math.tanh(u * 1.9) * 100]);
    }
    path(aces, accent, 1.8);
    path(agx, accent2, 1.4);
    const ki = Math.round(12 + 7 * Math.sin(t * 1.1));
    rect(aces[ki][0] - 3, aces[ki][1] - 3, 6, 6, ok);
  } else if (id === "db_engine") {
    pane(6, 8, 186, 158, "SYSTEM-R DP PLAN");
    path([[96, 56], [56, 76]], accent, 1.5);
    path([[96, 56], [142, 76]], ok, 1.5);
    path([[56, 92], [32, 108]], accent2, 1.4);
    path([[56, 92], [84, 108]], accent2, 1.4);
    panel(78, 40, 36, 16, accent + "26", accent); label("HJ", 90, 48, text, 9);
    panel(38, 76, 36, 16, bg, accent2); label("NLJ", 46, 84, accent2, 9);
    for (const [x, y, nm, ink] of [[18, 108, "A", ok], [70, 108, "B", ok], [128, 76, "C", ok]]) {
      panel(x, y, 28, 15, bg, ink); label(nm, x + 11, y + 7, ink, 9);
    }
    label("DP", 14, 138, ok, 9);
    rect(46, 134, 44 + Math.round(6 * Math.sin(t)), 8, ok);
    label("NAIVE", 14, 152, fault, 9);
    rect(46, 148, 134, 8, fault);
    pane(200, 8, 194, 76, "MVCC / SSI CYCLE");
    const tx = [[230, 56, "T1", ok], [296, 44, "T2", accent], [358, 60, "T3", fault]];
    path([[244, 56], [284, 48]], ok, 1.5);
    path([[310, 50], [346, 58]], fault, 1.6);
    path([[346, 64], [244, 62]], fault, 1.6);
    for (const [x, y, nm, ink] of tx) {
      panel(x - 14, y - 9, 28, 18, ink + "24", ink);
      label(nm, x - 6, y, text, 9);
    }
    pane(200, 90, 194, 76, "1024-ROW MASK");
    const lane = Math.floor(t * 6) % 16;
    for (let r = 0; r < 2; r++) for (let col = 0; col < 16; col++) {
      const bit = ((col * 5 + r * 3) % 3) !== 0;
      const ink = col === lane ? accent : (bit ? (r ? accent2 : ok) : border);
      rect(210 + col * 11, 126 + r * 14, 9, 10, ink);
    }
    label("SIMD BITMASK · 68%", 210, 158, muted, 9);
  } else if (id === "codec_lab") {
    pane(6, 8, 224, 76, "LZ77 MATCH ARCS");
    const win = Math.floor(t * 2.5) % 12;
    for (let i = 0; i < 16; i++) {
      const ink = i >= win && i < win + 4 ? accent : (i % 4 === 0 ? accent2 : border);
      rect(14 + i * 13, 64, 11, 12, ink);
    }
    for (const [a, b, h, ink] of [[2, 8, 18, ok], [5, 13, 24, accent2], [9, 14, 14, accent]]) {
      const x1 = 19 + a * 13, x2 = 19 + b * 13;
      ctx.beginPath();
      ctx.ellipse((x1 + x2) / 2, 64, (x2 - x1) / 2, h, 0, Math.PI, TAU);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    pane(6, 90, 224, 76, "rANS / SHANNON");
    const bars = [["RAW", 164, muted], ["LZ77", 114, accent2], ["rANS", 78, ok], ["H(X)", 72, accent]];
    bars.forEach(([nm, w, ink], i) => {
      const y = 122 + i * 10;
      label(nm, 14, y + 3, i === 3 ? accent : muted, 8);
      rect(52, y, w + (i === 2 ? Math.round(4 * Math.sin(t * 1.6)) : 0), 6, ink);
    });
    pane(238, 8, 156, 158, "3-LVL WAVELET");
    const wx = 250, wy = 42, ws = 112;
    panel(wx, wy, ws, ws, bg, border);
    const e1 = 0.55 + 0.35 * Math.sin(t * 1.4);
    rect(wx + 2, wy + 2, 12, 12, accent);
    rect(wx + 16, wy + 2, 12, 12, accent2);
    rect(wx + 2, wy + 16, 12, 12, ok);
    rect(wx + 16, wy + 16, 12, 12, muted);
    rect(wx + 30, wy + 2, 26, 26, accent2 + "88");
    rect(wx + 2, wy + 30, 26, 26, ok + "88");
    rect(wx + 30, wy + 30, 26, 26, border);
    rect(wx + 58, wy + 2, 52, 52, accent2 + (e1 > 0.6 ? "55" : "33"));
    rect(wx + 2, wy + 58, 52, 52, ok + (e1 <= 0.6 ? "55" : "33"));
    rect(wx + 58, wy + 58, 52, 52, accent + "22");
    path([[wx + 56, wy], [wx + 56, wy + ws]], text, 1);
    path([[wx, wy + 56], [wx + ws, wy + 56]], text, 1);
    path([[wx + 28, wy], [wx + 28, wy + 56]], muted, 1);
    path([[wx, wy + 28], [wx + 56, wy + 28]], muted, 1);
    label("MALLAT DWT · L3", 252, 160, muted, 8);
  } else if (id === "sparse_pde") {
    pane(6, 8, 122, 158, "RCM SPY · 15.6x");
    const sx = 16, sy = 38, ss = 102;
    rect(sx, sy, ss, ss, bg);
    for (let i = 0; i < 24; i++) {
      const u = i / 23;
      const d = sx + 4 + u * (ss - 8);
      const y = sy + 4 + u * (ss - 8);
      rect(d - 1, y - 1, 3, 3, text);
      if (i > 0) rect(d - 5, y - 1, 2, 2, ok);
      if (i < 23) rect(d + 3, y - 1, 2, 2, ok);
      if (i > 2) rect(d - 9, y - 1, 2, 2, accent2 + "cc");
      if (i < 21) rect(d + 7, y - 1, 2, 2, accent2 + "cc");
    }
    const scanY = sy + 4 + ((t * 28) % (ss - 8));
    rect(sx + 2, scanY, ss - 4, 1.5, accent);
    label("BW 249 -> 16", 16, 154, muted, 8);
    pane(136, 8, 130, 76, "KRYLOV · 1e-12");
    const cg = [], pcg = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      cg.push([146 + u * 108, 36 + u * 24 + 2 * Math.sin(u * 8 + t)]);
      pcg.push([146 + u * 108, 36 + Math.min(1, u * 3.2) * 38]);
    }
    path(cg, fault, 1.3);
    path(pcg, ok, 1.8);
    label("IC0-PCG 6.2x · GMRES", 146, 74, muted, 8);
    pane(136, 92, 130, 74, "V-CYCLE · 235x");
    const vp = [[148, 122], [174, 136], [201, 152], [228, 136], [254, 122]];
    path(vp, accent2, 1.6);
    const active = Math.floor(t * 2.5) % vp.length;
    vp.forEach(([vx, vy], idx) => rect(vx - 3, vy - 3, 6, 6, idx === active ? accent : (idx === 2 ? ok : text)));
    label("FMG O(h^2) · 0 ALLOC", 146, 158, muted, 8);
    pane(274, 8, 120, 158, "FIEDLER · e^-tL");
    const c1 = [[298, 56], [314, 44], [322, 70], [294, 78]];
    const c2 = [[354, 52], [374, 62], [368, 86], [348, 78]];
    for (const [x1, y1] of c1) for (const [x2, y2] of c1) path([[x1, y1], [x2, y2]], border, 0.8);
    for (const [x1, y1] of c2) for (const [x2, y2] of c2) path([[x1, y1], [x2, y2]], border, 0.8);
    path([c1[2], c2[3]], accent, 1.8);
    for (const [x, y] of c1) rect(x - 3, y - 3, 6, 6, accent);
    for (const [x, y] of c2) rect(x - 3, y - 3, 6, 6, accent2);
    for (let k = 0; k < 10; k++) {
      const heat = 0.25 + 0.65 * Math.exp(-0.22 * (k + 1) * (0.6 + 0.4 * Math.sin(t * 1.4)));
      rect(284 + k * 10, 146 - heat * 36, 7, heat * 36, k < 5 ? accent : accent2);
    }
    label("CHEEGER · 100% PUR", 284, 156, muted, 8);
  } else if (id === "bayes_causal") {
    pane(6, 8, 126, 76, "UKF / PF / RTS");
    const tr = [], rts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      tr.push([16 + u * 104, 54 - 14 * Math.sin(u * 4.5 + t * 0.9)]);
      rts.push([16 + u * 104, 54 - 13 * Math.sin(u * 4.5 + t * 0.9) + 2.5 * Math.cos(u * 12)]);
    }
    path(tr, muted, 1.1);
    path(rts, ok, 1.7);
    for (let k = 0; k < 8; k++) {
      const px = 22 + k * 13 + 3 * Math.sin(t * 2 + k);
      const py = 54 - 14 * Math.sin((k / 7) * 4.5 + t * 0.9) + (k % 2 ? 7 : -7);
      rect(px, py, 2.5, 2.5, accent);
    }
    label("RTS 2.2x · BIMODAL", 16, 74, muted, 8);
    pane(6, 92, 126, 74, "BOCPD / PELT");
    const sig = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const lvl = u < 0.42 ? 142 : (u < 0.72 ? 124 : 136);
      sig.push([16 + u * 104, lvl + 3 * Math.sin(i * 1.9 + t)]);
    }
    path(sig, accent2, 1.5);
    rect(60, 114, 1.5, 38, accent);
    rect(91, 114, 1.5, 38, accent);
    label("EXACT DP · 93% CONF", 16, 158, muted, 8);
    pane(140, 8, 126, 158, "HMC / NUTS · R<1.05");
    const ban = [];
    for (let i = 0; i <= 28; i++) {
      const s = (i / 28) * 2 - 1;
      ban.push([203 + s * 44, 62 + 34 * s * s + 5 * Math.sin(t + s * 3)]);
    }
    path(ban, accent2, 1.4);
    for (let i = 0; i < 16; i++) {
      const s = Math.sin(i * 1.7 + t * 0.8) * 0.85;
      const qx = 203 + s * 44 + 4 * Math.cos(i * 3.1);
      const qy = 62 + 34 * s * s + 6 * Math.sin(i * 2.3);
      rect(qx - 2, qy - 2, 4, 4, i % 3 === 0 ? accent : ok);
    }
    label("LEAPFROG |dH|<1e-3", 150, 156, muted, 8);
    pane(274, 8, 120, 158, "PEARL do(X) · AIPW");
    const nx = 294, ny = 76, mx = 334, my = 52, yx = 374, yy = 76, zx = 334, zy = 98;
    path([[zx, zy], [nx, ny]], fault, 1.3);
    path([[zx, zy], [yx, yy]], fault, 1.3);
    path([[nx, ny], [mx, my], [yx, yy]], ok, 1.6);
    for (const [px, py, col] of [[nx, ny, accent], [mx, my, accent2], [yx, yy, ok], [zx, zy, fault]]) {
      rect(px - 6, py - 6, 12, 12, col);
    }
    rect(286, 126, 26, 10, fault);
    rect(322, 126, 56, 10, ok);
    label("NAIVE -0.18 | AIPW +0.20", 282, 156, muted, 8);
  } else if (id === "sim_reliability") {
    pane(6, 8, 126, 76, "DES FEL · M/M/3");
    for (let k = 0; k < 12; k++) {
      const ex = 16 + ((k * 19 + t * 24) % 104);
      const ey = 28 + (k % 3) * 11;
      rect(ex, ey, 5, 4, k % 2 === 0 ? accent2 : ok);
    }
    const qline = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      qline.push([16 + u * 104, 68 - 10 * Math.abs(Math.sin(u * 5.2 + t * 1.1))]);
    }
    path(qline, accent, 1.5);
    label("L=λW · 0 ALLOCS", 16, 77, muted, 8);
    pane(6, 92, 126, 74, "JACKSON / MVA");
    const mva = [], aba = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      mva.push([16 + u * 104, 152 - 32 * (1 - Math.exp(-3.1 * u))]);
      aba.push([16 + u * 104, Math.max(118, 152 - 58 * u)]);
    }
    path(aba, accent2, 1.0);
    path(mva, ok, 1.7);
    const kn = 0.55 + 0.15 * Math.sin(t * 0.9);
    rect(14 + kn * 104, 150 - 32 * (1 - Math.exp(-3.1 * kn)), 5, 5, accent);
    label("X(N) · BJB EXACT", 16, 158, muted, 8);
    pane(140, 8, 126, 158, "GSPN · CTMC πQ=0");
    const p0 = [164, 52], p1 = [204, 52], p2 = [244, 52], pf = [204, 90];
    path([p0, p1, p2], ok, 1.3);
    path([p2, pf], fault, 1.1);
    path([pf, p0], accent2, 1.1);
    for (const [px, py, col] of [[p0[0], p0[1], accent2], [p1[0], p1[1], accent], [p2[0], p2[1], ok], [pf[0], pf[1], fault]]) {
      rect(px - 6, py - 6, 12, 12, col);
    }
    const tok = Math.floor(t * 2.2) % 3;
    const tp = [p0, p1, p2][tok];
    rect(tp[0] - 2, tp[1] - 2, 4, 4, "#ffffff");
    const pis = [42.9, 26.5, 17.4, 11.3, 1.9];
    for (let k = 0; k < pis.length; k++) {
      const bh = (pis[k] / 45) * 38;
      rect(152 + k * 21, 146 - bh, 14, bh, k === 0 ? accent : (k < 3 ? ok : accent2));
    }
    label("6 TANG · 2/2 P-INV", 150, 156, muted, 8);
    pane(274, 8, 120, 158, "FTA MCS · WEIBULL");
    const top = [334, 34];
    const mcs = [[294, 68], [334, 68], [374, 68]];
    const act = Math.floor(t * 1.1) % 3;
    for (let k = 0; k < 3; k++) {
      path([top, mcs[k]], k === act ? accent : border, k === act ? 1.7 : 1.0);
      rect(mcs[k][0] - 8, mcs[k][1] - 5, 16, 10, k === act ? accent : ok);
    }
    rect(top[0] - 12, top[1] - 6, 24, 12, fault);
    const wr = [], wh = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      wr.push([286 + u * 96, 104 + 42 * (1 - Math.exp(-Math.pow(u * 1.4, 2.2)))]);
      wh.push([286 + u * 96, 146 - 36 * Math.pow(u, 1.2)]);
    }
    path(wr, ok, 1.5);
    path(wh, accent, 1.5);
    label("P=0.0196 · A=99.89%", 280, 156, muted, 8);
  } else if (id === "channel_code") {
    pane(6, 8, 126, 76, "QC-LDPC TANNER BP");
    for (let i = 0; i < 6; i++) {
      const vx = 18 + i * 20;
      const cx = 28 + (i % 4) * 28;
      path([[vx, 32], [cx, 60]], i % 2 === 0 ? accent : accent2, 1.0);
      path([[vx, 32], [28 + ((i + 1) % 4) * 28, 60]], border, 0.8);
      rect(vx - 3, 29, 6, 6, i === Math.floor(t * 2) % 6 ? accent : ok);
    }
    for (let j = 0; j < 4; j++) rect(24 + j * 28, 56, 8, 8, accent2);
    label("LAYER 4 IT · Hx=0", 16, 77, muted, 8);
    pane(6, 92, 126, 74, "POLAR CA-SCL L=8");
    const pz = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const z = 1 / (1 + Math.exp(-(u - 0.5) * 14));
      pz.push([16 + u * 104, 150 - z * 34]);
    }
    path(pz, ok, 1.7);
    rect(68, 114, 1.5, 38, accent);
    label("N=256 · CRC-11 PASS", 16, 158, muted, 8);
    pane(140, 8, 126, 158, "TURBO EXIT · BCJR");
    const c1 = [], c2 = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      c1.push([154 + u * 98, 144 - Math.pow(u, 0.42) * 102]);
      c2.push([154 + Math.pow(u, 0.42) * 98, 144 - u * 102]);
    }
    path(c1, accent2, 1.4);
    path(c2, ok, 1.4);
    const stair = [[154, 144], [154, 98], [194, 98], [194, 58], [238, 58], [238, 42], [252, 42]];
    const stepN = Math.max(2, 2 + (Math.floor(t * 1.8) % (stair.length - 1)));
    path(stair.slice(0, stepN), accent, 1.6);
    label("LOG-MAP · I_E=1.000", 150, 156, muted, 8);
    pane(274, 8, 120, 158, "FOUNTAIN GF(2) LT");
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 8; c++) {
        const bit = ((r * 5 + c * 3 + Math.floor(t)) % 5) === 0 || (r === c);
        if (bit) rect(286 + c * 12, 32 + r * 12, 8, 8, r < 2 ? accent2 : (c >= 6 ? accent : ok));
      }
    }
    const rip = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      rip.push([286 + u * 96, 146 - 20 * Math.abs(Math.sin(u * 4.2 + t * 0.7)) * (1 - 0.5 * u)]);
    }
    path(rip, ok, 1.5);
    label("42% DROP · +0% OH", 282, 156, muted, 8);
  } else if (id === "manifold_opt") {
    // PostIndustrial 2D Optimization Instrument: QP level-sets + Mehrotra central path + Gomory cuts
    panel(18, 22, 212, 124, surface, border);
    panel(242, 22, 140, 124, surface, border);
    // 2D quadratic level-set contours (left well)
    ctx.strokeStyle = border; ctx.lineWidth = 1;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.ellipse(128, 86, r * 22, r * 14, -0.32, 0, TAU);
      ctx.stroke();
    }
    // Inequality constraint half-plane walls
    path([[34, 132], [216, 46]], accent2, 1.3);
    path([[46, 36], [194, 134]], muted, 1.1);
    // Mehrotra central path converging to KKT optimum
    const cp = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      cp.push([54 + u * 86 + Math.sin(u * Math.PI) * 14, 122 - u * 48 - Math.sin(u * Math.PI + t * 0.7) * 6]);
    }
    path(cp, accent, 2.0);
    rect(137, 71, 6, 6, accent);
    // Right well: Integer lattice + Gomory cut hyperplane
    for (let gx = 0; gx < 5; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const px = 262 + gx * 24, py = 44 + gy * 24;
        rect(px - 2, py - 2, 4, 4, (gx === 3 && gy === 1) ? ok : muted);
      }
    }
    path([[254, 108], [364, 42]], accent, 1.6);
    path([[258, 120], [312, 36], [366, 98], [258, 120]], accent2, 1.2);
    label("IPM QP · LORENTZ CONE · GOMORY MILP · FLOW", 58, 162, muted, 8);
  } else if (id === "kinetic_board") {
    const chars = "BLOODMAGIC09";
    const flip = Math.floor(t * 3.2) % 12;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 12; c++) {
        const x = 18 + c * 22, y = 26 + r * 36;
        const active = r === 1 && c === flip;
        panel(x, y, 18, 28, active ? accent + "28" : surface, active ? accent : border);
        rect(x + 1, y + 13, 16, 1.5, bg);
        label(chars[(c + r * 4) % 12], x + 5.5, y + 14, active ? accent : text, 10);
      }
    }
    // 6-tube glowing Nixie depth array on right
    for (let n = 0; n < 3; n++) {
      const nx = 294 + n * 30;
      panel(nx, 30, 24, 96, surface, accent + "66");
      label(String((Math.floor(t * 2) + n * 3) % 10), nx + 7, 78, accent, 16);
    }
    label("144-DRUM SOLARI · VFD · NIXIE DEPTH", 66, 160, muted, 8);
  } else if (id === "patch_bay") {
    const jacks = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
      const x = 36 + c * 42, y = 38 + r * 42;
      jacks.push([x, y]);
      ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fillStyle = surface; ctx.fill();
      ctx.strokeStyle = border; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fillStyle = bg; ctx.fill();
    }
    const cables = [[0, 14, accent], [2, 16, accent2], [7, 17, ok], [5, 10, fault]];
    for (const [a, b, col] of cables) {
      const [x1, y1] = jacks[a], [x2, y2] = jacks[b];
      const sag = 26 + 7 * Math.sin(t * 1.8 + a);
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.stroke();
    }
    // Live synth scope right
    const osc = [];
    for (let i = 0; i <= 28; i++) osc.push([286 + i * 3.4, 84 + Math.sin(i * 0.55 + t * 4.2) * 26 * Math.cos(i * 0.14)]);
    path(osc, ok, 1.8);
    label("VERLET CATENARY · MODULAR SYNTH MATRIX", 64, 160, muted, 8);
  } else if (id === "lidar_scan") {
    const cx = 198, cy = 88;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath(); ctx.arc(cx, cy, r * 22, 0, TAU);
      ctx.strokeStyle = "rgba(156, 203, 219, 0.25)"; ctx.lineWidth = 1; ctx.stroke();
    }
    const ang = (t * 1.4) % TAU;
    path([[cx, cy], [cx + Math.cos(ang) * 92, cy + Math.sin(ang) * 92]], ok, 2.0);
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * TAU;
      const rad = 28 + 52 * Math.abs(Math.sin(i * 1.7)) + 8 * Math.cos(i * 3.1);
      const da = ((ang - a) % TAU + TAU) % TAU;
      const fade = Math.max(0.15, 1 - da / 3.4);
      ctx.fillStyle = da < 0.7 ? ok : `rgba(156, 203, 219, ${fade.toFixed(2)})`;
      ctx.fillRect(cx + Math.cos(a) * rad - 2, cy + Math.sin(a) * rad - 2, 3.5, 3.5);
    }
    label("VOLUMETRIC LIDAR · ACOUSTIC PING DECAY", 68, 162, muted, 8);
  } else if (id === "chart_studio") {
    // Streaming spline + EMA + OHLCV candles + heatmap strip
    const sp = [], ema = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32, x = 18 + u * 214;
      const y = 66 - 24 * Math.sin(u * 5.2 + t * 1.2) - 10 * Math.cos(u * 11);
      sp.push([x, y]); ema.push([x, y + 7 * Math.sin(u * 3 + t * 0.8)]);
    }
    path(sp, accent2, 1.8); path(ema, accent, 1.4);
    for (let c = 0; c < 12; c++) {
      const x = 250 + c * 11, up = (c * 5 + Math.floor(t)) % 3 !== 0;
      const h = 14 + ((c * 13) % 34), y = 84 - h / 2 + Math.sin(c + t) * 10;
      rect(x + 3, y - 8, 1.5, h + 16, up ? ok : fault);
      rect(x, y, 7, h, up ? ok : fault);
    }
    for (let c = 0; c < 24; c++) {
      const v = 0.5 + 0.5 * Math.sin(c * 0.45 + t * 1.5);
      rect(18 + c * 15.2, 126, 13, 18, v > 0.65 ? accent : (v > 0.35 ? accent2 + "99" : surface));
    }
    label("256-PT EMA · OHLCV CANDLES · HEATMAP", 72, 160, muted, 8);
  } else if (id === "code_canvas") {
    const tokens = [
      [18, 36, accent, 54, accent2, 72, text],
      [28, 44, ok, 62, text, 42, muted],
      [28, 30, accent, 84, accent2, 48, ok],
      [18, 66, text, 52, accent, 64, accent2],
      [28, 50, ok, 44, fault, 74, text],
      [18, 40, accent2, 88, text, 38, muted]
    ];
    tokens.forEach(([x, w1, c1, w2, c2, w3, c3], i) => {
      const y = 24 + i * 20;
      label(String(10420 + i), 12, y + 4, muted, 7);
      rect(x + 36, y, w1, 6, c1);
      rect(x + 42 + w1, y, w2, 6, c2);
      rect(x + 48 + w1 + w2, y, w3, 6, c3);
    });
    const caretY = 24 + (Math.floor(t * 2) % 6) * 20;
    rect(188, caretY - 2, 2, 11, accent);
    // 100K virtualized minimap right
    panel(336, 18, 46, 124, surface, border);
    for (let m = 0; m < 24; m++) rect(342, 24 + m * 4.8, 12 + ((m * 11) % 24), 2, m % 5 === 0 ? accent2 : muted);
    const thumbY = 24 + ((t * 18) % 86);
    rect(338, thumbY, 42, 22, accent + "33");
    label("100K O(1) CODE CANVAS · MINIMAP SCRUB", 68, 160, muted, 8);
  } else if (id === "datagrid_studio") {
    rect(16, 20, 368, 16, surface);
    label("NODE ID", 24, 28, accent, 8); label("CPU LOAD", 118, 28, muted, 8);
    label("LATENCY SPARK", 224, 28, muted, 8); label("MEM", 342, 28, muted, 8);
    for (let r = 0; r < 6; r++) {
      const y = 42 + r * 18;
      rect(16, y - 2, 368, 15, r === Math.floor(t * 1.5) % 6 ? accent + "18" : (r % 2 ? surface : bg));
      label(`node-0${r + 1}`, 24, y + 5, text, 8);
      const cpu = 24 + ((r * 19 + Math.round(14 * Math.sin(t + r))) % 64);
      rect(118, y + 2, 74, 6, border);
      rect(118, y + 2, cpu, 6, cpu > 64 ? fault : (cpu > 46 ? accent : ok));
      const sp = [];
      for (let i = 0; i < 12; i++) sp.push([224 + i * 8, y + 7 - Math.sin(i * 0.9 + r + t * 2) * 4]);
      path(sp, accent2, 1.3);
      label(`${42 + r * 7}%`, 342, y + 5, muted, 8);
    }
    label("100K VIRTUAL GRID · TREE-TABLE · SPARK", 66, 160, muted, 8);
  } else if (id === "vector_studio") {
    const outer = [[78, 34], [218, 26], [268, 86], [210, 140], [88, 134], [52, 82], [78, 34]];
    const hole = [[134, 66], [192, 64], [198, 102], [138, 104], [134, 66]];
    // Earcut triangulation chords
    const chords = [[outer[0], hole[0]], [outer[1], hole[1]], [outer[2], hole[1]], [outer[2], hole[2]], [outer[3], hole[2]], [outer[4], hole[3]], [outer[5], hole[0]], [outer[5], hole[3]]];
    for (const [a, b] of chords) path([a, b], "rgba(156, 203, 219, 0.38)", 1.0);
    path(outer, accent, 2.0);
    path(hole, ok, 1.8);
    // Animated cubic bezier handle on right
    const bx = 332 + Math.cos(t * 1.4) * 18, by = 60 + Math.sin(t * 1.4) * 18;
    ctx.beginPath(); ctx.moveTo(294, 128); ctx.bezierCurveTo(296, 48, bx, by, 372, 124);
    ctx.strokeStyle = accent2; ctx.lineWidth = 2.0; ctx.stroke();
    path([[372, 124], [bx, by]], muted, 1);
    ctx.beginPath(); ctx.arc(bx, by, 4, 0, TAU); ctx.fillStyle = accent; ctx.fill();
    label("PURE BLOOD PATHS · EARCUT HOLES · BEZIER", 56, 160, muted, 8);
  } else {
    // Newly registered studios can describe their modules before a custom
    // diagram is drawn. Only Run here loads the executable.
    grid();
    const packages = modules.split(" + ").filter(Boolean).slice(0, 4);
    const lines = packages.length ? packages : [id];
    const y = (174 - lines.length*32)/2;
    for (const [i, name] of lines.entries()) {
      panel(64, y+i*32, 272, 28);
      rect(76, y+i*32+11, 6, 6, i ? muted : accent);
      label(name, 93, y+i*32+14);
    }
  }
  ctx.restore();
}
