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
  } else if (id === "signature_showcase") {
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
    node(5,6,"PRISM",accent2,1);
    node(293,109,"VIEWPORT",accent,2);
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
  } else if (id === "canvas_pro") {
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
  } else if (id === "collab_studio") {
    for (const i of [0,1]) {
      const x = 4+224*i;
      pane(x,10,168,154,i ? "PEER  B" : "PEER  A");
      rect(x+21,62,73,47,ok+"35");
      rect(x+64+20*Math.sin(t-.2*i),82,69,58,accent+"88");
    }
    patch(172,87,228,87,accent2);
    rect(173+(t*20)%50,84,6,6,text);
  } else if (id === "map_studio") {
    grid();
    contour(ok, false);
  } else if (id === "interchange_studio") {
    const split=20+7*Math.sin(.94*t);
    const route=[[42,86],[42,70],[51,63],[189,48],[240,45],[263,38],[272,36],[365,29]];
    for(let j=0;j<3;j++)for(let i=0;i<15;i++){
      const x=23+i*23+j*5,y=79+j*9-i*3,h=11+7*((i*7+j*5)%6);
      path([[x,y],[x,y-h],[x+13,y-h-2],[x+13,y-2],[x,y]],border);
      path([[x,y-h],[x-4,y-h-3],[x+9,y-h-5],[x+13,y-h-2]],muted,.62);
      path([[x-4,y-h-3],[x-4,y-3],[x,y]],border);
    }
    for(let i=0;i<4;i++){
      const [x,y]=route[[0,3,5,7][i]];
      path([[x,y],[x,y+split+48]],muted,.75);
    }
    for(let j=0;j<4;j++){
      const pts=route.map(([x,y],i)=>[x,y+split+j*12+(i-3)*((j%2?1:-1)*1.65)]);
      path(pts,j===2?accent:accent2,j===2?2.5:.8);
      const p=(.5-.48*Math.cos(.83*t+j))*7,i=Math.floor(p),f=p-i;
      const x=pts[i][0]*(1-f)+pts[i+1][0]*f,y=pts[i][1]*(1-f)+pts[i+1][1]*f;
      rect(x-6,y-3,12,6,bg);rect(x-4,y-1.7,8,3.4,j===2?text:accent2);
    }
    label("07   /   MIDTOWN",210,159,muted,10);
  } else if (id === "project_studio") {
    grid();
    const yaw=.39+.13*Math.cos(t*.3),gap=4+1.9*Math.sin(t*.68);
    const screen=(x,y,z)=>[203+(x*Math.cos(yaw)+y*Math.sin(yaw))*4.7,118+(x*Math.sin(yaw)-y*Math.cos(yaw))*1.43-3*z];
    function deck(x,y,w,h,z,ink){
      const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
      path(corners.map(p=>screen(...p,z)),ink,.95);
      path(corners.map(p=>screen(...p,z+2.8)),ink,.65);
      for(let i=0;i<4;i++){
        const q=corners[i];
        path([screen(...q,z),screen(...q,z+2.8)],ink,.68);
      }
      for(let a=x+4;a<x+w;a+=4)path([screen(a,y,z),screen(a,y+h,z)],border,.75);
    }
    for(let i=0;i<4;i++){
      const z=gap*i,ink=i===1?text:muted;
      deck(-29,-15,17,30,z,ink);
      deck(12,-15,17,30,z,ink);
      if(i!==2)deck(-12,-5,24,10,z,ink);
    }
    deck(17,5,11,9,4*gap,accent2);
    const pin=screen(23,9,4*gap+3);
    path([pin,[pin[0]+16,pin[1]-18],[384,pin[1]-18]],accent);
    rect(pin[0]-2,pin[1]-2,5,5,accent);
    label("01",362,pin[1]-26,accent,10);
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
