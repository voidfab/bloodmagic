// Lightweight gallery diagrams. These use the active playground theme.
// Real modules are loaded on demand in each card's iframe.
export function drawDiagram(ctx, id, width, height, c, t) {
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
  }
  ctx.restore();
}
