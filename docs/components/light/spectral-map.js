import {PhysicalSlider,drawLight} from "./controls.js";

// Piecewise emissive scale shared by the history and flat map.
// The floor and ceiling are display parameters. The probe reports the
// original bin amplitude even if the display has saturated.
const ramp=[[3,6,10],[13,30,46],[37,74,111],[105,132,150],[203,97,52],[255,128,47],[255,210,134],[248,253,247]];
const palette=Array.from({length:256},(_,i)=>{
  const u=i/255*(ramp.length-1),k=Math.min(ramp.length-2,Math.floor(u));
  return ramp[k].map((v,j)=>Math.round(v+(ramp[k+1][j]-v)*(u-k)));
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const db=v=>v>0?20*Math.log10(v):-Infinity;
const label=v=>v<1000?Math.round(v)+" Hz":+(v/1000).toFixed(2)+" kHz";
const mono=(n,px)=>Math.round(n*px)+"px JetBrains Mono,monospace";

// Time runs along the track. The relief shows a stack of spectra with
// time running from back to front. Both share the same linear time scale.
export class SpectralMap extends PhysicalSlider {
  constructor() {
    super();
    this.cache=document.createElement("canvas");
    this.probe=null;

    this.addEventListener("pointermove",e=>{this.locate(e);this.invalidate();});
    this.addEventListener("pointerleave",()=>{this.probe=null;this.invalidate();});
  }
  attributeChangedCallback(name,old,value) {
    if (name==="quiet") this.dirty=true;
    super.attributeChangedCallback(name,old,value);
  }
  setData({spectrum,columns,bins=1025,nyquist=24000,duration,format,axisFormat=format}) {
    if (!spectrum || !Number.isFinite(duration) || duration<=0 ||
        !Number.isInteger(columns) || columns<1 || columns>16384 ||
        !Number.isInteger(bins) || bins<2 || bins>16384 || columns*bins>32*1024*1024 ||
        columns*bins!==spectrum.length || !(nyquist>0) || !Number.isFinite(nyquist)) throw RangeError("Invalid spectrum.");
    for (let i=0;i<spectrum.length;i++) {
      if (!(spectrum[i]>=0) || !Number.isFinite(spectrum[i])) throw RangeError("Invalid bin amplitude.");
    }
    this.configure({max:duration,step:.01,page:100,format});
    this.axisFormat=axisFormat??this.format;
    this.matrix=spectrum;this.columns=columns;this.bins=bins;this.nyquist=nyquist;
    this.projection="relief";this.floor=-90;this.limit=nyquist;
    this.dirty=true;this.probe=null;this.invalidate();
  }
  show({projection=this.projection,floor=this.floor,limit=this.limit}) {
    if (!this.matrix) return;
    if (!["relief","map"].includes(projection) || !(floor<0 && floor>=-240) || !Number.isFinite(limit)) {
      throw RangeError("Invalid spectral display.");
    }
    this.projection=projection;this.floor=floor;this.limit=clamp(limit,this.nyquist/(this.bins-1),this.nyquist);
    this.dirty=true;this.probe=null;this.invalidate();
  }
  get top() {return Math.round((this.bins-1)*this.limit/this.nyquist);}
  sample(time,frequency) {
    if (!this.matrix || !Number.isFinite(time) || !Number.isFinite(frequency)) return;
    const column=clamp(Math.floor(time/this.max*this.columns),0,this.columns-1);
    const bin=clamp(Math.round(frequency/this.nyquist*(this.bins-1)),0,this.bins-1);
    const value=this.matrix[column*this.bins+bin];
    return {column,bin,hz:bin*this.nyquist/(this.bins-1),value,db:db(value)};
  }
  locate(e) {
    if (!this.layout) return;
    const {left,top,width,height}=this.getBoundingClientRect();
    const x=(e.clientX-left)*this.canvas.width/width,y=(e.clientY-top)*this.canvas.height/height;
    const {a,b,w,h,depth,skew}=this.layout;
    let f,u;
    if (this.projection==="map") {f=(x-a)/w;u=1-(y-b)/h;}
    else {
      // Hover reads the highlighted trace. Vertical dragging selects
      // its time by the baseline, independent of the height of a peak.
      f=this.drag?(y-b)/depth:this.fraction;
      u=(x-a-(1-clamp(f))*skew)/w;
    }
    this.probe={t:clamp(f)*this.max,hz:clamp(u)*this.limit};
  }
  seek(e) {
    this.locate(e);
    if (this.probe) this.seekFraction(this.probe.t/this.max);
  }
  paint(g,width,height,px,{ink,hot}) {
    if (!this.matrix) return;
    const flat=this.projection==="map";
    const compact=width/px<630, text=compact?9:11;
    const font=mono(text,px);
    const v=compact?12:16;
    const margin=(flat?compact?49:67:compact?44:62)*px;
    const skew=flat?0:width*.135;
    const a=margin,b=flat?px*v:height*.27;
    const h=height-b-px*(v+24);
    const w=width-a-px*(compact?14:38)-skew;
    const depth=h,drop=height*.22;
    if (w<4 || h<4) {this.layout=null;return;}
    this.layout={a,b,w,h,depth,skew,drop};
    const bins=this.bins,columns=this.columns,data=this.matrix,max=this.top;
    const ceil=Math.max(-18,this.floor+10);
    const intensity=val=>clamp((db(val)-this.floor)/(ceil-this.floor));
    const addr=(f,u)=>Math.min(columns-1,Math.floor(f*columns))*bins+Math.round(clamp(u)*max);
    const source=(f,u)=>data[addr(f,u)];
    const n=Math.max(1,Math.min(max,Math.round(w)));
    const ridge=(c,f,thick=1)=>{
      const left=a+(1-f)*skew,y=b+f*depth;
      c.beginPath();c.moveTo(left,y);
      const group=Math.ceil(max/n);
      for (let j=0;j<=n;j++) {
        const i=addr(f,j/n);
        let val=data[i];
        if (group>1) {
          for(let k=1;k<group && i+k<data.length && (i+k)%bins<=max && (i+k)%bins>0;k++) val=Math.max(val,data[i+k]);
        }
        const z=intensity(val);
        c.lineTo(left+j*w/n,y-drop*z*z*.98);
      }
      c.lineTo(left+w,y);
      c.lineWidth=thick*px;
    };
    if (this.dirty || this.cache.width!==width || this.cache.height!==height) {
      this.cache.width=width;this.cache.height=height;
      const c=this.cache.getContext("2d",{alpha:false});
      c.fillStyle="#040608";c.fillRect(0,0,width,height);c.font=font;
      if (flat) {
        this.dataset.render="map";
        const image=c.createImageData(columns,max+1);
        for (let i=0;i<columns;i++) for (let k=0;k<=max;k++) {
          const p=4*((max-k)*columns+i),rgb=palette[Math.round(255*intensity(data[i*bins+k]))];
          image.data[p]=rgb[0];image.data[p+1]=rgb[1];image.data[p+2]=rgb[2];image.data[p+3]=255;
        }
        const heat=document.createElement("canvas");
        heat.width=columns;heat.height=max+1;
        heat.getContext("2d").putImageData(image,0,0);
        c.drawImage(heat,a,b,w,h);
      } else {
        const relief={times:columns,bins,top:max,floor:this.floor,ceiling:ceil,
          depth:h/(drop+h),skew:skew/(w+skew),values:data};
        const spec={cols:512,rows:Math.min(192,Math.max(2,columns)),samples:Math.round(clamp(w*h*2.9,380000,6400000))};
        const lit=columns>1 && !this.hasAttribute("quiet") && drawLight(c,a,b-drop,w+skew,h+drop,{relief},spec);
        this.dataset.render=lit?"light":"vector";
        const count=Math.min(columns,Math.round(clamp(h/(5*px),24,98)));
        const stroke=c.createLinearGradient(0,b-drop,0,b+h);
        stroke.addColorStop(0,"#293e65");stroke.addColorStop(.32,"#467fa5");stroke.addColorStop(.65,"#74aece");stroke.addColorStop(1,"#d7e6e3");
        c.save();
        if (lit) {c.globalAlpha=.22;c.globalCompositeOperation="screen";}
        for (let i=0;i<count;i++) {
          const f=count===1?0:i/(count-1);
          ridge(c,f,.8);
          if (!lit) {c.fillStyle="#080e16da";c.fill();}
          c.strokeStyle=stroke;c.stroke();
        }
        c.restore();
      }
      c.font=font;c.textAlign="right";c.textBaseline="middle";
      const rows=compact?4:6;
      for (let i=0;i<=rows;i++) {
        const f=i/rows,y=b+(flat?1-f:f)*h;
        c.fillStyle="#a9b2b8";
        c.fillText(flat?label(f*this.limit):this.axisFormat(f*this.max),a-8*px,y);
        if (!flat) {c.fillStyle="#879eb965";c.fillRect(a-4*px,y,(1-f)*skew+5*px,px);}
        if (flat) {c.fillStyle="#c4dce428";c.fillRect(a,y,w,1);}
      }
      c.textAlign="center";c.textBaseline="top";
      for (let i=0;i<=rows;i++) {
        const f=i/rows,x=a+w*f;
        c.fillStyle="#e5eeff25";c.beginPath();c.moveTo(x,b+h);c.lineTo(x+skew,b);
        c.strokeStyle="#e5eeff28";c.lineWidth=1;c.stroke();
        c.fillStyle="#a9b2b8";c.textAlign=i===0?"left":i===rows?"right":"center";
        c.fillText(flat?this.axisFormat(f*this.max):label(this.limit*f),x,b+h+10*px);
      }
      this.dirty=false;
    }
    g.drawImage(this.cache,0,0);
    if (this.selection) {
      const [start,end]=this.selection;
      g.fillStyle="#03060790";
      if (flat) {
        g.fillRect(a,b,w*start,h);
        g.fillRect(a+w*end,b,w*(1-end),h);
      }
      g.fillStyle="#e6ececcc";
      for (const t of [start,end]) {
        if (flat) g.fillRect(a+w*t,b,px,h);
        else g.fillRect(a-4*px,b+t*depth,w+skew*(1-t)+4*px,px);
      }
    }
    const f=this.fraction;
    if (flat) {
      const x=a+w*f;
      g.fillStyle="#0008";g.fillRect(x-2*px,b,5*px,h);
      g.fillStyle=ink;g.fillRect(x,b,1.5*px,h);
    } else {
      const left=a+(1-f)*skew,y=b+f*depth;
      ridge(g,f,1.55);
      const fill=g.createLinearGradient(0,y-drop,0,y);
      fill.addColorStop(0,"#fff2d1");fill.addColorStop(.36,"#ff8142cc");fill.addColorStop(1,"#b21f0826");
      g.fillStyle=fill;g.fill();
      g.save();g.shadowColor=hot;g.shadowBlur=12*px;g.strokeStyle="#ffad6c";g.stroke();g.restore();
      g.fillStyle=hot;g.fillRect(a-5*px,y,left+w-a+5*px,px);
    }
    let point=this.probe;
    if (point && !flat) point={...point,t:this.value};
    if (!point) {
      let peak=0,k=0;
      for (let i=0;i<=max;i++) {
        const v=source(f,i/max);
        if (v>peak) {peak=v;k=i;}
      }
      point={t:this.value,hz:k*this.nyquist/(bins-1)};
    }
    const sample=this.sample(point.t,point.hz);
    const time=clamp(point.t/this.max),u=clamp(sample.hz/this.limit);
    const x=flat?a+w*time:a+skew*(1-time)+u*w;
    const y=flat?b+(1-u)*h:b+time*depth-drop*intensity(sample.value)**2*.98;
    g.fillStyle="#fff";g.beginPath();g.arc(x,y,3*px,0,Math.PI*2);g.fill();
    if (this.probe) {
      g.strokeStyle="#f9f7eb9e";g.lineWidth=1;g.beginPath();
      if (flat) {g.moveTo(a,y);g.lineTo(a+w,y);g.moveTo(x,b);g.lineTo(x,b+h);}
      else {g.moveTo(x,y);g.lineTo(x,b+time*depth);}
      g.stroke();
    }
    const readout=this.format(point.t)+"    "+Math.round(sample.hz)+" Hz    "+
      (sample.db< -120?"<−120":sample.db.toFixed(1))+" dBFS";
    g.font=mono(text+1,px);g.textAlign="left";g.textBaseline="middle";
    if (g.measureText(readout).width>width-28*px) {
      g.font=mono(Math.max(7,(text+1)*(width-28*px)/g.measureText(readout).width),px);
    }
    const m=g.measureText(readout).width,dx=clamp(x+12*px,5*px,width-m-21*px);
    const dy=clamp(y-25*px,20*px,height-21*px);
    g.fillStyle="#030607ec";g.fillRect(dx,dy-14*px,m+17*px,28*px);
    g.fillStyle=hot;g.fillRect(dx,dy-14*px,2*px,28*px);
    g.fillStyle=ink;g.fillText(readout,dx+8*px,dy);
    if (this.readout!==readout) {
      this.readout=readout;
      this.dispatchEvent(new Event("probe"));
    }
  }
}

customElements.define("bm-spectral-map",SpectralMap);
