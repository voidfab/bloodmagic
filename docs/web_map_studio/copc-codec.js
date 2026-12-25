// Each call decodes one LAZ chunk. Keep the reusable WASM heap inside a
// disposable worker. The prefix and the compressed bytes are read-only.
export function decodeNode(codec,prefix,chunk,count){
  const size=new DataView(prefix.buffer,prefix.byteOffset,prefix.byteLength).getUint16(105,true);
  const n=prefix.length+chunk.length;
  const at=codec.reserve(n);
  if(!at)throw Error("Point block exceeds the decoder limit.");
  const data=new Uint8Array(codec.memory.buffer,at,n);
  data.set(prefix);
  data.set(chunk,prefix.length);
  const out=codec.decode_node(prefix.length,count,size);
  if(!out)throw Error("Inconsistent COPC node size, layout or point count.");
  return new Uint8Array(codec.memory.buffer,out,size*count).slice();
}

export function pointDecoder(prefix,signal){
  signal?.throwIfAborted();
  const worker=new Worker(new URL("./copc-worker.js",import.meta.url),{type:"module"});
  let pending,failed;
  const close=(err)=>{
    worker.terminate();
    signal?.removeEventListener("abort",cancel);
    failed=err??new Error("The point reader is closed.");
    pending?.reject(failed);pending=null;
  };
  const cancel=()=>close(signal.reason);
  signal?.addEventListener("abort",cancel,{once:true});
  worker.onerror=e=>close(Error(e.message||"Point reader unavailable."));
  worker.onmessage=({data})=>{
    if(data.error){close(Error(data.error));return;}
    pending?.resolve(data.raw);pending=null;
  };
  worker.postMessage({prefix});
  return {
    close,
    async decode(chunk,count){
      if(failed)throw failed;
      if(pending)throw Error("Finish reading the current block first.");
      return new Promise((resolve,reject)=>{
        pending={resolve,reject};
        worker.postMessage({chunk,count},[chunk.buffer]);
      });
    }
  };
}
