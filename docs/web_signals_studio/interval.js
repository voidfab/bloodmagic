import {nearestRecord,sample,timestamp} from "./observations.js";

// A station clock is the sorted union of its channels. A missing observation
// and a channel with no record at this instant are different conditions.
export function exactReading(channel,time) {
  const i=nearestRecord(channel,time);
  return Number(channel.times[i])===time?sample(channel,i):null;
}

export function comparison(kernel,channel,start,end,index) {
  const a=exactReading(channel,start),b=exactReading(channel,end);
  const stats=index?index.stats(start,end):kernel.envelope(channel,start,end,1);
  const change=Number.isFinite(a?.value)&&Number.isFinite(b?.value)?b.value-a.value:null;
  return {
    a,b,change:Number.isFinite(change)?change:null,
    count:stats.count,missing:stats.missing,gaps:stats.gaps,
    low:stats.count?sample(channel,stats.low):null,
    high:stats.count?sample(channel,stats.high):null,
  };
}

// Choose the nearest clock stop to each limit. A narrow view may contain
// only one timestamp. Expand by one adjacent stop so both handles work.
export function clockRange(clock,from,until) {
  if (clock.length<2) return null;
  const series={times:clock};
  let a=nearestRecord(series,from),b=nearestRecord(series,until);
  if (a===b) {
    if (b+1<clock.length) b++;
    else a--;
  }
  return [clock[a],clock[b]];
}

// Plain times stay on the selected UTC day. A pasted ISO timestamp
// may supply an explicit offset, just like a row of station data.
export function parseTimeLimit(input,current) {
  const text=input.trim();
  const date=new Date(current).toISOString().slice(0,10);
  const full=/^\d\d:/.test(text)?date+"T"+text:text.replace(" ","T");
  return timestamp(/(?:Z|[+-]\d\d:\d\d)$/.test(full)?full:full+"Z");
}

export function rayToPeak(channel,reference,peak) {
  if (!peak || !Number.isFinite(reference)) return null;
  const r=sample(channel,nearestRecord(channel,reference));
  if (!Number.isFinite(r.value) || Math.abs(r.t-reference)>channel.interval/2 || r.t===peak.t) return null;
  return [Math.min(r.t,peak.t),Math.max(r.t,peak.t)];
}
