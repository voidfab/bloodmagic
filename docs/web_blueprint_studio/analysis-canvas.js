// A depth buffer for the analytical terrain texture when WebGL2 is
// disabled. Keep the same faces, orthographic camera and plan UVs as the
// GPU path. Cache raster samples until the measurement field changes.
export function paintSurface(c,f,g,surface){
  const {screen,w,h,matrix}=f,{cell,heights:z}=g;
  const texture=surface.canvas;
  const tw=texture.width,th=texture.height;
  surface.rgba??=texture.getContext("2d").getImageData(0,0,tw,th).data;
  const texels=surface.rgba,scale=Math.min(c.getTransform().a,1920/Math.max(w,h));
  const width=Math.max(1,Math.round(scale*w)),height=Math.max(1,Math.round(scale*h));
  const cache=surface.buffer??=document.createElement("canvas");
  if(cache.width!==width||cache.height!==height){cache.width=width;cache.height=height;}
  const ctx=cache.getContext("2d"),image=ctx.createImageData(width,height);
  const pixels=image.data,depth=new Float64Array(width*height).fill(-Infinity);
  const nodes=new Float64Array(g.w*g.h*5);
  for(let i=0;i<z.length;i++){
    const col=i%g.w,row=Math.floor(i/g.w),x=g.x+cell*col,y=g.y+cell*row;
    const [u,v]=screen(x,y,z[i]);
    nodes[i*5]=u*width/w;nodes[i*5+1]=v*height/h;
    nodes[i*5+2]=matrix[2]*x+matrix[5]*y+matrix[8]*z[i];
    nodes[i*5+3]=col*tw/(g.w-1);nodes[i*5+4]=(1-row/(g.h-1))*th;
  }
  function face(a,b,d){
    const x=nodes[a],y=nodes[a+1],ux=nodes[b]-x,uy=nodes[b+1]-y,vx=nodes[d]-x,vy=nodes[d+1]-y;
    const det=ux*vy-uy*vx;
    if(!det)return; // Includes NaN at missing nodes.
    const left=Math.max(0,Math.floor(Math.min(x,nodes[b],nodes[d])));
    const right=Math.min(width,Math.ceil(Math.max(x,nodes[b],nodes[d])));
    const top=Math.max(0,Math.floor(Math.min(y,nodes[b+1],nodes[d+1])));
    const bottom=Math.min(height,Math.ceil(Math.max(y,nodes[b+1],nodes[d+1])));
    for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const dx=i+.5-x,dy=j+.5-y;
      const u=(dx*vy-dy*vx)/det,v=(dy*ux-dx*uy)/det,t=1-u-v;
      if(Math.min(u,v,t)<-1e-9)continue;
      const k=j*width+i,r=t*nodes[a+2]+u*nodes[b+2]+v*nodes[d+2];
      if(depth[k]>=r)continue;
      depth[k]=r;
      const tx=Math.min(tw-1,Math.max(0,Math.floor(t*nodes[a+3]+u*nodes[b+3]+v*nodes[d+3])));
      const ty=Math.min(th-1,Math.max(0,Math.floor(t*nodes[a+4]+u*nodes[b+4]+v*nodes[d+4])));
      const n=(ty*tw+tx)*4;
      pixels[k*4]=texels[n];pixels[k*4+1]=texels[n+1];pixels[k*4+2]=texels[n+2];pixels[k*4+3]=255;
    }
  }
  for(let j=1;j<g.h;j++)for(let i=1;i<g.w;i++){
    const a=((j-1)*g.w+i-1)*5,d=(j*g.w+i)*5;
    face(a,a+5,d);face(a,d,d-5);
  }
  ctx.putImageData(image,0,0);c.drawImage(cache,0,0,w,h);
}
