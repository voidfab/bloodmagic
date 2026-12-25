// Each open layer owns an LRU of compressed source ranges. A window owns
// the cancellation signal and the transfer limit for just that request.
// Cached bytes stay immutable even for codecs with in-place prediction.
import {RangeSource} from "./pmtiles.js";

const MiB=1024*1024;
export const maxRange=32*MiB;
export function check(ok,reason){
  if(!ok)throw new Error(reason);
}

export class SurveySource{
  constructor(input,{cache=8*MiB,sample=false,immutable=false}={}){
    const local=input instanceof Blob||input instanceof Uint8Array;
    if(!local){
      const u=new URL(input);
      check((u.protocol==="https:"||u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname))
        &&!u.username&&!u.password,"Enter an HTTPS survey URL without a username or password.");
      u.hash="";
      input=u.href;
    }
    // The example has its own range cache. A new index after a Pages
    // deployment must not inherit an older partial browser response.
    this.reader=new RangeSource(input,null,sample?4*MiB:0,sample?"no-store":"default",{immutable});
    this.name=local?input.name||"Local file":new URL(input).pathname.split("/").pop()||"Remote file";
    this.local=local;
    this.limit=cache;
    this.received=0;this.bytes=0;this.cache=new Map();
  }
  get size(){return this.reader.size;}
  remember(at,bytes){
    const n=bytes.byteLength;
    if(n>this.limit||this.reader.buffer)return;
    if(this.cache.has(at)){
      this.bytes-=this.cache.get(at).length;this.cache.delete(at);
    }
    while(this.bytes+n>this.limit||this.cache.size>=512){
      const [key,old]=this.cache.entries().next().value;
      this.bytes-=old.length;this.cache.delete(key);
    }
    this.cache.set(at,bytes);this.bytes+=n;
  }
  hit(at,n){
    for(const [start,buf] of this.cache){
      if(start>at||start+buf.length<at+n)continue;
      this.cache.delete(start);this.cache.set(start,buf);
      return buf.subarray(at-start,at-start+n);
    }
    return null;
  }
  async open(options={}){
    const io=this.window(options);
    const n=Math.min(this.size??16384,16384);
    check(n>0,"Empty survey file.");
    const lead=await io.load(0,n,true);
    check(this.size>=lead.length&&Number.isSafeInteger(this.size),"Invalid survey length.");
    return io;
  }
  window({signal,limit=64*MiB,progress=()=>{}}={}){
    let spent=0,reads=0,reused=0;
    const file=this;
    const checkRange=(at,n)=>{
      signal?.throwIfAborted();
      check(Number.isSafeInteger(at)&&at>=0&&Number.isSafeInteger(n)&&n>0&&n<=maxRange&&
        at<=file.size-n,"Invalid or oversized survey range.");
    };
    const hit=(at,n)=>{
      checkRange(at,n);
      const r=file.reader.buffer?.subarray(at,at+n)??file.hit(at,n);
      if(r)reused+=n;
      return r;
    };
    const stats=()=>({bytes:spent,reads,reused,size:file.size,resident:file.bytes+(file.reader.buffer?.length??0)});
    const load=async(at,n,initial=false)=>{
      if(!initial)checkRange(at,n);
      check(spent+n<=limit&&reads<1024,"Survey transfer budget reached. Zoom in or use a coarser level.");
      spent+=n;reads++;
      const buf=await file.reader.read(at,n,initial,signal);
      file.received+=initial?file.reader.buffer?.length??buf.length:buf.length;
      signal?.throwIfAborted();
      if(initial){
        spent=file.reader.buffer?.length??buf.length;
        check(spent<=limit,"Survey exceeds the transfer budget.");
      }
      check(buf.length>0&&(initial||buf.length===n),"Truncated survey range.");
      file.remember(at,buf);
      progress(stats());
      return buf;
    };
    const read=async(at,n)=>{
      const data=hit(at,n)??await load(at,n);
      return Uint8Array.from(data);
    };
    // Group adjacent blocks without fetching distant portions of the file.
    // The result is in caller order, regardless of request completion order.
    const many=async ranges=>{
      const blocks=[],output=new Array(ranges.length);
      let size=0;
      ranges.forEach(({at,n},i)=>{
        size+=n;
        check(size<=maxRange,"Read fewer survey blocks in one batch.");
        const cached=hit(at,n);
        if(cached)output[i]=Uint8Array.from(cached);else blocks.push({at,n,i});
      });
      const jobs=[];
      for(const b of blocks.sort((a,b)=>a.at-b.at)){
        const last=jobs.at(-1);
        if(last&&last.end<=b.at&&b.at-last.end<=128&&b.at+b.n-last.start<=MiB){
          last.end=b.at+b.n;last.parts.push(b);
        }else jobs.push({start:b.at,end:b.at+b.n,parts:[b]});
      }
      let next=0;
      await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{
        while(next<jobs.length){
          const {start,end,parts}=jobs[next++];
          const data=await load(start,end-start);
          for(const b of parts)output[b.i]=data.slice(b.at-start,b.at+b.n-start);
        }
      }));
      return output;
    };
    return {name:file.name,get size(){return file.size;},signal,read,many,stats,load};
  }
}
