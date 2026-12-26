import {basis, clamp, dot, radians} from "./camera.js";
import {fade} from "./inks.js";
import {EQUATOR, POLE, RINGS} from "./flight.js";

const tau = Math.PI*2, polar = POLE/EQUATOR;

function boundsOf(data, cam) {

  const {right:r,up:u} = cam;
  let x0 = -2.3, x1 = 2.3, y0 = -1, y1 = 1;
  for (const p of data.paths) for (let k = 0; k < p.length; k += 24) {
    const x = (p[k]*r[0]+p[k+2]*r[2])/EQUATOR;
    const y = (p[k]*u[0]+p[k+1]*u[1]+p[k+2]*u[2])/EQUATOR;
    x0 = Math.min(x0,x); x1 = Math.max(x1,x);
    y0 = Math.min(y0,y); y1 = Math.max(y1,y);
  }
  return [x0,x1,y0,y1];
}

export function lens(data, view, r, focus, event) {
  const axes = basis(view.az,view.el);
  let scale, ox, oy;
  if (focus === "full") {
    const [l,b,d,t] = boundsOf(data,axes);
    scale = Math.min(r.w/(b-l),r.h/(t-d))*.88;
    ox = -(l+b)*.5; oy = (d+t)*.5;
  } else if (focus === "gap") {
    const q = [event.x,event.y,event.z];
    scale = Math.min(r.w,r.h)*4.1;
    ox = -dot(q,axes.right)/EQUATOR; oy = dot(q,axes.up)/EQUATOR;
  } else {
    scale = Math.min(r.w/6.2,r.h/3.46);
    ox = Math.min(1.25,Math.max(0,r.w/(2*scale)-2.62));
    oy = 0;
  }
  const unit = scale*(view.zoom || 1);
  const cx = r.x+r.w*(.5+(view.dx || 0)) + unit*ox;
  const cy = r.y+r.h*(.5+(view.dy || 0)) + unit*oy;
  function project(x,y,z) {
    return [cx+unit*(x*axes.right[0]+z*axes.right[2]),
      cy-unit*(x*axes.up[0]+y*axes.up[1]+z*axes.up[2])];
  }
  return {...axes,r,cx,cy,unit,project,el:view.el,az:view.az};
}

function ellipse(t, cam, radius, a, b, color, width, dash = []) {
  const {g} = t;
  const tilt = Math.sin(radians(cam.el));
  g.save();
  g.translate(cam.cx,cam.cy);
  if (tilt < 0) g.scale(1,-1);
  g.beginPath();
  g.ellipse(0,0,radius*cam.unit,Math.max(.00001,radius*cam.unit*Math.abs(tilt)),0,a,b);
  g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.stroke();
  g.restore();
}

function rings(t,cam,front,mini) {
  const a = front ? 0 : Math.PI, b = a+Math.PI;
  const h = Math.sin(radians(cam.el));
  const {g} = t;
  for (const [i,[inner,outer]] of RINGS.entries()) {
    const low = inner/EQUATOR, high = outer/EQUATOR;
    g.save();
    g.translate(cam.cx,cam.cy);
    g.scale(cam.unit,cam.unit*h);
    g.beginPath();
    g.arc(0,0,high,a,b);
    g.arc(0,0,low,b,a,true);
    g.closePath();
    g.fillStyle = fade(t.ink,[.024,.065,.22,.13][i]);
    g.fill();
    g.restore();
    // These fine strokes distinguish the bands at small scales. Only
    // the four pairs of boundaries describe physical ring radii.
    const divisions = mini ? 0 : [4,14,37,19][i];
    for (let j = 1; j < divisions; ++j) {
      const u = j/divisions;
      const value = .11+.22*Math.sin(81.7*j)**2;
      ellipse(t,cam,low+(high-low)*u,a,b,fade(t.ink,value),.76);
    }
    ellipse(t,cam,low,a,b,fade(t.ink,i ? .59 : .31),.9);
    ellipse(t,cam,high,a,b,fade(t.ink,i ? .76 : .36),.9);
  }
}

function planet(t,cam,mini) {
  const {g} = t, {cx:x,cy:y,unit:r} = cam;
  const h = Math.hypot(Math.sin(radians(cam.el)),polar*Math.cos(radians(cam.el)));
  g.save();
  g.beginPath();
  g.ellipse(x,y,r,r*h,0,0,tau);
  g.fillStyle = t.paper;
  g.fill();
  g.clip();
  const shade = g.createRadialGradient(x-r*.54,y-r*.68,0,x,y,r*1.32);
  shade.addColorStop(0,fade(t.ink,.25));
  shade.addColorStop(.72,fade(t.ink,.013));
  shade.addColorStop(1,fade(t.ink,.08));
  t.fill(x-r,y-r,2*r,2*r,shade);
  // Project the visible half of the reference ellipsoid.
  function grid(axis,angle,bold) {
    const n = mini ? 44 : 148;
    let active = false;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const phi = axis ? angle : (i/n-.5)*Math.PI;
      const theta = axis ? i/n*tau : angle;
      const u = Math.cos(theta)*Math.cos(phi), v = polar*Math.sin(phi), w = Math.sin(theta)*Math.cos(phi);
      if (cam.eye[0]*u + cam.eye[1]*v/(polar*polar) + cam.eye[2]*w < 0) {
        active = false; continue;
      }
      const [px,py] = cam.project(u,v,w);
      if (active) g.lineTo(px,py);
      else g.moveTo(px,py);
      active = true;
    }
    g.lineWidth = bold ? .9 : .65;
    g.strokeStyle = fade(t.ink,bold ? .5 : axis ? .26 : .16);
    g.stroke();
  }
  if (r > 11) {
    const deg = mini || r < 54 ? 30 : 10;
    for (let i = -90+deg; i < 90; i += deg) grid(true,radians(i),i===0);
    for (let i = 0; i < 360; i += deg) grid(false,radians(i),false);
  }
  g.restore();
  g.beginPath(); g.ellipse(x,y,r,r*h,0,0,tau);
  g.strokeStyle = fade(t.ink,.83); g.lineWidth = 1.05; g.stroke();
}

function construction(t,cam,full) {
  const {cx:x,cy:y,unit:r} = cam;
  const alpha = fade(t.ink,.13);
  const values = full ? [5,10,15,20,25] : [2.56,3,4,5,6,7,8];
  for (const rad of values) ellipse(t,cam,rad,0,tau,alpha,.78,[3,4]);
  const count = 72;
  for (let i=0;i<count;i++) {
    const a = i*tau/count;
    const [x0,y0] = cam.project(2.38*Math.cos(a),0,2.38*Math.sin(a));
    const d = i%6 === 0 ? 2.51 : 2.42;
    const [x1,y1] = cam.project(d*Math.cos(a),0,d*Math.sin(a));
    if (!full) t.line(x0,y0,x1,y1,fade(t.ink,i%6===0?.6:.38),.85);
    if (i%6===0) {
      const ray = full ? 25 : 6;
      const [u,v] = cam.project(ray*Math.cos(a),0,ray*Math.sin(a));
      t.line(x1,y1,u,v,fade(t.ink,.095),.7);
    }
  }
  const ext = full ? 11 : 3.5;
  t.g.setLineDash([4,5]);
  t.line(x,y-r*ext,x,y+r*ext,fade(t.ink,.27),.85);
  t.g.setLineDash([]);
}

// Group adjacent vertices into strokes, keeping each pass separate. Paths
// behind Saturn are painted before the opaque planetary disk.
function tracks(t, cam, data, active, front, mini, hit) {
  const {g} = t, {crossings} = data;
  const {unit,eye,up,right,cx,cy,r} = cam;
  const k = unit/EQUATOR;
  const warm = t.hot;
  for (let rank = 0; rank < crossings.length; rank++) {
    const pass = (active+1+rank)%crossings.length;
    const focus = pass === active;
    const p = data.paths[pass];
    let drawing = false, lastFront = false, lastX, lastY;
    g.beginPath();
    for (let q = 0; q < p.length; q += 4) {
      const x = p[q], y = p[q+1], z = p[q+2];
      const a = cx+k*(x*right[0]+z*right[2]);
      const b = cy-k*(x*up[0]+y*up[1]+z*up[2]);
      const near = eye[0]*x+eye[1]*y+eye[2]*z >= 0;
      if (hit && front && a>=r.x && a<=r.x+r.w && b>=r.y && b<=r.y+r.h) hit.push(a,b,p[q+3]);
      if (q !== 0 && (front === near || front === lastFront)) {
        if (!drawing) g.moveTo(lastX,lastY);
        g.lineTo(a,b);
        drawing = true;
      } else drawing = false;
      lastX = a; lastY = b; lastFront = near;

    }
    g.strokeStyle = focus ? warm : fade(t.ink,mini ? .31 : .45);
    g.lineWidth = focus ? (mini ? 1.25 : 1.85) : mini ? .67 : .88;
    g.stroke();
  }
}

function marker(t,cam,at,mini) {
  const {r} = cam;
  const [u,v] = cam.project(at.x/EQUATOR,at.y/EQUATOR,at.z/EQUATOR);
  const pad = mini ? 7 : 19;
  const x = clamp(u,r.x+pad,r.x+r.w-pad), y = clamp(v,r.y+pad,r.y+r.h-pad);
  if (x !== u || y !== v) {
    if (mini) return;
    const a = Math.atan2(v-y,u-x);
    t.g.save(); t.g.translate(x,y); t.g.rotate(a);
    t.line(-4,-5,3,0,t.hot,2); t.line(-4,5,3,0,t.hot,2);
    t.g.restore();
    return;
  }
  const size = mini ? 3 : 5;
  t.circle(x,y,size+1.25,t.paper);
  t.circle(x,y,size,t.hot);
  if (mini) return;
  t.circle(x,y,12,t.hot,false,1.2);
  for (let i=0;i<4;i++) {
    const u = Math.cos(Math.PI*i/2), v = Math.sin(Math.PI*i/2);
    t.line(x+u*9,y+v*9,x+u*18,y+v*18,t.hot,1.15);
  }
}

export function drawOrbit(t, data, view, bounds, focus, at, active, mini, hit) {
  const {g} = t;
  const {x,y,w,h} = bounds;
  const event = data.crossings[active];
  const cam = lens(data,view,bounds,focus,event);
  g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip();
  if (!mini && focus !== "gap") construction(t,cam,focus==="full");
  tracks(t,cam,data,active,false,mini,null);
  rings(t,cam,false,mini);
  planet(t,cam,mini);
  rings(t,cam,true,mini);
  tracks(t,cam,data,active,true,mini,hit);
  if (focus === "gap") {
    for (const q of data.crossings) {
      const [a,b] = cam.project(q.x/EQUATOR,0,q.z/EQUATOR);
      t.circle(a,b,mini?1.3:2.4,q===event?t.hot:t.ink);
    }
  }
  marker(t,cam,at,mini);
  g.restore();
  return cam;
}
