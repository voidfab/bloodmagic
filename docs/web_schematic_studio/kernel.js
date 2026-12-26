export async function geometry() {
  const response = await fetch(new URL("./schematic.wasm", import.meta.url));
  if (!response.ok) throw Error("The drawing module could not be loaded.");
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  return bridge(instance.exports);
}

// One active topology per instance. Large output views are borrowed until
// the next call. Read them immediately (e.g. gl.bufferData) or take a copy.
export function bridge(wasm) {
  const blocks = [];
  function slot() {
    let address = 0, size = 0;
    const free = () => {
      if (address) wasm.blood_free(address, size);
      address = size = 0;
    };
    blocks.push(free);
    return bytes => {
      if (size < bytes) {
        free();
        address = wasm.blood_alloc(bytes, 8) >>> 0;
        if (!address) throw RangeError("Not enough memory for this drawing.");
        size = bytes;
      }
      return address;
    };
  }
  const small = slot(), shape = slot(), marks = slot(), output = slot(), screen = slot();
  const scratch = small(1024);
  let current = null, revision, samples = 0, seed;
  let vp, vn, ip, ni;

  function upload(mesh) {
    const {vertices, indices} = mesh;
    if (mesh !== current) {
      vp = shape(vertices.byteLength + indices.byteLength);
      vn = vertices.length;
      ip = vp + vertices.byteLength;
      ni = indices.length;
      new Uint32Array(wasm.memory.buffer, ip, ni).set(indices);
      samples = 0;
      revision = -1;
      current = mesh;
    }
    if (revision !== mesh.revision) {
      new Float32Array(wasm.memory.buffer, vp, vn).set(vertices);
      revision = mesh.revision;
    }
  }
  return {
    dispose() { for (const free of blocks) free(); },
    raster(mesh, w, h, isolate, selected, clipping, project) {
      const size = w*h*6;
      if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || size > 30e6) {
        throw RangeError("Software drawing is too large.");
      }
      upload(mesh);
      const count = clipping ? vn/4 : 0;
      const src = screen((vn+count)*4), out = output(size*4);
      const plane = src+vn*4;
      project(new Float32Array(wasm.memory.buffer,src,vn),
        new Float32Array(wasm.memory.buffer,plane,count));
      if (!wasm.raster(src,vn,ip,ni,plane,count,w,h,isolate+1,selected+1,out,size)) {
        throw RangeError("Too much overlapping geometry. Fit the drawing or isolate a part.");
      }
      return new Float32Array(wasm.memory.buffer,out,size);
    },
    section(mesh, axis, cut) {
      upload(mesh);
      if (!Number.isInteger(axis) || axis < 0 || axis > 2) throw RangeError("Invalid section axis.");
      const size = ni/3*8, p = output(size*4);
      const n = wasm.section(vp, vn, ip, ni, axis, cut, p, size);
      if (n < 0) throw RangeError("Invalid section geometry.");
      return new Float32Array(wasm.memory.buffer, p, n*8);
    },
    pick(mesh, ray, part = -1, plane = [0,0,0,0]) {
      upload(mesh);
      if (ray.length !== 6 || plane.length !== 4 || !Number.isInteger(part) ||
          part < -1 || part >= mesh.parts.length) throw RangeError("Invalid picking ray.");
      new Float64Array(wasm.memory.buffer,scratch,10).set([...ray,...plane]);
      if (!wasm.pick(vp,vn,ip,ni,scratch,10,part+1,scratch+80,4)) return null;
      const [face,u,v,id] = new Float64Array(wasm.memory.buffer,scratch+80,4);
      return {face,u,v,part:id-1};
    },
    locate(mesh, {face,u,v}) {
      upload(mesh);
      if (!Number.isInteger(face) || face < 0 || face >= ni/3 ||
          !wasm.locate(vp,vn,ip,ni,face,u,v,scratch,3)) throw RangeError("Invalid surface anchor.");
      return Array.from(new Float64Array(wasm.memory.buffer,scratch,3));
    },
    points(mesh, n, pattern = 1982) {
      if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw RangeError("Choose 1 to 1,000,000 marks.");
      upload(mesh);
      const f = marks(n*12), w = f + n*4;
      const p = output(n*16);
      if (samples !== n || seed !== pattern) {
        samples = 0;
        if (!wasm.scatter(vp,vn,ip,ni,pattern,f,n,w,n*2)) throw RangeError("No surface area to sample.");
        samples = n;
        seed = pattern;
      }
      if (!wasm.place(vp,vn,ip,ni,f,n,w,n*2,p,n*4)) throw RangeError("Invalid surface marks.");
      return new Float32Array(wasm.memory.buffer, p, n*4);
    },
    leaders(anchors, low, high, gap) {
      const n = anchors.length;
      if (n > 128) throw RangeError("Too many labels.");
      new Float32Array(wasm.memory.buffer,scratch,n).set(anchors);
      if (!wasm.leaders(scratch,n,low,high,gap,scratch+512,n)) return null;
      return new Float32Array(wasm.memory.buffer,scratch+512,n).slice();
    },
    state(pair, duration, elapsed) {
      if (pair.length !== 12) throw RangeError("Expected two XYZ position and velocity samples.");
      new Float64Array(wasm.memory.buffer,scratch,12).set(pair);
      if (!wasm.state(scratch,12,duration,elapsed,scratch+96,6)) throw RangeError("Time outside sample interval.");
      return new Float64Array(wasm.memory.buffer,scratch+96,6).slice();
    },
  };
}
