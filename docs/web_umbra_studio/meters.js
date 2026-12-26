export const level=x=>x>0?20*Math.log10(x):-Infinity;
export const decibels=x=>x>1e-5?level(x).toFixed(1):"−∞";
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const pad=x=>String(x).padStart(2,"0");
export function clock(seconds,precise=true) {
  const ticks=Math.round(seconds*100);
  return pad(Math.floor(ticks/6000))+":"+pad(Math.floor(ticks/100)%60)+(precise?"."+pad(ticks%100):"");
}

export function showMeter(channel,value) {
  const db=level(value),out=channel.querySelector("output");
  channel.querySelector("i").style.setProperty("--cut",100-100*clip((db+54)/57,0,1)+"%");
  out.textContent=decibels(value);
  out.classList.toggle("clip",value>1);
}

// Mid/side plot of the latest 100 ms at the playhead. The window
// stays inside the track, even before the first complete 100 ms.
export function drawScope(canvas,track,t,phase=0) {
  const g=canvas.getContext("2d",{alpha:false});
  const w=canvas.width,h=canvas.height;
  const radius=Math.min(.39*w,.34*h);
  g.fillStyle="#030608";g.fillRect(0,0,w,h);
  g.save();
  g.translate(w/2,h/2);
  g.lineWidth=Math.max(.75,radius*.0035);
  g.strokeStyle="#283239";
  for (let j=1;j<=4;j++) {
    g.beginPath();g.arc(0,0,j*radius/4,0,Math.PI*2);g.stroke();
  }
  g.beginPath();
  for (let i=0;i<144;i++) {
    const dx=Math.cos(i*Math.PI/72)*radius,dy=Math.sin(i*Math.PI/72)*radius;
    const a=i%18===0?0:i%6===0?1.015:1.025;
    const b=i%18===0?1.10:i%6===0?1.072:1.051;
    g.moveTo(dx*a,dy*a);g.lineTo(dx*b,dy*b);
  }
  g.stroke();
  if (track) {
    const {left,right}=track;
    const n=Math.min(left.length,4800);
    const end=clip(Math.floor(t*48000),n,left.length);
    let peak=.000001;
    for (let i=end-n;i<end;i++) peak=Math.max(peak,Math.hypot(left[i],right[i]));
    const zoom=.7*radius/peak;
    g.globalCompositeOperation="lighter";
    for (let j=0;j<10;j++) {
      g.beginPath();
      const start=end-n+Math.floor(j*n/10);
      for (let i=start;i<end-n+Math.floor((j+1)*n/10);i++) {
        const x=(left[i]-right[i])*zoom,y=-(left[i]+right[i])*zoom;
        if (i===start) g.moveTo(x,y); else g.lineTo(x,y);
      }
      g.strokeStyle=phase<0?`rgba(252,48,8,${.009+.003*j})`:`rgba(42,155,234,${.009+.003*j})`;
      g.lineWidth=radius*.034;g.stroke();
      g.strokeStyle=phase<0?`rgba(255,113,56,${.1+.06*j})`:`rgba(160,222,246,${.085+.048*j})`;
      g.lineWidth=Math.max(.85,radius*.005);g.stroke();
    }
    g.globalCompositeOperation="source-over";
    g.fillStyle="#9aabb7";g.textAlign="center";
    g.font=Math.max(10,radius*.058)+"px JetBrains Mono,monospace";
    g.fillText("L / R    "+phase.toFixed(3),0,1.3*radius);
  }
  g.restore();
}
