const rate=48000;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Keep analysis and decoding independent of the playback device. In
// particular opening a studio or importing a track never enables sound.
export async function decode(file) {
  if (!file.size || file.size>64*1024*1024) throw Error("Choose an audio file up to 64 MiB.");
  let buffer;
  try {
    buffer=await new OfflineAudioContext(2,1,rate).decodeAudioData(await file.arrayBuffer());
  } catch {throw Error("The browser could not decode this audio. Try a PCM WAV file.");}
  if (buffer.duration<.25 || buffer.duration>300 || buffer.numberOfChannels>2) {
    throw Error("Use a mono or stereo recording between ¼ second and five minutes.");
  }
  return Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());
}

export function prepare(module,channels,signal) {
  let abort;
  const worker=new Worker(new URL("./score-worker.js",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    abort=()=>reject(new DOMException("Cancelled","AbortError"));
    if (signal.aborted) return abort();
    signal.addEventListener("abort",abort,{once:true});
    worker.onerror=e=>reject(Error(e.message||"Could not start the audio worker."));
    worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
    worker.postMessage({module,channels},(channels||[]).map(x=>x.buffer));
  }).finally(()=>{signal.removeEventListener("abort",abort);worker.terminate();});
}

// This transport owns a single looping source. All reads use its device
// clock when enabled, including a seek while playing or changing a loop.
export class Transport {
  active=false;
  sound=false;
  position=0;
  start=0;
  end=96;
  duration=96;
  gain=1;
  get clock() { return this.sound?this.context.currentTime:performance.now()/1000; }
  now() {
    if (!this.active) return this.position;
    const u=this.position+this.clock-this.epoch;
    return u<this.end ? Math.max(0,u) : this.start+(u-this.start)%(this.end-this.start);
  }
  setTrack(track,reset=true) {
    const t=this.now();
    this.buffer=null;
    this.track=track;
    this.duration=track.left.length/rate;
    if (reset) { this.start=0;this.end=this.duration; }
    this.seek(reset?0:t);
  }
  setGain(db) {
    this.gain=Math.pow(10,db/20);
    if (this.sound && this.output) this.output.gain.setTargetAtTime(this.gain,this.context.currentTime,.009);
  }
  async setSound(enabled) {
    if (enabled) {
      if (!this.context) {
        this.context=new AudioContext({sampleRate:rate});
        this.output=this.context.createGain();
        this.output.gain.value=this.gain;
        this.output.connect(this.context.destination);
      }
      await this.context.resume();
    }
    const t=this.now();
    this.sound=enabled;
    if (!enabled && this.output) {
      this.output.gain.cancelScheduledValues(this.context.currentTime);
      this.output.gain.value=0;
    } else if (enabled) this.output.gain.value=this.gain;
    this.seek(t);
  }
  pause() {
    this.position=this.now();
    this.active=false;
    this.stopSource();
  }
  play() {
    if (this.active) return;
    this.active=true;
    this.seek(this.position>=this.end || this.position<this.start?this.start:this.position);
  }
  seek(t) {
    this.stopSource();
    this.position=clamp(t,0,this.duration);
    if (this.active && (this.position>=this.end || this.position<this.start)) this.position=this.start;
    if (!this.active) return;
    if (this.sound && this.track) {
      const ctx=this.context;
      if (!this.buffer) {
        this.buffer=ctx.createBuffer(2,this.track.left.length,rate);
        this.buffer.copyToChannel(this.track.left,0);
        this.buffer.copyToChannel(this.track.right,1);
      }
      this.source=ctx.createBufferSource();
      this.source.buffer=this.buffer;
      this.source.loop=true;
      this.source.loopStart=this.start;this.source.loopEnd=this.end;
      this.source.connect(this.output);
      this.epoch=this.clock;
      this.source.start(0,this.position);
    } else this.epoch=this.clock;
  }
  stopSource() {
    if (!this.source) return;
    this.source.stop();
    this.source.disconnect();
    this.source=null;
  }
  voice(pcm) {
    if (!this.sound) return;
    const ctx=this.context,n=pcm.length/2;
    const voice=ctx.createBufferSource();
    voice.buffer=ctx.createBuffer(2,n,rate);
    const l=voice.buffer.getChannelData(0),r=voice.buffer.getChannelData(1);
    for (let i=0;i<n;i++) {l[i]=pcm[2*i];r[i]=pcm[2*i+1];}
    voice.connect(this.output);
    voice.start();
  }
}

export function reading(track,time) {
  if (!track) return {l:0,r:0,rms:0,balance:0,phase:0,edge:0};
  const a=track.meters;
  const k=Math.min(a.length-6,Math.floor(time*60)*6);
  return {l:a[k],r:a[k+1],rms:a[k+2],balance:a[k+3],phase:a[k+4],edge:a[k+5]};
}

export function strongest(track) {
  const a=track.meters;
  let index=0,peak=0;
  for (let k=0;k<a.length;k+=6) {
    const x=Math.max(a[k],a[k+1]);
    if (x>peak) {peak=x;index=k;}
  }
  return {time:index/360,peak};
}
