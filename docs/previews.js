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
export function drawDiagram(ctx, id, width, height, c, t, modules = "") {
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
