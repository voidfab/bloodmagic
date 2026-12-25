// Soft directional light, with short and long baselines for the ambient
// term. Only valid neighbours cast a shadow. No hole is ever interpolated.
export function lighting(z,n,step){
  const light=new Float32Array(n*n),gain=.5/step;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=x+y*n,v=z[k];
    if(!Number.isFinite(v))continue;
    const a=z[k-1],b=z[k+1],c=z[k-n],d=z[k+n];
    const dx=((x+1<n&&Number.isFinite(b)?b:v)-(x&&Number.isFinite(a)?a:v))*gain;
    const dy=((Number.isFinite(d)?d:v)-(Number.isFinite(c)?c:v))*gain;
    const diffuse=Math.max(0,(.72*dx+.542*dy+.431)/Math.sqrt(1+dx*dx+dy*dy));
    let shadow=0;
    for(let offset=2;offset<Math.min(x+1,y*2,n/4);offset+=1+(offset>>1)){
      const rise=(z[k-offset-n*Math.round(offset*.66)]-v)/(step*offset);
      if(rise>shadow)shadow=rise;
    }
    light[k]=(.135+diffuse*.865)/(1+Math.max(0,shadow-.625)*1.4);
  }
  return light;
}
