import {clamp, dot, radians} from "./camera.js";
import {pad} from "./draft.js";

export const EQUATOR = 60268, POLE = 54364;
export const RINGS = [[66900,74510],[74658,91975],[91975,117507],[122340,136780]];
const step = 600;
const start = Date.UTC(2017,3,22);
const month = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP"];
// This calendar runs in TDB. Date is used for Gregorian arithmetic only,
// never for a civil local-time or UTC conversion.
export const calendarAt = seconds => new Date(start+Math.round(seconds)*1000);
export function dateAt(seconds, short = false) {
  const d = calendarAt(seconds);
  const day = pad(d.getUTCDate())+" "+month[d.getUTCMonth()];
  const time = pad(d.getUTCHours())+":"+pad(d.getUTCMinutes());
  return short ? day+" "+time : day+" 2017   "+time+" TDB";
}

// Saturn's fixed pole at 2017 July 1 TDB (NAIF PCK linear pole model).
// X is along the ascending node of Saturn's equator on the ICRF equator.
// Y is planetary north. X cross Y completes the right-handed frame.
export function saturnAxes() {
  const centuries = (Date.UTC(2017,6,1)-Date.UTC(2000,0,1,12))/(36525*86400000);
  const a = radians(40.589-.036*centuries), d = radians(83.537-.004*centuries);
  const c = Math.cos(a), s = Math.sin(a), h = Math.sin(d), v = Math.cos(d);
  return [[-s,c,0],[v*c,v*s,h],[h*c,h*s,-v]];
}

export function trajectory(data, kernel) {
  const n = data.byteLength/24;
  if (n !== 21088) throw RangeError("Incomplete Horizons file.");
  const input = new DataView(data);
  const axes = saturnAxes();
  const vectors = new Float64Array(n*6), range = new Float64Array(n);
  const speed = new Float64Array(n);
  const duration = (n-1)*step;
  const crossings = [];
  function at(time) {
    const t = clamp(time,0,duration);
    const i = Math.min(Math.floor(t/step),n-2);
    const [x,y,z,vx,vy,vz] = kernel.state(vectors.subarray(6*i,6*i+12),step,t-i*step);
    const radius = Math.hypot(x,y,z);
    return {x,y,z,vx,vy,vz,radius, speed:Math.hypot(vx,vy,vz), time:t,
      latitude:Math.asin(y/radius)*180/Math.PI};
  }
  for (let i = 0; i < n; ++i) {
    const k = 6*i;
    for (let j = 0; j <= 3; j += 3) {
      const v = [0,1,2].map(a => input.getInt32(4*(k+j+a),true)/(j ? 1e7 : 1e3));
      for (let u = 0; u < 3; u++) vectors[k+j+u] = dot(axes[u],v);
    }
    range[i] = Math.hypot(vectors[k],vectors[k+1],vectors[k+2]);
    speed[i] = Math.hypot(vectors[k+3],vectors[k+4],vectors[k+5]);
    if (!(range[i] > 60000 && range[i] < 1300000 && speed[i] > 0 && speed[i] < 36)) {
      throw RangeError("Unexpected Cassini state.");
    }
    // The return crossings outside the rings are excluded.
    if (i && range[i] < RINGS[0][0] && vectors[k-5] > 0 && vectors[k+1] <= 0) {
      let a = (i-1)*step, b = i*step;
      for (let j = 0; j < 27; j++) {
        const middle = (a+b)*.5;
        if (at(middle).y > 0) a = middle;
        else b = middle;
      }
      crossings.push(at((a+b)*.5));
    }
  }
  if (crossings.length !== 22) throw RangeError("Unexpected number of ring-plane passes.");
  function nearest(time) {
    let best = 0;
    for (let i = 1; i < crossings.length; i++) {
      if (Math.abs(crossings[i].time-time) < Math.abs(crossings[best].time-time)) best = i;
    }
    return best;
  }
  // Densify the fast arc near the rings in time, with the same cubic
  // interpolation as the moving cursor. Far from Saturn, the raw
  // ten-minute spacing is already subpixel in the full drawing.
  const paths = crossings.map((event,i) => {
    const a = i ? Math.floor((crossings[i-1].time+event.time)/(2*step)) : 0;
    const b = i+1 < crossings.length ? Math.floor((event.time+crossings[i+1].time)/(2*step)) : n-1;
    const path = [];
    for (let j = a; j <= b; j++) {
      path.push(vectors[6*j],vectors[6*j+1],vectors[6*j+2],j*step);
      if (j === b || range[j] > 260000) continue;
      const slices = range[j] < 105000 ? 20 : 5;
      for (let k = 1; k < slices; k++) {
        const p = at((j+k/slices)*step);
        path.push(p.x,p.y,p.z,p.time);
      }
    }
    return Float64Array.from(path);
  });
  return {at, nearest, crossings, paths, range, speed, duration, step, n};
}
