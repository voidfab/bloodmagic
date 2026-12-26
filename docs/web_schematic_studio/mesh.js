// One indexed, Y-up mesh per drawing. A part can own many contiguous
// ranges (chunks). Source positions stay immutable across pose changes.
export const MODEL_LIMITS = {parts: 96, vertices: 1_500_000, triangles: 500_000};

export function emptyBox() {
  return [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
}

export function include(box, x, y, z) {
  if (x < box[0]) box[0] = x;
  if (y < box[1]) box[1] = y;
  if (z < box[2]) box[2] = z;
  if (x > box[3]) box[3] = x;
  if (y > box[4]) box[4] = y;
  if (z > box[5]) box[5] = z;
}

export function center(box) {
  return [(box[0]+box[3])/2, (box[1]+box[4])/2, (box[2]+box[5])/2];
}

export function span(box) {
  return [box[3]-box[0], box[4]-box[1], box[5]-box[2]];
}

export function createMesh({parts, chunks, source, indices, motion = null}) {
  const n = source.length/3;
  if (!n || !Number.isInteger(n) || n > MODEL_LIMITS.vertices ||
      !indices.length || indices.length%3 || indices.length > 3*MODEL_LIMITS.triangles ||
      !parts.length || parts.length > MODEL_LIMITS.parts ||
      indices.some(i => i >= n) || !source.every(Number.isFinite)) {
    throw RangeError("Invalid mesh dimensions or coordinates.");
  }
  let vertex = 0, index = 0;
  for (const p of parts) {
    p.chunks = [];
    p.faces = 0;
    if (!p.shift) p.shift = [0,0,0];
  }
  for (const chunk of chunks) {
    const {part, start, first, count, length} = chunk;
    if (!parts[part] || start !== vertex || first !== index || !(count > 0) ||
        !(length > 0) || length%3 || start+count > n || first+length > indices.length) {
      throw RangeError("Invalid part range.");
    }
    for (let i = first; i < first+length; ++i) {
      const j = indices[i];
      if (j < start || j >= start+count) throw RangeError("Face crosses a part boundary.");
    }
    vertex += count;
    index += length;
    parts[part].chunks.push(chunk);
    parts[part].faces += length/3;
    chunk.box = emptyBox();
  }
  if (vertex !== n || index !== indices.length || parts.some(p => !p.faces)) {
    throw RangeError("Incomplete assembly.");
  }
  const mesh = {
    parts, chunks, source, indices, motion,
    // XYZ followed by a nonzero picking ID. Zero is the background.
    vertices: new Float32Array(n*4), revision: 0,
    duration: motion ? (motion.frames-1)/motion.fps : 0,
  };
  pose(mesh, 0, 0);
  return mesh;
}

// The bundled models contain 24 Hz world transforms, sampled from the
// source channels. Interpolate adjacent vertex positions for subframes.
export function pose(mesh, seconds, separation) {
  const {parts, vertices, source, motion} = mesh;
  const frame = motion ? Math.min(motion.frames-1, Math.max(0, seconds*motion.fps)) : 0;
  if (mesh.frame === frame && mesh.separation === separation) return;
  const moving = mesh.frame !== frame;
  const shifting = mesh.separation !== separation;
  mesh.frame = frame;
  mesh.separation = separation;
  mesh.revision++;
  mesh.box = emptyBox();
  const a = Math.floor(frame), b = Math.ceil(frame), t = frame-a;
  const m = new Float64Array(12);

  for (const part of parts) {
    const [dx,dy,dz] = part.shift.map(d => d*separation);
    part.box = emptyBox();
    for (const chunk of part.chunks) {
      const {track, patch, start, count} = chunk;
      const matrix = track !== undefined, cable = patch !== undefined;
      if (shifting || (moving && (matrix || cable))) {
        const box = chunk.box = emptyBox();
        if (matrix) {
          const {matrices, frames} = motion;
          for (let k = 0; k < 12; ++k) {
            const at = track*frames*12 + k;
            m[k] = matrices[at+a*12]*(1-t) + matrices[at+b*12]*t;
          }
        }
        for (let v = start; v < start+count; v++) {
          let x = source[3*v], y = source[3*v+1], z = source[3*v+2];
          if (matrix) {
            const u = m[0]*x + m[3]*y + m[6]*z + m[9];
            const w = m[1]*x + m[4]*y + m[7]*z + m[10];
            z = m[2]*x + m[5]*y + m[8]*z + m[11];
            x = u;
            y = w;
          } else if (cable) {
            const {patches, stride} = motion;
            const i = a*stride + patch + 3*(v-start), j = i + (b-a)*stride;
            x = (patches[i]*(1-t) + patches[j]*t)/10000;
            y = (patches[i+1]*(1-t) + patches[j+1]*t)/10000;
            z = (patches[i+2]*(1-t) + patches[j+2]*t)/10000;
          }
          vertices[4*v] = x+dx;
          vertices[4*v+1] = y+dy;
          vertices[4*v+2] = z+dz;
          vertices[4*v+3] = chunk.part+1;
          include(box, x+dx, y+dy, z+dz);
        }
      }
      const q = chunk.box;
      include(part.box, q[0],q[1],q[2]);
      include(part.box, q[3],q[4],q[5]);
    }
    const q = part.box;
    include(mesh.box, q[0],q[1],q[2]);
    include(mesh.box, q[3],q[4],q[5]);
  }
}

// Private to the two bundled examples. Local files use the neutral
// importers, never a binary scene graph or an executable model loader.
export function decodeModel(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x424d5331) throw Error("Invalid model header.");
  const bytes = view.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, bytes)));
  const {vertices: n, indices: ni, frames, fps, transforms, stride, quantization} = meta;
  if (meta.version !== 1 || n > MODEL_LIMITS.vertices || !quantization) throw Error("Unsupported model.");
  let offset = 8 + bytes;
  const read = (Type, count) => {
    const result = new Type(buffer, offset, count);
    offset += result.byteLength;
    return result;
  };
  const indices = read(Uint32Array, ni);
  const matrices = read(Float32Array, transforms*frames*12);
  const source = Float32Array.from(read(Int16Array, n*3), v => v/quantization);
  const patches = read(Int16Array, frames*stride);
  if (offset !== buffer.byteLength) throw Error("Invalid model size.");
  const motion = frames ? {frames, fps, matrices, patches, stride} : null;
  return createMesh({parts: meta.parts, chunks: meta.chunks, source, indices, motion});
}

export async function bundledModel(id) {
  if (id !== "perseverance" && id !== "cassini") throw Error("Unknown drawing.");
  const file = await fetch(new URL(`./data/${id}.bms`, import.meta.url));
  if (!file.ok) throw Error("The model could not be loaded.");
  const stream = file.body.pipeThrough(new DecompressionStream("gzip"));
  return decodeModel(await new Response(stream).arrayBuffer());
}
