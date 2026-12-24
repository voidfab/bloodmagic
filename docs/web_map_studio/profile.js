import {heightAt, position, spacing, GRID} from "./survey.js";

export const meters = m => Math.round(m).toLocaleString("en-US") + " m";
export const distance = m => m >= 1000 ? (m/1000).toFixed(2) + " km" :
  m>0 && m<100 ? m.toFixed(2)+" m" : meters(m);

// Integrate ground distance along the line as drawn, with a sample at
// most one display pixel apart. A native sampler can request denser
// spacing. Cap the interactive profile length for very anisotropic grids.
export function sampleLine(grid, [ax,ay], [bx,by], native=null) {
  const n = Math.min(16384,Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/(native?.stride || 1))));
  const dx = (bx-ax)/n, dy = (by-ay)/n;
  const samples = [];
  let length=0, ascent=0, descent=0, high=-Infinity, low=Infinity, missing=0;
  for (let i=0; i<=n; ++i) {
    const x = ax+i*dx, y = ay+i*dy, z = native ? native.sample(x,y) : grid ? heightAt(grid,x,y) : null;
    if (z === null)missing++;
    if (i) {
      const [east,south] = spacing(y-.5*dy);
      length += Math.hypot(dx*east,dy*south);
      if (z!==null && samples[i-1].z!==null) {
        const delta = z - samples[i-1].z;
        ascent += Math.max(0,delta);
        descent += Math.max(0,-delta);
      }
    }
    if(z!==null){high=Math.max(high,z);low=Math.min(low,z);}
    samples.push({x,y,z,d:length});
  }
  // Initial direction of the drawn line, in the tangent plane at A.
  const [east,south]=spacing(ay);
  const bearing=length ? (Math.atan2(dx*east,-dy*south)*180/Math.PI+360)%360 : null;
  return {samples,length,high,low,ascent,descent,missing,bearing};
}

export function csv(profile) {
  const rows = [GRID.unit==="NAVD88"?"distance_m,longitude_deg,latitude_deg,elevation_navd88_m":"distance_m,longitude_deg,latitude_deg,elevation_m"];
  for (const {x,y,z,d} of profile.samples) {
    const [lon,lat] = position(x,y);
    rows.push([d.toFixed(2),lon.toFixed(7),lat.toFixed(7),z===null?"":z.toFixed(2)].join(","));
  }
  return rows.join("\r\n")+"\r\n";
}

// GeoJSON's optional third ordinate is *ellipsoid* height. Keep the
// orthometric value and vertical datum in properties to avoid mixing them.
export function features(profile, pin) {
  const feature = (type,coordinates,properties) => ({
    type:"Feature", geometry:{type,coordinates}, properties,
  });
  const list = [feature("Point",position(pin.x,pin.y),{
    name:"Survey point", elevation_m:pin.z, vertical_datum:GRID.unit, source:GRID.name || "USGS 3DEP",
  })];
  if (profile) {
    list.push(feature("LineString",profile.samples.map(p => position(p.x,p.y)),{
      name:"A–B", length_m:profile.length, initial_bearing_deg:profile.bearing,
      ascent_m:profile.missing?null:profile.ascent, missing_samples:profile.missing,
      descent_m:profile.missing?null:profile.descent, max_elevation_m:Number.isFinite(profile.high)?profile.high:null,
      vertical_datum:GRID.unit, source:GRID.name || "USGS 3DEP",
    }));
  }
  return JSON.stringify({type:"FeatureCollection",features:list},null,2);
}

export function resizeCanvas(canvas) {
  const dpr = Math.min(devicePixelRatio || 1,2);
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if (!w || !h) return null;
  const ctx=canvas.getContext("2d");
  if (canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  return {ctx,w,h};
}

const L=52,R=26;
export function profileHit(canvas, x) {
  return Math.min(1,Math.max(0,(x-L)/(canvas.clientWidth-L-R)));
}

export function drawProfile(canvas, p, t, colors) {
  const box = resizeCanvas(canvas);
  if (!box || !p) return;
  const {ctx:c,w,h}=box, top=13, bottom=h-22, width=w-L-R;
  if (!Number.isFinite(p.high)) {
    c.fillStyle=colors.muted;c.font='12px Inter';c.textAlign="center";
    c.fillText("No elevation coverage along this line",w/2,h/2);
    return;
  }
  const span=Math.max(.01,p.high-p.low)/4;
  const factor=10**Math.floor(Math.log10(span));
  const step=[1,2,2.5,5,10].find(v=>v*factor>=span)*factor;
  const min = Math.floor(p.low/step)*step, max = Math.max(min+step, Math.ceil(p.high/step)*step);
  const X = d => L+width*d/Math.max(.00001,p.length);
  const Y = z => bottom-(bottom-top)*(z-min)/(max-min);
  c.font='10px "JetBrains Mono",monospace';
  c.textAlign="right"; c.textBaseline="middle"; c.fillStyle=colors.muted;
  c.strokeStyle=colors.rule; c.lineWidth=1;
  c.beginPath();
  for (let val=min; val<=max; val+=step) {
    const y = Math.round(Y(val)) + .5;
    c.fillText(Number(val.toFixed(3))+" m", L-7, y, L-12);
    c.moveTo(L,y); c.lineTo(w-R,y);
  }
  c.textAlign="center";
  const ticks=Math.max(2,Math.floor(width/111));
  const km=p.length>=1000;
  for (let i=0;i<=ticks;i++) {
    const x=Math.round(L+i*width/ticks)+.5;
    c.moveTo(x,bottom);c.lineTo(x,top);
    const d=p.length*i/ticks;
    c.fillText(km ? (d/1000).toFixed(1)+" km" : meters(d), x, h-9);
  }
  c.stroke();
  c.beginPath();
  let last=null;
  for (const s of p.samples) {
    if(s.z!==null) {
      if(last===null)c.moveTo(X(s.d),bottom);
      last=X(s.d);
      c.lineTo(last,Y(s.z));
    } else if(last!==null){
      c.lineTo(last,bottom);c.closePath();last=null;
    }
  }
  if(last!==null){c.lineTo(last,bottom);c.closePath();}
  const fill=c.createLinearGradient(0,top,0,bottom);
  fill.addColorStop(0,"#ff713d65");fill.addColorStop(1,"#ff713d08");c.fillStyle=fill;c.fill();
  c.beginPath();
  let gap=true;
  for(const s of p.samples) {
    if(s.z===null){gap=true;continue;}
    if(gap)c.moveTo(X(s.d),Y(s.z));
    else c.lineTo(X(s.d),Y(s.z));
    gap=false;
  }
  c.strokeStyle=colors.signal;c.lineWidth=1.5;c.stroke();
  if (t===null) return;
  const point=p.samples[Math.round(t*(p.samples.length-1))];
  const x=X(point.d),y=Y(point.z);
  c.strokeStyle=colors.ink;c.fillStyle=colors.ink;c.lineWidth=1;
  c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();
  if(point.z!==null){c.beginPath();c.arc(x,y,3.5,0,Math.PI*2);c.fill();}
  const label=distance(point.d)+"  /  "+(point.z===null?"No data":meters(point.z));
  const size=c.measureText(label).width+16;
  const tx=x+size+12>w ? x-size-7 : x+7;
  c.fillStyle=colors.ink;c.fillRect(tx,top,size,20);c.fillStyle=colors.bed;c.fillText(label,tx+size/2,top+10);
}
