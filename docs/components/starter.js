import {crc32} from "./checksum.js";

// Assemble the version the reader is using. Never include a local signal,
// the licensed recording or files outside this explicit public manifest.
const files=[
  "LICENSE","starter.html","inspector.js",
  "light/controls.js","light/controls.d.ts",
  "light/signal-window.js","light/signal-window.d.ts",
  "light/field.js","light/field.d.ts",
  "light/spectral-map.js","light/spectral-map.d.ts",
  "light/instrument.js","light/shaders.js","light/renderer.js",
  "light/contours.js","light/umbra.wasm"
];
const readme=`BloodMagic light controls

From the extracted directory, start a static server with

    python3 -m http.server 8080 --bind 127.0.0.1

Open http://127.0.0.1:8080/ to inspect the generated sweep. Choose Open
data to load a single column of finite numbers from CSV or plain text.
The file stays in your browser. Reset returns to the sweep.

Choose the minimum or maximum to jump to the first matching sample.
Zoom to selection keeps the sample numbers from the full series.
Drag the lower strip to move the window. Full series restores context.

Edit inspector.js and replace the call to bind() with your own array of
uniformly spaced samples. Copy light/ intact to use the controls in
another project. No build step, framework or package manager is needed.

Guide    https://voidfab.github.io/bloodmagic/guides/?read=light-controls
API      https://voidfab.github.io/bloodmagic/api/bm_light_controls.html
Source   https://github.com/voidfab/bloodmagic/
License  MIT, see LICENSE
`;
const encoder=new TextEncoder();
const put=(a,i,n)=>a.setUint32(i,n,true);
const short=(a,i,n)=>a.setUint16(i,n,true);

// A small stored ZIP with fixed paths and DOS dates. Build the directory
// from the local headers so length, name and checksum stay identical.
export async function starter(read=async url=>{
  const res=await fetch(url);
  if (!res.ok) throw Error("Could not load "+url.pathname);
  return new Uint8Array(await res.arrayBuffer());
}) {
  const items=await Promise.all(files.map(async path=>({
    name:path==="starter.html"?"index.html":path,
    bytes:await read(new URL(path,import.meta.url))
  })));
  items.push({name:"README.txt",bytes:encoder.encode(readme)});
  const parts=[],directory=[];
  let offset=0,size=0;
  for (const {name,bytes} of items) {
    if (!bytes.length || bytes.length>2**20) throw Error("Invalid starter file "+name);
    const path=encoder.encode(name);
    const header=new DataView(new ArrayBuffer(30));
    put(header,0,0x04034b50);short(header,4,20);short(header,12,33);
    put(header,14,crc32(bytes));put(header,18,bytes.length);put(header,22,bytes.length);
    short(header,26,path.length);
    parts.push(header,path,bytes);
    const entry=new DataView(new ArrayBuffer(46));
    put(entry,0,0x02014b50);short(entry,4,20);
    new Uint8Array(entry.buffer).set(new Uint8Array(header.buffer,4),6);
    put(entry,42,offset);
    directory.push(entry,path);
    offset+=30+path.length+bytes.length;
    size+=46+path.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  put(end,0,0x06054b50);short(end,8,items.length);short(end,10,items.length);
  put(end,12,size);put(end,16,offset);
  return new Blob([...parts,...directory,end],{type:"application/zip"});
}

export async function downloadStarter() {
  const url=URL.createObjectURL(await starter());
  const link=document.createElement("a");
  link.href=url;
  link.download="bloodmagic-light-controls.zip";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
