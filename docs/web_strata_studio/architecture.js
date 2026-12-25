import {Stream} from "./geometry.js";

// A small set of primitives for building plans and city blocks. Facades write
// depth before the fine edge and window passes. The same positions feed the
// upper-envelope sampler, without perspective or exploded layer offsets.
export class Building {
  faces=new Stream();
  edges=new Stream();
  windows=new Stream();
  lit=new Stream();
  path=new Stream();

  triangle(a,b,c,tone) {
    for(const p of [a,b,c])this.faces.vertex(p[0],p[1],p[2],tone);
  }
  quad(a,b,c,d,tone){
    this.triangle(a,b,c,tone);this.triangle(c,d,a,tone);
  }
  // Ring in clockwise order in a plan with +Y down. Convex footprints only.
  volume(ring,base,top,stroke=.5,roof=.3){
    const upper=ring.map(([x,y])=>[x,y,top]),lower=ring.map(([x,y])=>[x,y,base]);
    for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length;
      const [x,y]=ring[i],[u,v]=ring[j];
      const lit=.17+.12*((v-y)*.82-(u-x)*.59)/(Math.hypot(u-x,v-y)||1);
      this.quad(lower[i],lower[j],upper[j],upper[i],lit);
      if(i>0&&j!==0)this.triangle(upper[0],upper[i],upper[j],roof);
      this.edges.line(upper[i],upper[j],stroke);
      this.edges.line(lower[i],upper[i],stroke*.56);
    }
  }
  box(x,y,w,d,a,z,stroke=.45,roof=.3){
    this.volume([[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]],a,z,stroke,roof);
  }
  groups(offset=0) {
    return [
      {role:"building",type:"faces",offset,vertices:this.faces.array()},
      {role:"edges",type:"lines",offset,vertices:this.edges.array()},
      {role:"windows",type:"points",offset,vertices:this.windows.array()},
      {role:"lamps",type:"points",offset,vertices:this.lit.array()},
      {role:"detail",type:"lines",offset,vertices:this.path.array()}
    ].filter(g=>g.vertices.length);
  }
}
