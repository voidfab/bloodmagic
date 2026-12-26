import {MODEL_LIMITS, center, createMesh, emptyBox, include, span} from "./mesh.js";

export const MAX_BYTES = 24*1024*1024;
const limit = () => { throw RangeError("Limit the mesh to 500,000 triangles and 1.5 million vertices."); };
const label = name => name.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,96);
const finite = value => {
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n)>1e12) throw RangeError("Coordinates must be finite and within ±10¹².");
  return n;
};

function *lines(text) {
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text.charCodeAt(i);
    if (i !== text.length && c !== 10 && c !== 13) continue;
    if (i-start > 128*1024) throw RangeError("A line is longer than 128 KiB.");
    const line = text.slice(start,i).split("#",1)[0].trim();
    if (line) yield line;
    start = i+1;
  }
}

// Reindex each group independently. Center in double precision before
// reducing to f32 so a large survey origin does not swallow small details.
function builder(up) {
  const xyz = [], groups = new Map(), bounds = emptyBox();
  let name = "Body", total = 0, nonempty = false;
  function vertex(x,y,z) {
    if (xyz.length >= MODEL_LIMITS.vertices*3) limit();
    const a = finite(x), b = finite(y), c = finite(z);
    if (up === "z") xyz.push(a,c,-b);
    else xyz.push(a,b,c);
    return xyz.length/3-1;
  }
  function face(a,b,c) {
    if (++total > MODEL_LIMITS.triangles) limit();
    if (!groups.has(name)) {
      if (groups.size >= MODEL_LIMITS.parts) throw RangeError("Use at most 96 nonempty groups.");
      groups.set(name,[]);
    }
    groups.get(name).push(a,b,c);
    for (const v of [a,b,c]) include(bounds,xyz[3*v],xyz[3*v+1],xyz[3*v+2]);
    if (!nonempty) {
      const ux = xyz[b*3]-xyz[a*3], uy = xyz[b*3+1]-xyz[a*3+1], uz = xyz[b*3+2]-xyz[a*3+2];
      const vx = xyz[c*3]-xyz[a*3], vy = xyz[c*3+1]-xyz[a*3+1], vz = xyz[c*3+2]-xyz[a*3+2];
      nonempty = Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx) > 0;
    }
  }
  function finish() {
    if (!nonempty) throw RangeError("The file contains no triangles with surface area.");
    const mid = center(bounds), size = Math.max(...span(bounds));
    if (size < 1e-10) throw RangeError("Scale the model up before opening.");
    const parts = [], chunks = [];
    const used = new Uint32Array(xyz.length/3);
    const positions = new Float32Array(total*9), indices = new Uint32Array(total*3);
    let index = 0, n = 0;
    for (const [title,faces] of groups) {
      const first = index, start = n, box = emptyBox();
      for (const v of faces) {
        if (used[v] <= start) {
          const x = xyz[3*v]-mid[0], y = xyz[3*v+1]-mid[1], z = xyz[3*v+2]-mid[2];
          positions[3*n] = x; positions[3*n+1] = y; positions[3*n+2] = z;
          include(box,x,y,z);
          used[v] = ++n;
        }
        indices[index++] = used[v]-1;
      }
      const part = parts.length;
      chunks.push({part,start,first,count:n-start,length:index-first});
      const axis = center(box);
      const distance = Math.hypot(...axis);
      const shift = distance < size*.001 ? [0,0,(part-(groups.size-1)/2)*size*.4]
        : axis.map(v => size*.47*v/distance);
      parts.push({title,shift});
    }
    return {parts,chunks,indices,source:positions.slice(0,n*3)};
  }
  return {xyz,vertex,face,finish,group(value) { name = label(value) || "Body"; }};
}

// Project to the dominant plane and clip ears for concave OBJ polygons.
// An ambiguous polygon fails explicitly instead of filling across a notch.
function polygon(vertices, mesh) {
  if (vertices.length > 3 && vertices.at(-1) === vertices[0]) vertices.pop();
  if (vertices.length === 3) { mesh.face(...vertices); return; }
  if (vertices.length < 3 || vertices.length > 512) throw Error("Use OBJ faces with 3 to 512 vertices.");
  const p = mesh.xyz, normal = [0,0,0], base = vertices[0]*3;
  for (let i = 0; i < vertices.length; ++i) {
    const a = 3*vertices[i], b = 3*vertices[(i+1)%vertices.length];
    for (let k=0; k<3; ++k) {
      const u = (k+1)%3, v = (k+2)%3;
      normal[k] += (p[a+u]-p[base+u])*(p[b+v]-p[base+v]) - (p[b+u]-p[base+u])*(p[a+v]-p[base+v]);
    }
  }
  const weights = normal.map(Math.abs);
  const axis = weights.indexOf(Math.max(...weights));
  const sign = Math.sign(normal[axis]), u = (axis+1)%3, v = (axis+2)%3;
  function side(a,b,c) {
    return sign*((p[3*b+u]-p[3*a+u])*(p[3*c+v]-p[3*a+v]) -
      (p[3*b+v]-p[3*a+v])*(p[3*c+u]-p[3*a+u]));
  }
  while (vertices.length > 3) {
    const n = vertices.length;
    for (let i = 0; i < n; i++) {
      const a = vertices[(i+n-1)%n], b = vertices[i], c = vertices[(i+1)%n];
      if (side(a,b,c) <= 0) continue;
      if (vertices.some(k => k !== a && k !== b && k !== c &&
        side(a,b,k) >= 0 && side(b,c,k) >= 0 && side(c,a,k) >= 0)) continue;
      mesh.face(a,b,c);
      vertices.splice(i,1);
      break;
    }
    if (vertices.length === n) throw Error("Could not triangulate an OBJ face. Export triangles and retry.");
  }
  mesh.face(...vertices);
}

function obj(text, mesh) {
  let object = "";
  for (const line of lines(text)) {
    if (!/^(v|f|o|g)(\s|$)/.test(line)) continue;
    const tag = line[0], rest = line.slice(1).trim();
    if (tag === "o") { object = rest; mesh.group(object); continue; }
    if (tag === "g") { mesh.group(rest || object); continue; }
    const fields = rest.split(/\s+/);
    if (tag === "v") {
      if (fields.length < 3) throw Error("Expected an OBJ vertex with three coordinates.");
      mesh.vertex(...fields.slice(0,3));
    } else {
      const n = mesh.xyz.length/3;
      polygon(fields.map(token => {
        const raw = token.split("/",1)[0];
        if (!/^[+-]?\d+$/.test(raw)) throw Error("Invalid OBJ index.");
        const value = Number(raw), i = value < 0 ? n+value : value-1;
        if (i < 0 || i >= n) throw Error("An OBJ face references a missing vertex.");
        return i;
      }),mesh);
    }
  }
  return mesh.finish();
}

function stl(buffer, mesh) {
  const data = new DataView(buffer);
  // A binary header is also allowed to start with "solid".
  if (buffer.byteLength >= 84) {
    const n = data.getUint32(80,true);
    if (84+n*50 === data.byteLength) {
      if (n > MODEL_LIMITS.triangles) limit();
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 3; j++) {
          const off = 96+i*50+j*12;
          mesh.vertex(data.getFloat32(off,true),data.getFloat32(off+4,true),data.getFloat32(off+8,true));
        }
        mesh.face(3*i,3*i+1,3*i+2);
      }
      return mesh.finish();
    }
  }
  const text = new TextDecoder().decode(buffer);
  if (!/^\s*solid\b/i.test(text) || text.includes("\0")) throw Error("Unexpected STL length or missing solid.");
  let solid = false, facet = false, loop = false, vertices = [];
  for (const line of lines(text)) {
    const fields = line.split(/\s+/);
    switch (fields[0].toLowerCase()) {
      case "solid":
        if (solid) throw Error("Unclosed STL solid.");
        solid = true; mesh.group(line.slice(5)); break;
      case "facet":
        if (!solid || facet) throw Error("Unexpected STL facet.");
        facet = true; vertices = []; break;
      case "outer":
        if (!facet || loop || vertices.length || fields[1]?.toLowerCase() !== "loop") throw Error("Invalid STL loop.");
        loop = true; break;
      case "vertex":
        if (!loop || vertices.length >= 3 || fields.length !== 4) throw Error("Invalid STL triangle.");
        vertices.push(mesh.vertex(fields[1],fields[2],fields[3])); break;
      case "endloop":
        if (!loop || vertices.length !== 3) throw Error("Incomplete STL triangle.");
        loop = false; break;
      case "endfacet":
        if (!facet || loop || vertices.length !== 3) throw Error("Incomplete STL facet.");
        mesh.face(...vertices);
        facet = false; break;
      case "endsolid":
        if (!solid || facet) throw Error("Incomplete STL solid.");
        solid = false; break;
      default: throw Error("Expected an ASCII or binary STL mesh.");
    }
  }
  if (solid) throw Error("Truncated STL file.");
  return mesh.finish();
}

function check(name,size,up) {
  if (!/\.(obj|stl)$/i.test(name)) throw Error("Choose an OBJ or STL file.");
  if (!size || size > MAX_BYTES) throw RangeError("Choose a nonempty model up to 24 MiB.");
  if (up !== "y" && up !== "z") throw Error("Choose Y or Z as the up axis.");
}

export function parseModel(name,buffer,up) {
  check(name,buffer.byteLength,up);
  const mesh = builder(up);
  if (/\.stl$/i.test(name)) return stl(buffer,mesh);
  return obj(new TextDecoder("utf-8",{fatal:true}).decode(buffer),mesh);
}

export async function readModel(file,unit,up) {
  check(file.name,file.size,up);
  if (!["mm","cm","m","km","in"].includes(unit)) throw Error("Choose model units.");
  const source = await new Promise((resolve,reject) => {
    const worker = new Worker(new URL("./parse-worker.js",import.meta.url),{type:"module"});
    const timer = setTimeout(() => finish(reject,Error("Parsing timed out. Try a triangulated model.")),30000);
    function finish(callback,result) {
      clearTimeout(timer); worker.terminate(); callback(result);
    }
    worker.onmessage = ({data}) => {
      if (data.error) finish(reject,Error(data.error));
      else finish(resolve,data);
    };
    worker.onerror = () => finish(reject,Error("Could not read this file."));
    worker.postMessage({file,up});
  });
  const subject = {
    id:"local",code:"L.01",category:"LOCAL  /  "+file.name.split(".").at(-1).toUpperCase(),
    name:label(file.name.replace(/\.[^.]+$/,"")) || "Local model", unit, order:[],
    credit:"LOCAL MODEL", az:35,el:24,time:0,
  };
  return {subject,mesh:createMesh(source)};
}
