// Parametric optical study in millimetres. Each of twelve blades swings
// about its own pin. Their straight inner edges enclose a regular dodecagon.
import {createMesh} from "./mesh.js";

const tau = 2*Math.PI;
const pitch = tau/12;
const pivot = 32;

function transform(angle, x = 0, y = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c,s,0,-s,c,0,0,0,1,x,y,0];
}

export function irisDiameter(time) {
  return 4 + 36*time/8;
}

function linkage() {
  const fps = 30, frames = 8*fps+1;
  const matrices = [];
  for (let i = 0; i < 15; i++) {
    for (let j = 0; j < frames; j++) {
      const swing = Math.asin(.5*irisDiameter(j/fps)/pivot);
      const a = i*pitch;
      if (i < 12) {
        matrices.push(...transform(a-swing,pivot*Math.cos(a),pivot*Math.sin(a)));
      } else if (i === 12) {
        matrices.push(...transform(swing*.48));
      } else if (i === 13) {
        matrices.push(...transform(-swing*2.4,50,0));
      } else {
        matrices.push(...transform(-swing*.24));
      }
    }
  }
  return {matrices:new Float32Array(matrices), frames, fps};
}

export function iris() {
  const parts = [], chunks = [], vertices = [], indices = [];
  const around = (count, fn, start = 0) => {
    for (let i = 0; i < count; ++i) fn(start+i*tau/count,i);
  };
  function assembly(title, dz, draw) {
    const part = parts.length;
    parts.push({title, shift:[0,0,dz]});
    draw((fn, track) => {
      const start = vertices.length/3, first = indices.length;
      fn();
      chunks.push({part, start, first, track, count:vertices.length/3-start, length:indices.length-first});
    });
  }
  function quad(a,b,c,d) { indices.push(a,b,c, a,c,d); }

  // A closed radial profile, ordered (radius, z), revolved about the
  // lens axis or a fastener. Partial arcs close both end faces.
  function lathe(profile, steps = 128, a = 0, sweep = tau, x = 0, y = 0) {
    const start = vertices.length/3, m = profile.length;
    const closed = sweep === tau;
    for (let j = 0; j <= steps; j++) {
      if (!(j === steps && closed)) {
        const t = a + j*sweep/steps;
        const c = Math.cos(t), s = Math.sin(t);
        for (const [r,z] of profile) vertices.push(x+r*c,y+r*s,z);
      }
      if (j === 0) continue;
      const l = start+(j-1)*m, r = closed && j === steps ? start : l+m;
      for (let k = 0; k < m; k++) {
        const next = (k+1)%m;
        quad(l+k,l+next,r+next,r+k);
      }
    }
    if (!closed) for (const o of [start,start+m*steps]) {
      for (let i = 1; i < m-1; i++) indices.push(o,o+i,o+i+1);
    }
  }
  const band = (r,R,z,Z,steps = 128) => lathe([[r,z],[R,z],[R,Z],[r,Z]],steps);
  const arc = (r,R,z,Z,a,half,n = 10) =>
    lathe([[r,z],[R,z],[R,Z],[r,Z]],n,a-half,half*2);
  function extrude(points, z, height) {
    const start = vertices.length/3, n = points.length;
    for (const h of [z,z+height]) for (const p of points) vertices.push(...p,h);
    for (let i = 0; i < n; i++) {
      const a = start+i, b = start+(i+1)%n;
      quad(a,b,b+n,a+n);
    }
    for (let i = 1; i < n-1; ++i) {
      indices.push(start,start+i+1,start+i, start+n,start+n+i,start+n+i+1);
    }
  }
  function block(a, r, w, h, z, depth) {
    const c = Math.cos(a), s = Math.sin(a);
    extrude([[-w,-h],[w,-h],[w,h],[-w,h]].map(([u,v]) =>
      [(r+u/2)*c-s*v/2,(r+u/2)*s+c*v/2]),z,depth);
  }
  function screw(a,r,z,diameter = 3.8) {
    const x = r*Math.cos(a), y = r*Math.sin(a), d = diameter/2;
    lathe([[d*.36,z],[d,z],[d,z+.35],[d*.85,z+.6],[d*.36,z+.6]],24,0,tau,x,y);
    lathe([[d*.34,z-.2],[d*.44,z-.2],[d*.44,z+.58],[d*.34,z+.58]],6,a,tau,x,y);
  }

  assembly("Lens barrel",0,add => add(() => {
    lathe([[26,-22],[29,-25],[41,-25],[41,-12],[44,-10],[44,-6],
      [47,-6],[47,3],[45,5],[26,5]]);
    for (let i = 0; i < 6; i++) band(40.5,41.8,-22+1.38*i,-21.5+1.38*i);
    band(44,48.25,-6,-4.5);
    band(44,47.6,1.8,3.5);
    around(24,a => block(a,47,1.6,5,-4.5,6.3));
  }));
  assembly("Blade seat",7,add => add(() => {
    lathe([[22,5],[43,5],[43,6],[42.5,6.5],[22.6,6.5],[22,6]]);
    band(23,25,6.5,6.95);
    around(12,a => arc(26,41,6.5,6.86,a,.23));
  }));
  assembly("Iris blades",18,add => {
    around(12,(_,i) => add(() => {
      // A shallow set across each leaf puts its leading edge above
      // the next one, including the wrap between leaves 12 and 1.
      const z = 8.74;
      const first = vertices.length;
      extrude([[-34,0],[1.4,0],[3,1.35],[3.2,4.1],[1.1,7.2],
        [-8,12.3],[-19,14.6],[-27,12.8],[-32.8,5.8]],z,.08);
      for (let k = first; k < vertices.length; k += 3) vertices[k+2] -= vertices[k+1]*.106;
      // Burnished leading edge.
      extrude([[-33.8,0],[.8,0],[.8,.22],[-33.8,.22]],z+.081,.085);
      lathe([[.8,z+.08],[1.65,z+.08],[1.65,z+.32],[.8,z+.32]],24);
    },i));
  });
  assembly("Pivot pins",25,add => add(() => {
    around(12,a => {
      lathe([[.6,5],[1.39,5],[1.39,10],[1.66,10],[1.66,10.4],[.6,10.4]],
        24,0,tau,pivot*Math.cos(a),pivot*Math.sin(a));
      screw(a,pivot,10.4,2.7);
    });
  }));
  assembly("Drive ring",34,add => add(() => {
    lathe([[35.6,8.3],[40.6,8.3],[41,8.7],[41,10.9],[36.1,10.9],[35.6,10.4]]);
    around(96,a => block(a,41.6,1.5,1.15,8.65,2.0));
    around(12,a => {
      arc(36.7,39.75,10.9,11.25,a,.118);
      screw(a+.177,38.2,10.9,2.35);
      screw(a-.177,38.2,10.9,2.35);
    });
  },12));
  assembly("Pinion",34,add => add(() => {
    lathe([[2,7.9],[7.6,7.9],[7.6,10.6],[7,11.2],[3.5,11.2],[3.5,12.2],[2,12.2]],48);
    around(19,a => block(a,8.1,1.32,1.18,8.65,2));
    around(6,a => screw(a,5.3,11.2,1.85));
  },13));
  assembly("Motor mount",11,add => add(() => {
    arc(43,61,-9,7,0,.227,16);
    for (const a of [-.17,.17]) screw(a,56,7,4.4);
    arc(45,58,-14,-9,0,.18);
    for (let i = 0; i < 6; i++) block(0,61,1,14.5,-8+i*2.28,.85);
  }));
  assembly("Retaining plate",49,add => add(() => {
    lathe([[22.2,11.4],[29.7,11.4],[30,11.8],[30,13.3],[29.6,13.7],[23,13.7],[22.2,12.9]]);
    for (const r of [23.5,24.1,28.6]) band(r,r+.27,13.7,13.97);
    around(12,a => {
      screw(a,26.5,13.7,3.1);
      arc(25.4,27.5,13.7,14,a+pitch*.5,.127);
    });
  }));
  assembly("Index collar",65,add => add(() => {
    lathe([[30.4,12.1],[43.8,12.1],[44.5,12.8],[44.5,15.2],
      [43.2,16.5],[32,16.5],[30.4,14.9]]);
    around(120,(a,i) => {
      const n = i%10 === 0 ? 3.7 : i%5 === 0 ? 2.45 : 1.36;
      block(a,41.7-n*.5,n,i%10===0?.75:.3,16.5,.22);
    });
    band(34.9,35.2,16.5,16.7);
    around(12,(a,i) => {
      screw(a,36.9,16.5,2.6);
      arc(32,33.94,16.5,16.73,a+pitch*.5,i%3 === 0 ? .17 : .09);
    });
  },14));
  assembly("Knurled grip",-15,add => add(() => {
    band(42.2,46.6,-14,-9);
    around(108,a => block(a,47,1.26,1.34,-14.4,5.8));
    band(41.5,47.5,-15.2,-14.4);
    band(44.8,47.5,-8.6,-7.9);
  }));
  assembly("Mount flange",-26,add => add(() => {
    lathe([[25.5,-29],[48,-29],[49,-28],[49,-25.6],[48.6,-25],[25.5,-25]]);
    around(8,a => {
      arc(43,54,-28.5,-25.7,a,.155);
      screw(a,51,-25.7,4.8);
    },pitch*.75);
    around(24,a => screw(a,45,-25,3));
  }));
  assembly("Light baffle",-39,add => add(() => {
    band(25,28,-37,-27);
    for (let i = 0; i < 5; i++) {
      const z = -29-i*1.9;
      lathe([[22,z],[25,z-.8],[25,z+.5]]);
    }
    band(25,30,-37.2,-36.1);
  }));
  assembly("Bayonet",-55,add => add(() => {
    band(29.2,34.1,-36.5,-29);
    around(3,a => arc(31,38.6,-36.5,-34,a,.68,30));
    around(12,a => screw(a,31.5,-36.5));
  }));
  return createMesh({
    parts, chunks, source:Float32Array.from(vertices),
    indices:Uint32Array.from(indices), motion:linkage(),
  });
}
