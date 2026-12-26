// Run with node --test scripts/check_umbra_studio.mjs
import {test,after} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {starter} from "../docs/components/starter.js";
import {crc32} from "../docs/components/checksum.js";
import {kernel} from "../docs/components/light/instrument.js";
import {Transport,strongest,reading} from "../docs/web_umbra_studio/player.js";
import {wave} from "../docs/web_umbra_studio/export.js";

const resource=file=>readFileSync(new URL("../docs/"+file,import.meta.url));
const mod=new WebAssembly.Module(resource("components/light/umbra.wasm"));
const lens=kernel(mod);
after(()=>lens.dispose());
const close=(a,b,epsilon=1e-5)=>assert(Math.abs(a-b)<epsilon,a+" versus "+b);

test("shipped optical kernel has no imports, no clock and no discontinuity at the seam",()=>{
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  assert.match(lens.source,/Photon bmPhoton/);
  assert.match(lens.source,/Photon bmMeasured/);
  const frame=t=>lens.scene(t,720,480,1300000,128,20);
  const a=frame(0).grid.slice();
  assert.notDeepEqual(a,frame(45).grid);
  assert.deepEqual(a,frame(96).grid);
  assert.throws(()=>frame(-.0001),RangeError);
  assert.throws(()=>lens.scene(1,120,100,100,127,8),RangeError);
  assert.throws(()=>lens.scene(1,120,100,100,1024,2048),RangeError);
  const b=lens.dial({cursor:.5,origin:0,aperture:1},256,64000,128,42);
  close(b.controls[35],.5);
  assert(b.grid.every(Number.isFinite));
});

test("continuous display and stepped input use the same physical scale",()=>{
  const state={min:-3600,max:3600,step:1,value:12};
  assert.equal(lens.adjust(state,0,-11.7),-12);
  assert.equal(lens.adjust(state,1,.25),-1800);
  assert.equal(lens.adjust(state,2,0),0);
  assert.equal(lens.adjust(state,2,-Math.PI),3600);
  assert.equal(lens.adjust(state,3,-60),-48);
  close(lens.adjust(state,4,12.5),.5+12.5/7200);
  const input=Float32Array.of(1,0,100,3,4,5,-99);
  assert.deepEqual([...lens.envelope(input,2)],[0,100,-99,5]);
  assert.throws(()=>lens.envelope([NaN,20],2),RangeError);
});

test("measurements alter optical gain, rotation and motion without changing the sheet",()=>{
  const args=[25,600,600,130000,128,24];
  const a=lens.scene(...args),c=a.controls.slice(),m=a.grid.slice();
  const info={rms:.25,balance:.35,phase:-.4,edge:.05,gain:1,amount:1};
  const b=lens.scene(...args,info);
  assert(b.controls[0]>c[0] && b.controls[7]>c[7] && b.controls[13]>c[13]);
  assert.deepEqual(m,b.grid);
  assert.deepEqual(lens.scene(...args,{...info,amount:0}).controls,c);
  assert.throws(()=>lens.scene(...args,{...info,phase:2}),RangeError);
});

test("stereo spectra retain a known tone in opposite channels and drive the relief",()=>{
  const api=new WebAssembly.Instance(mod).exports;
  const n=8192,cols=4,bins=1025,size=cols*bins;
  const base=api.blood_alloc(4*(n+size),8);
  const samples=new Float32Array(api.memory.buffer,base,n);
  for (let i=0;i<n;i+=2) {
    samples[i]=.75*Math.sin(Math.PI*i*40/2048);
    samples[i+1]=-samples[i];
  }
  const out=base+n*4;
  assert.equal(api.spectrum(base,n,cols,out,size),1);
  const values=new Float32Array(api.memory.buffer,out,size);
  close(values[bins+40],.75);
  assert(values[bins+39]<.38);
  const opts={times:cols,bins,top:128,floor:-90,ceiling:-18,depth:.8,skew:.1,values};
  const result=lens.relief(opts,1024,660,450000,128,4);
  assert(result.controls[35]<0 && result.grid.every(Number.isFinite));
  assert.throws(()=>lens.relief({...opts,bins:0},1024,660,450000,128,4));
  api.blood_free(base,4*(n+size));
});

test("the score is finite, below full scale and agrees with its meter track",()=>{
  const api=new WebAssembly.Instance(mod).exports;
  const samples=48000*96*2,count=96*60*6;
  const p=api.blood_alloc(4*(samples+count),8)>>>0;
  assert.equal(api.music(p,samples),1);
  assert.equal(api.analyze(p,samples,p+4*samples,count),1);
  const pcm=new Float32Array(api.memory.buffer,p,samples);
  let peak=0,energy=0;
  for (const s of pcm) {peak=Math.max(peak,Math.abs(s));energy+=s*s;}
  assert(peak<.95 && peak>.5);
  assert(Math.abs(pcm[0]-pcm[samples-2])<.015);
  assert(Math.sqrt(energy/samples)>.05);
  const track={meters:new Float32Array(api.memory.buffer,p+samples*4,count)};
  const at=strongest(track);
  close(at.peak,peak);
  close(Math.max(reading(track,at.time).l,reading(track,at.time).r),peak);
  assert(track.meters.every(Number.isFinite));
  const note=lens.strike(40,3,-.45);
  assert(note.length===384000 && note.some(v=>Math.abs(v)>.05));
  assert(note.every(Number.isFinite));
  assert.throws(()=>lens.strike(40,5,0));
  api.blood_free(p,4*(samples+count));
});

test("loop and gain survive PCM export and saturate at signed 16-bit endpoints",async()=>{
  const track={left:[0,.25,-1,1,0],right:[0,-.25,1,-1,0]};
  const data=Buffer.from(await wave(track,1/48000,4/48000,2).arrayBuffer());
  assert.equal(data.toString("ascii",0,4),"RIFF");
  assert.equal(data.readUInt32LE(4),data.length-8);
  assert.equal(data.toString("ascii",8,12),"WAVE");
  assert.equal(data.readUInt32LE(24),48000);
  assert.equal(data.readUInt32LE(40),12);
  assert.deepEqual(Array.from({length:6},(_,i)=>data.readInt16LE(44+2*i)),
    [16384,-16384,-32768,32767,32767,-32768]);
  assert.throws(()=>wave(track,.1,.1,1));
});

test("a changed loop wraps on the transport clock and a pause freezes it",()=>{
  let t=100;
  const p=new Transport();
  Object.defineProperty(p,"clock",{get:()=>t});
  p.start=2;p.end=5;
  p.seek(2.5);p.play();
  t+=5;close(p.now(),4.5);
  t+=2;close(p.now(),3.5);
  p.pause();t+=12;close(p.now(),3.5);
  p.seek(85);p.play();close(p.now(),2);
});

test("the attributed RPWS example is byte-identical to the University of Iowa source",()=>{
  const clip=resource("web_umbra_studio/data/rev271.wav");
  assert.equal(createHash("sha256").update(clip).digest("hex"),"ee89e5bcfe0ca49ffd148caedd15a73c902da91ebe1d597fdd71a2b57fd722e3");
  assert.equal(clip.readUInt32LE(24),27778);
  assert.equal(clip.readUInt16LE(22),1);
});

test("the credit follows a trimmed recording without changing the PCM or tagging user recordings",async()=>{
  const samples=new Float32Array(24000).fill(.5);
  const track={left:samples,right:samples};
  const raw=Buffer.from(await wave(track,.25,.5,.5).arrayBuffer());
  const credited=Buffer.from(await wave(track,.25,.5,.5,true).arrayBuffer());
  assert.equal(raw.length,44+48000);
  assert.equal(credited.readUInt32LE(4),credited.length-8);
  assert.equal(credited.readUInt32LE(40),48000);
  assert.deepEqual(credited.subarray(44,raw.length),raw.subarray(44));
  const list=credited.subarray(raw.length);
  assert.equal(list.readUInt32LE(4),list.length-8);
  assert.equal(list.toString("ascii",0,4),"LIST");
  assert.equal(list.toString("ascii",8,12),"INFO");
  for (let i=12;i<list.length;) {
    const n=list.readUInt32LE(i+4);
    assert.equal(list[i+8+n-1],0);i+=8+n+(n%2);
    assert(i<=list.length);
  }
  assert.match(list.toString(),/CC BY 3.0/);
  assert.match(list.toString(),/0.2500 to 0.5000 seconds, -6.0 dB/);
  assert.throws(()=>wave(track,NaN,.1,1));
})

test("the starter contains exactly the public modules, types, runnable example and license",async()=>{
  const expected=["LICENSE","index.html","inspector.js","README.txt",
    ...["controls.js","controls.d.ts","field.js","field.d.ts","signal-window.js","signal-window.d.ts",
      "spectral-map.js","spectral-map.d.ts","renderer.js","shaders.js","instrument.js","contours.js",
      "umbra.wasm"].map(f=>"light/"+f)];
  assert.equal(crc32(Buffer.from("123456789")),0xcbf43926);
  const build=async()=>Buffer.from(await (await starter(url=>readFileSync(url))).arrayBuffer());
  const zip=await build();
  assert.deepEqual(zip,await build());
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12),expected.length);
  let dir=zip.readUInt32LE(zip.length-6),offset=0;
  const entries=[];
  for (let i=0;i<expected.length;i++) {
    assert.equal(zip.readUInt32LE(offset),0x04034b50);
    assert.equal(zip.readUInt32LE(dir),0x02014b50);
    assert.equal(zip.readUInt32LE(dir+42),offset);
    assert.deepEqual(zip.subarray(dir+6,dir+32),zip.subarray(offset+4,offset+30));
    const n=zip.readUInt16LE(offset+26);
    const name=zip.toString("utf8",offset+30,offset+30+n);
    assert.equal(zip.toString("utf8",dir+46,dir+46+n),name);
    assert(expected.includes(name));
    const start=offset+30+n, end=start+zip.readUInt32LE(offset+18);
    const bytes=zip.subarray(start,end);
    assert.equal(crc32(bytes),zip.readUInt32LE(offset+14));
    if (name==="README.txt") assert.match(bytes.toString(),/python3 -m http.server/);
    else if (name==="LICENSE") assert.deepEqual(bytes,readFileSync(new URL("../LICENSE",import.meta.url)));
    else assert.deepEqual(bytes,resource("components/"+(name==="index.html"?"starter.html":name)));
    entries.push(name);
    offset=end;dir+=46+n;
  }
  assert.deepEqual(entries.sort(),expected.sort());
  assert.equal(offset,zip.readUInt32LE(zip.length-6));
  assert.equal(dir,zip.length-22);
  await assert.rejects(starter(()=>new Uint8Array(0)),/Invalid starter file/);
});
