// One short-lived worker per track. Releasing the instance also releases
// its linear memory, including the complete interleaved stereo buffer.
self.onmessage = ({data:{module,channels}}) => {
  try {
    const api=new WebAssembly.Instance(module,{}).exports;
    const frames=channels?channels[0].length:96*48000;
    const samples=2*frames, readings=Math.ceil(frames/800)*6;
    const bins=Math.min(16384,frames);
    const columns=Math.min(1536,Math.ceil(frames/1024)+1);
    const bands=columns*1025;
    const n=samples+readings+bins*2+bands;
    const p=api.blood_alloc(n*4,8)>>>0;
    if (!p) throw Error("Insufficient memory for this audio file.");
    if (!channels && !api.music(p,samples)) throw Error("Could not generate the performance.");
    const pcm=new Float32Array(api.memory.buffer,p,samples);
    const left=channels?.[0]??new Float32Array(frames);
    const right=channels?.[1]??(channels?left:new Float32Array(frames));
    if (channels) {
      for (let i=0;i<frames;i++) {pcm[2*i]=left[i];pcm[2*i+1]=right[i];}
    } else {
      for (let i=0;i<frames;i++) {left[i]=pcm[2*i];right[i]=pcm[2*i+1];}
    }
    const v=p+4*samples, e=v+4*readings;
    if (!api.analyze(p,samples,v,readings) || !api.envelope(p,samples,e,2*bins)) {
      throw Error("Could not analyze the audio.");
    }
    const spectral=e+8*bins;
    if (!api.spectrum(p,samples,columns,spectral,bands)) throw Error("Could not resolve the spectrum.");
    const spectrum=new Float32Array(api.memory.buffer,spectral,bands).slice();
    const meters=new Float32Array(api.memory.buffer,v,readings).slice();
    const waveform=new Float32Array(api.memory.buffer,e,2*bins).slice();
    const transfer=new Set([left.buffer,right.buffer,meters.buffer,waveform.buffer,spectrum.buffer]);
    self.postMessage({left,right,meters,waveform,spectrum,columns},[...transfer]);
  } catch (e) { self.postMessage({error:e.message}); }
};
