import {apply} from "./instrument.js";

// Project the same surface as fine contours when float targets are
// unavailable. This path needs no additional GPU contexts or textures.
export function contours(canvas,instrument) {
  const g=canvas.getContext("2d",{alpha:false});
  function render(t,view) {
    const {width:w,height:h}=canvas, cols=128,rows=42;
    const {controls:b,grid}=instrument.scene(t,w,h,12000,cols,rows,view.signal);
    apply(b,view);
    const c=Math.cos(b[0]),s=Math.sin(b[0]),c1=Math.cos(b[1]),s1=Math.sin(b[1]);
    const c2=Math.cos(b[2]),s2=Math.sin(b[2]);
    g.fillStyle="#040608";g.fillRect(0,0,w,h);
    g.save();g.globalCompositeOperation="lighter";
    g.lineWidth=Math.max(.72,h/1050);
    for (let j=0;j<rows;j++) {
      const m=j/(rows-1),k=m<.5?20:24;
      const color=[0,1,2].map(i=>Math.round(245*Math.sqrt(b[k+i]+(b[k+4+i]-b[k+i])*(2*m%1||+(j===rows-1)))));
      g.strokeStyle="rgba("+color.join(",")+","+Math.min(.7,.37*view.light)+")";
      g.beginPath();
      for (let i=0;i<=cols;i++) {
        const a=8*(j*cols+i%cols);
        const x=grid[a]*c-grid[a+2]*s,z=grid[a]*s+grid[a+2]*c;
        const y=grid[a+1]*c1-z*s1, depth=grid[a+1]*s1+z*c1;
        const scale=.5*h*b[6]/Math.max(.48,1-.26*depth);
        let u=(x*c2-y*s2)*scale,v=(x*s2+y*c2)*scale;
        const [tx,ty,weight]=view.touch;
        if (weight) {
          const dx=tx*.5*h-u,dy=ty*.5*h-v;
          const a=weight*Math.exp(-6*(dx*dx+dy*dy)/(h*h));
          u+=a*(dx*.36-dy*.3);v+=a*(dy*.36+dx*.3);
        }
        g.lineTo(.5*w+u,.5*h-v);
      }
      g.stroke();
    }
    g.restore();
  }
  return {render,name:"Contours",dispose(){}};
}
