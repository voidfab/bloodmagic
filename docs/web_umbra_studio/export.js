import {crc32} from "../components/checksum.js";

export function save(blob,name) {
  if (!blob) throw Error("This image size is unavailable.");
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

// Keep the source with exports even when they are separated from the
// studio. Local recordings never contribute filenames or metadata here.
const title='Audio from "The Big Empty" near Saturn';
const credit="NASA and The University of Iowa";
const license="(c) 2017 The University of Iowa, CC BY 3.0 https://creativecommons.org/licenses/by/3.0/";
const source="https://space.physics.uiowa.edu/space-audio/cassini/rev271rpx/";

function infoChunk(start,end,gain) {
  const change="Resampled to 48 kHz stereo PCM16, "+start.toFixed(4)+" to "+end.toFixed(4)+
    " seconds, "+(gain>0?(20*Math.log10(gain)).toFixed(1)+" dB":"muted")+".";
  const fields=[["INAM",title],["IART",credit],["ICOP",license],["ISRC",source],["ICMT",change],["ISFT","BloodMagic Umbra"]];
  const data=[...new TextEncoder().encode("LIST    INFO")];
  for (const [id,value] of fields) {
    const text=new TextEncoder().encode(value+"\0");
    const n=text.length;
    data.push(...new TextEncoder().encode(id),n&255,n>>8,0,0,...text);
    if (n%2) data.push(0);
  }
  const list=new Uint8Array(data);
  new DataView(list.buffer).setUint32(4,list.length-8,true);
  return list;
}

async function png(canvas,cassini) {
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if (!blob || !cassini) return blob;
  // Insert one ancillary tEXt chunk immediately before IEND.
  const bytes=new TextEncoder().encode("Description\0Visualization of "+title+". "+credit+". "+license+". "+source);
  const chunk=new Uint8Array(bytes.length+12),view=new DataView(chunk.buffer);
  view.setUint32(0,bytes.length);
  chunk.set([116,69,88,116],4);
  chunk.set(bytes,8);
  view.setUint32(chunk.length-4,crc32(chunk.subarray(4,-4)));
  return new Blob([blob.slice(0,-12),chunk,blob.slice(-12)],{type:"image/png"});
}

export function wave(track,first,last,gain,cassini=false) {
  if (!Number.isFinite(gain) || gain<0 || !Number.isFinite(last-first) ||
      track.left.length!==track.right.length) throw RangeError("Invalid output range or gain.");
  const a=Math.max(0,Math.round(first*48000)),b=Math.min(track.left.length,Math.round(last*48000));
  if (b<=a) throw Error("Select a longer interval.");
  const size=(b-a)*4;
  const metadata=cassini?infoChunk(a/48000,b/48000,gain):new Uint8Array();
  const bytes=new DataView(new ArrayBuffer(44+size+metadata.length));
  new Uint8Array(bytes.buffer,44+size).set(metadata);
  const word=(offset,n)=>bytes.setUint32(offset,n,true);
  const short=(offset,n)=>bytes.setUint16(offset,n,true);
  const text=(offset,s)=>{for(let i=0;i<s.length;i++)bytes.setUint8(offset+i,s.charCodeAt(i));};
  text(0,"RIFF");word(4,bytes.byteLength-8);text(8,"WAVEfmt ");word(16,16);short(20,1);
  short(22,2);word(24,48000);word(28,192000);short(32,4);short(34,16);text(36,"data");word(40,size);
  const sample=x=>Math.max(-32768,Math.min(32767,Math.round(x*gain*32768)));
  for (let i=a;i<b;i++) {
    bytes.setInt16(44+(i-a)*4,sample(track.left[i]),true);
    bytes.setInt16(46+(i-a)*4,sample(track.right[i]),true);
  }
  return new Blob([bytes],{type:"audio/wav"});
}

export async function still(field,scope,spectrum,paint,cassini=false) {
  if (!spectrum.hidden) {
    if (!spectrum.matrix) throw Error("Wait for audio analysis to finish.");
    const scale=3840/Math.max(spectrum.clientWidth,spectrum.clientHeight);
    const frame=document.createElement("canvas");
    frame.width=Math.round(spectrum.clientWidth*scale);
    frame.height=Math.round(spectrum.clientHeight*scale);
    spectrum.paint(frame.getContext("2d"),frame.width,frame.height,scale,{ink:"#f3f2eb",hot:"#ff713d"});
    spectrum.invalidate();
    return png(frame,cassini);
  }
  const result=document.createElement("canvas");
  const rects=[field,scope].filter(x=>x.clientWidth>0 && x.clientHeight>0).map(x=>x.getBoundingClientRect());
  const left=Math.min(...rects.map(r=>r.left)),top=Math.min(...rects.map(r=>r.top));
  const w=Math.max(...rects.map(r=>r.right))-left,h=Math.max(...rects.map(r=>r.bottom))-top;
  const scale=3840/Math.max(w,h);
  result.width=Math.round(w*scale);result.height=Math.round(h*scale);
  const g=result.getContext("2d",{alpha:false});
  paint(scale);
  for (const target of [field,scope]) {
    const r=target.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    g.drawImage(target.canvas??target,Math.round((r.left-left)*scale),Math.round((r.top-top)*scale),
      Math.round(r.width*scale),Math.round(r.height*scale));
  }
  return png(result,cassini);
}
