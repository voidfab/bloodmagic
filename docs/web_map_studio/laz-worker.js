// The optional codec is only fetched for compressed files. Decode in a
// disposable worker so cancellation releases both the input and WASM heap.
self.onmessage=async({data:{file,offset,total,recordBytes,stride}})=>{
  const fallback="Use the local LAS preparation tool in the guide.";
  try{
    const response=await fetch(new URL("./map_laz.wasm",import.meta.url));
    if(!response.ok)throw new Error("LAZ decoder unavailable. "+fallback);
    const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
    const {reserve,memory,decode}=instance.exports;
    const start=reserve(file.size);
    if(!start)throw new Error("LAZ file exceeds decoder limits. "+fallback);
    const bytes=new Uint8Array(memory.buffer,start,file.size);
    const reader=file.stream().getReader();
    let written=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      bytes.set(value,written);
      written+=value.byteLength;
    }
    if(written!==file.size)throw new Error("Incomplete LAZ file.");
    const ptr=decode(offset,total,recordBytes,stride);
    if(!ptr)throw new Error("Invalid or unsupported LASzip records. "+fallback);
    const n=Math.ceil(total/stride)*recordBytes;
    const records=new Uint8Array(memory.buffer,ptr,n).slice();
    self.postMessage({records},[records.buffer]);
  }catch(e){
    const error=e instanceof WebAssembly.RuntimeError || e instanceof RangeError
      ?"Could not decode these LAZ records. "+fallback:e.message;
    self.postMessage({error});
  }
};
