// One active field per instance. Borrow slices only during each call. Never
// retain a view across allocations, since WebAssembly.Memory can grow.
export async function strata() {
  const file = await fetch(new URL("./strata.wasm",import.meta.url));
  if(!file.ok) throw Error("Could not load the Strata geometry module.");
  const {instance} = await WebAssembly.instantiate(await file.arrayBuffer(), {});
  return bridge(instance.exports);
}

export function bridge(wasm) {
  function buffer(){
    let ptr=0,size=0;
    function release(){
      if(ptr)wasm.blood_free(ptr,size);
      ptr=size=0;
    }
    return {release,reserve(count){
      if(size<4*count){
        release();
        size=4*count;
        ptr=wasm.blood_alloc(size,4)>>>0;
        if(!ptr){size=0;throw RangeError("Not enough memory for Strata.");}
      }
      return ptr;
    }};
  }
  const small=buffer(),field=buffer(),work=buffer();
  const base=small.reserve(9);
  let start=0,w=0,h=0;
  function grid(width,height) {
    if(![width,height].every(n=>Number.isInteger(n)&&n>1&&n<=2049))
      throw RangeError("Grid dimensions must be between 2 and 2049.");
    start=field.reserve(width*height);
    w=width;h=height;
    return new Float32Array(wasm.memory.buffer,start,w*h);
  }
  function scratch(n){
    const p=work.reserve(n);
    return new Float32Array(wasm.memory.buffer,p,n);
  }
  return {
    dispose(){small.release();field.release();work.release();},
    flow(counts,rows,cols,height=1,gap=0){
      if(![rows,cols].every(n=>Number.isInteger(n)&&n>0&&n<=128)||
         counts.length!==rows*cols||!Number.isFinite(height)||!Number.isFinite(gap)||
         !counts.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff))throw RangeError("Invalid flow table.");
      const n=counts.length,p=work.reserve(4*n);
      new Uint32Array(wasm.memory.buffer,p,n).set(counts);
      const out=p+n*4;
      if(!wasm.flow(p,n,rows,cols,height,gap,out,n*3))throw RangeError("Invalid flow dimensions.");
      return new Float32Array(wasm.memory.buffer,out,n*3).slice();
    },
    print({title,credit,span,zero=0,u,v,ink=0,paper=false}){
      if(!w||w!==h)throw RangeError("Relief prints require a square grid.");
      const encode=new TextEncoder(),name=encode.encode(title),source=encode.encode(credit);
      if(name.length>96||source.length>96)throw RangeError("Keep captions under 97 UTF-8 bytes.");
      let capacity=2*1024*1024;
      for(let attempt=0;attempt<2;attempt++){
        const p=work.reserve(capacity/4+48);
        new Uint8Array(wasm.memory.buffer,p,96).set(name);
        new Uint8Array(wasm.memory.buffer,p+96,96).set(source);
        const size=wasm.relief_svg(start,w*h,w,span,zero,u,v,ink,+paper,
          p,name.length,p+96,source.length,p+192,capacity);
        if(!size)throw Error("Cannot print these grid values.");
        if(size<=capacity)return new Uint8Array(wasm.memory.buffer,p+192,size).slice();
        capacity=Math.ceil(size/4)*4;
      }
      throw Error("The print exceeded the SVG buffer.");
    },
    ridge(seed,side) {
      const z = grid(side,side);
      if(!wasm.ridge(seed,side,start,z.length))throw Error("Cannot construct the ridge.");
      return z.slice();
    },
    envelope(side,batches) {
      const capacity=12*8192;
      grid(side,side).fill(0);
      const values=scratch(capacity);
      for(const group of batches) {
        if(group.length%12)throw RangeError("Expected whole triangles.");
        for(let i=0;i<group.length;i+=capacity){
          const batch=group.subarray(i,i+capacity);
          values.set(batch);
          if(!wasm.envelope(values.byteOffset,batch.length,side,start,side*side))
            throw RangeError("Invalid triangle data.");
        }
      }
      return new Float32Array(wasm.memory.buffer,start,side*side).slice();
    },
    setGrid(width,height,values) {
      if(width*height!==values.length)throw RangeError("Unexpected grid length.");
      grid(width,height).set(values);
    },
    height(x,y) { return wasm.height_at(start,w*h,w,h,x+.5,y+.5); },
    section(v) {
      if(!w)throw Error("Missing grid.");
      const out=scratch(4*w-2);
      if(!wasm.section(start,w*h,w,h,v,out.byteOffset,out.length))
        throw RangeError("Expected a normalized row.");
      return out.slice();
    },
    halftone(cols,rows) {
      if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<1||rows<1||cols>w||rows>h)
        throw RangeError("Expected a screen no larger than the input grid.");
      const out=scratch(cols*rows);
      if(!wasm.halftone(start,w*h,w,h,cols,rows,out.byteOffset,out.length))
        throw Error("Cannot bin the grid.");
      return out.slice();
    },
    pick(yaw,pitch,x,y) {
      if(!wasm.pick(start,w*h,w,h,yaw,pitch,x,y,base,3))return null;
      return new Float32Array(wasm.memory.buffer,base,3).slice();
    },
    camera(yaw,pitch) {
      wasm.orient(yaw,pitch,base,9);
      return new Float32Array(wasm.memory.buffer,base,9).slice();
    }
  };
}
