// Supply the fast-start header from Blood. Leave the encoded picture
// bytes in the browser, outside the WebAssembly heap.
export function movieHeader(wasm,width,height,fps,config,sizes,keys) {
  const align = n => Math.ceil(n/8)*8;
  const a = align(config.length), b = align(sizes.length*4), c = align(keys.length*4);
  const limit = 2048+a+b+c, total = a+b+c+limit;
  const address = wasm.blood_alloc(total,8) >>> 0;
  if (!address) throw Error("Could not reserve a video header.");
  try {
    const lengths = address+a, sync = lengths+b, out = sync+c;
    new Uint8Array(wasm.memory.buffer,address,config.length).set(config);
    new Uint32Array(wasm.memory.buffer,lengths,sizes.length).set(sizes);
    new Uint32Array(wasm.memory.buffer,sync,keys.length).set(keys);
    const bytes = wasm.movie(width,height,fps,address,config.length,lengths,sizes.length,sync,keys.length,out,limit);
    if (!bytes || bytes>limit) throw Error("The browser produced an unsupported AVC configuration.");
    return new Uint8Array(wasm.memory.buffer,out,bytes).slice();
  } finally {
    wasm.blood_free(address,total);
  }
}

async function moduleForFilm() {
  const response = await fetch(new URL("./film.wasm",import.meta.url));
  if (!response.ok) throw Error("Could not load the MP4 writer.");
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer(),{});
  return instance.exports;
}

async function encoderSettings(width,height,fps) {
  const config = {
    codec:"avc1.42E028",width,height,framerate:fps,bitrate:Math.min(18e6,width*height*10),
    // Constrained baseline keeps decode and presentation order identical.
    avc:{format:"avc"},latencyMode:"quality",
  };
  if (!window.VideoEncoder || !window.VideoFrame) return null;
  const result = await VideoEncoder.isConfigSupported(config);
  return result.supported ? config : null;
}

export async function encodeVideo(canvas,fps,count,draw,progress,signal) {
  const {width,height} = canvas;
  const [config,wasm] = await Promise.all([encoderSettings(width,height,fps),moduleForFilm()]);
  if (!config) throw Error("This browser cannot encode H.264 at this resolution.");
  const timestamps = i => Math.round(i*1e6/fps);
  let record, failure, bytes = 0;
  const pictures = [], lengths = [], keys = [];
  const encoder = new VideoEncoder({
    output(chunk,meta) {
      if (failure || signal.aborted) return;
      // WebKit can round the microsecond timestamp down by one tick.
      // A real gap or reordering is about 33,333 ticks at 30 fps.
      if (Math.abs(chunk.timestamp-timestamps(pictures.length)) > 2) {
        failure = Error("The encoder dropped or reordered frames. Try a different browser.");
        return;
      }
      if (meta.decoderConfig?.description) {
        const current = new Uint8Array(meta.decoderConfig.description);
        if (record && (current.length !== record.length || current.some((n,i) => n !== record[i]))) {
          failure = Error("The browser changed encoding settings during the clip.");
          return;
        }
        record = current.slice();
      }
      bytes += chunk.byteLength;
      if (bytes > 128*1024*1024) {
        failure = Error("Clip exceeds 128 MiB. Try a shorter duration.");
        return;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      pictures.push(data);
      lengths.push(data.length);
      if (chunk.type === "key") keys.push(pictures.length);
    },
    error(error) { failure = error; },
  });
  const check = () => {
    signal.throwIfAborted();
    if (failure) throw failure;
  };
  try {
    check();
    encoder.configure(config);
    for (let i=0; i<count; ++i) {
      check();
      draw(i);
      const time = timestamps(i);
      const frame = new VideoFrame(canvas,{timestamp:time,duration:timestamps(i+1)-time});
      try { encoder.encode(frame,{keyFrame:i%fps===0}); }
      finally { frame.close(); }
      // Yield to input, bound the queue, and let the preview repaint even
      // when the drawing is much faster than the hardware encoder.
      if (i%3===0 || i+1===count) {
        progress(i+1,count);
        await new Promise(r => setTimeout(r,0));
      }
      if (encoder.encodeQueueSize>12) await encoder.flush();
    }
    check();
    await encoder.flush();
    check();
    if (pictures.length !== count || !record || keys[0] !== 1) throw Error("Incomplete H.264 recording.");
    const header = movieHeader(wasm,width,height,fps,record,lengths,keys);
    return new Blob([header,...pictures],{type:"video/mp4"});
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
