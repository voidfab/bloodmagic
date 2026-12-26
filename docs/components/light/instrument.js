// No JS equation for the choreography, surface or score. The same
// package drives the Metal exporter. Keep the large score allocation
// in a worker, independent of this small, reusable drawing arena.
export async function instrument() {
  const res = await fetch(new URL("./umbra.wasm",import.meta.url));
  if (!res.ok) throw Error("Could not load the light field.");
  const mod = await WebAssembly.compile(await res.arrayBuffer());
  return kernel(mod);
}

export function kernel(module) {
  const api = new WebAssembly.Instance(module,{}).exports;
  const n = api.transport(0,0);
  const text = api.blood_alloc(n,8)>>>0;
  if (!text || api.transport(text,n)!==n) throw Error("Could not load the optical kernel.");
  const source = new TextDecoder().decode(new Uint8Array(api.memory.buffer,text,n));
  api.blood_free(text,n);
  const count = 44, max = 512*192*8;
  const base = api.blood_alloc(4*(count+max),8)>>>0;
  if (!base) throw Error("Could not reserve the light field.");
  const grid = base+4*count;
  let note;
  function frame(size) {
    return {
      controls:new Float32Array(api.memory.buffer,base,count),
      grid:new Float32Array(api.memory.buffer,grid,size),
    };
  }
  return {
    source, module,
    scene(t,w,h,samples,cols,rows,signal) {
      const size = 8*cols*rows;
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols<2 || rows<2 ||
          size>max || !api.scene(t,w,h,samples,cols,rows,base,count,grid,size)) {
        throw RangeError("The optical grid could not be evaluated.");
      }
      if (signal && !api.respond(signal.rms,signal.balance,signal.phase,signal.edge,
          signal.gain,signal.amount,base,count)) throw RangeError("Invalid optical response.");
      return frame(size);
    },
    dial({cursor,origin,aperture},width,samples,cols,rows) {
      const size = 8*cols*rows;
      if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols<2 || rows<2 ||
          size>max || !api.dial(cursor,origin,aperture,width,samples,cols,rows,base,count,grid,size)) {
        throw RangeError("Invalid dial.");
      }
      return frame(size);
    },
    relief(spec,width,height,samples,cols,rows) {
      const {times,bins,top,floor,ceiling,depth,skew,values}=spec;
      const n=values.length,size=cols*rows*8;
      if (!n || n>32*1024*1024 || size>max) throw RangeError("Invalid history size.");
      const p=api.blood_alloc(4*n,8)>>>0;
      if (!p) throw Error("Could not allocate the matrix.");
      try {
        new Float32Array(api.memory.buffer,p,n).set(values);
        if (!api.relief(width,height,cols,rows,samples,times,bins,top,floor,ceiling,
              depth,skew,p,n,base,count,grid,size)) throw RangeError("Invalid matrix.");
        return frame(size);
      } finally {api.blood_free(p,4*n);}
    },
    adjust(range,kind,amount) {
      return api.adjust(range.min,range.max,range.step,range.value,kind,amount);
    },
    envelope(samples,bins) {
      const size = samples.length + 2*bins;
      if (!samples.length || bins<1 || !Number.isSafeInteger(bins) || size>64*1024*1024) {
        throw RangeError("Invalid envelope size.");
      }
      const buffer = size<=max ? grid : api.blood_alloc(4*size,8)>>>0;
      if (!buffer) throw RangeError("Not enough memory for the signal.");
      try {
        const result = buffer+4*samples.length;
        new Float32Array(api.memory.buffer,buffer,samples.length).set(samples);
        if (!api.envelope(buffer,samples.length,result,2*bins)) throw RangeError("Invalid sample data.");
        return new Float32Array(api.memory.buffer,result,2*bins).slice();
      } finally {
        if (buffer!==grid) api.blood_free(buffer,4*size);
      }
    },
    strike(time,index,pan) {
      const n = 4*48000*2;
      note ||= api.blood_alloc(n*4,8)>>>0;
      if (!note || !api.strike(time,index,pan,note,n)) throw Error("Could not sound this note.");
      return new Float32Array(api.memory.buffer,note,n);
    },
    dispose() {
      api.blood_free(base,4*(count+max));
      if (note) api.blood_free(note,4*48000*2*4);
    },
  };
}

export const spectra = {
  Copper:[1,.15,.036, 1,.66,.25, .89,.938,1],
  Ice:[.018,.14,.53, .024,.52,.68, .95,.9,.8],
  Silver:[.29,.34,.44, .72,.78,.82, 1,.97,.88],
  Cinder:[.4,.013,.014, .98,.092,.018, 1,.73,.41],
};

export function apply(controls,view) {
  const b = controls;
  b[0]+=view.yaw; b[1]+=view.pitch;
  b[3]+=view.focus;
  b[6]*=view.zoom;
  b[7]*=view.light*view.zoom*view.zoom;
  b[9]*=Math.sqrt(view.flow);
  b[13]*=view.flow;
  if (Object.hasOwn(spectra,view.color)) {
    const rgb = spectra[view.color];
    for (let i=0;i<9;i++) b[20+i+Math.floor(i/3)]=rgb[i];
  }
  b.set(view.touch,36);
  b.set(view.wave,40);
}
