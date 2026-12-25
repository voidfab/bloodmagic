// Metric wire symbols. A shared set of local vertices drives screen and CAD
// geometry. Door swing arcs belong only to the architectural plan.
import {catalogue,optics} from "./fixtures.js";

const tau=Math.PI*2;
export function symbol(item){
  const {kind,width:w,rise:h,opening}=item;
  const role=catalogue.get(kind).group,edges=[],plan=[];
  const line=(a,b)=>edges.push(...a,...b);
  function chain(points,mark=false){
    for(let i=1;i<points.length;i++)line(points[i-1],points[i]);
    if(mark)plan.push(points.map(([x,y])=>[x,y,0]));
  }
  function prism(p,b,t,stride=1,mark=false){
    chain(p.map(([x,y])=>[x,y,b]),mark);
    chain(p.map(([x,y])=>[x,y,t]));
    for(let j=0;j<p.length-1;j+=stride)line([...p[j],b],[...p[j],t]);
  }
  const box=(x,y,u,v,b,t,mark=false)=>prism([[x,y],[u,y],[u,v],[x,v],[x,y]],b,t,1,mark);
  const body=(u,v,t)=>box(-u/2,-v/2,u/2,v/2,-t/2,t/2,true);
  const ring=(r,n=12)=>Array.from({length:n+1},(_,i)=>[r*Math.cos(i%n*tau/n),r*Math.sin(i%n*tau/n)]);
  const cyl=(r,b,t,mark=false)=>prism(ring(r),b,t,3,mark);
  function face(x,r,y=0,z=0,n=16){
    chain(ring(r,n).map(([a,b])=>[x,y+a,z+b]));
  }
  function barrel(a,b,r,y=0,z=0){
    for(const x of [a,b])face(x,r,y,z);
    for(const [u,v] of [[r,0],[0,r],[-r,0],[0,-r]])line([a,y+u,z+v],[b,y+u,z+v]);
  }
  function orient(start){
    const {pivot}=optics.get(kind);
    const a=item.tilt*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const yaw=item.pan*Math.PI/180,u=Math.cos(yaw),v=Math.sin(yaw);
    for(let i=start;i<edges.length;i+=3){
      const x=edges[i],z=edges[i+2]-pivot;
      const r=c*x-s*z,y=edges[i+1];
      edges[i]=r*u-y*v;edges[i+1]=r*v+y*u;edges[i+2]=pivot+s*x+c*z;
    }
    if(kind==="camera")for(const path of plan)for(const p of path){
      const [x,y]=p;p[0]=x*u-y*v;p[1]=x*v+y*u;
    }
  }
  const plate=(z=0)=>box(.038,-.055,.051,.055,z-.03,z+.03);
  if(role==="opening"){
    const a=-w/2,b=w/2,v=opening/100;
    for(const x of [a,b])box(x-.04,-.1,x+.04,.1,0,h,true);
    box(a,-.1,b,.1,h,h+.09);
    if(kind==="shutter"){
      const z=v*h;
      box(a,-.2,b,.2,h+.09,h+.42);
      box(a,-.06,b,.06,z,z+.055);
      for(let t=z+.16;t<h;t+=.16)line([a,0,t],[b,0,t]);
      for(const x of [a,b]){
        line([x,.055,z],[x,.055,h]);
        line([x,-.055,z],[x,-.055,h]);
      }
      // Roller, keyed motor and paired photoelectric heads.
      barrel(a,b,.141,0,h+.255);
      barrel(b,b+.17,.098,0,h+.255);
      for(const x of [a-.065,b+.065])box(x-.03,-.118,x+.03,-.05,.24,.33);
      for(let x=a+.24;x<b-.18;x+=.55)line([x,-.06,z+.01],[x,-.06,z+.045]);
      plan.push([[a,-.06,0],[b,-.06,0]],[[a,.06,0],[b,.06,0]]);
      for(let x=a+.12;x<b;x+=.29)plan.push([[x-.09,-.06,0],[x+.09,.06,0]]);
    }else if(kind==="slide"){
      for(const sign of [-1,1]){
        const x=sign*w*v/2,u=sign*(w/2+w*v/2);
        box(x,-.025,u,.025,0,h,true);
        for(const z of [h*.35,h*.43,h*.91])line([x,0,z],[u,0,z]);
        for(const t of [.07,.93])line([x+t*(u-x),0,0],[x+t*(u-x),0,h]);
        const pull=x+.1*(u-x);
        box(pull-.012,-.071,pull+.012,-.025,h*.36,h*.55);
        plan.push([[sign*w*.17,.22,0],[sign*w*.45,.22,0],[sign*w*.38,.28,0]]);
      }
    }else{
      const length=kind==="door"?w:w/2;
      for(const s of kind==="door"?[1]:[1,-1]){
        const x=-s*w/2;
        const pt=(r,t)=>[x+s*r*Math.cos(t),r*Math.sin(t)];
        const t=v*tau/4,[u,y]=pt(length,t),dx=.048*Math.sin(t),dy=-s*.048*Math.cos(t);
        prism([[x,0],[u,y],[u+dx,y+dy],[x+dx,dy],[x,0]],0,h,1,true);
        const latch=pt(length-.11,t);
        const offset=(p,k,z)=>[p[0]+dx*k,p[1]+dy*k,z];
        const grip=pt(length-Math.min(length*.58,.27),t);
        const handle=Math.min(.98,h*.51);
        for(const k of [-1,2]){
          line(offset(latch,k,handle),offset(latch,.5,handle));
          line(offset(latch,k,handle),offset(grip,k,handle));
        }
        for(const r of [.09,.49,.91]){
          const top=r*h,bottom=top-Math.min(.12,h*.05);
          line([x,0,bottom],[x,0,top]);
          line([x,0,top],offset(pt(.065,t),.5,top));
          line([x,0,bottom],offset(pt(.065,t),.5,bottom));
        }
        const q=pt(.13*length,t),r=pt(.87*length,t);
        chain([[...q,h*.54],[...r,h*.54],[...r,h*.9],[...q,h*.9],[...q,h*.54]]);
        plan.push(Array.from({length:19},(_,j)=>[...pt(length,j*tau/72),0]));
      }
    }
  }else if(kind==="camera"){
    // Back plate, yoke, sun shield, stepped lens and cable tail.
    box(-.272,-.063,-.254,.063,-.173,-.015);
    for(const y of [-.046,.046])for(const z of [-.033,-.155])face(-.253,.006,y,z,8);
    box(-.254,-.021,-.038,.021,-.128,-.09);
    box(-.081,-.052,-.018,.052,-.09,-.06);
    chain([[-.256,0,-.142],[-.18,0,-.173],[-.144,0,-.153],[-.126,0,-.068]]);
    const moving=edges.length;
    body(.29,.134,.136);
    for(const x of [-.119,.111])box(x,-.069,x+.009,.069,-.069,.069);
    box(-.145,-.08,.19,.08,.068,.082);
    for(const y of [-.08,.08])chain([[-.145,y,.068],[-.135,y,.038],[.166,y,.038],[.19,y,.068]]);
    barrel(.145,.177,.054);barrel(.177,.188,.043);
    face(.189,.029);face(.189,.014);
    for(const y of [-.052,.052])for(const z of [-.052,.052])face(.146,.004,y,z,8);
    plan.push([[.12,-.04,0],[.3,-.15,0],[.3,.15,0],[.12,.04,0]]);
    orient(moving);
  }else if(kind==="dome"){
    cyl(.126,.045,.095,true);cyl(.105,-.038,.045);
    const moving=edges.length;
    const {pivot,offset}=optics.get(kind);
    barrel(.031,offset,.032,0,pivot);
    orient(moving);
    for(const t of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])chain(Array.from({length:9},(_,i)=>{
      const a=i*Math.PI/8,u=.105*Math.cos(a);
      return [u*Math.cos(t),u*Math.sin(t),-.038-.105*Math.sin(a)];
    }));
  }else if(kind==="reader"||kind==="intercom"){
    const high=kind==="reader"?.107:.173;
    body(.076,.146,2*high);
    box(-.043,-.061,-.038,.061,-high+.012,high-.012);
    if(kind==="intercom"){
      barrel(.039,.058,.032,0,.108);face(.059,.018,0,.108);
      barrel(.038,.05,.019,0,-.108);
    }else{
      plate(.044);
      for(let i=0;i<3;i++){
        const r=.012+i*.006;
        chain(Array.from({length:9},(_,j)=>[.052,r*Math.cos(j*tau/16),.04+r*Math.sin(j*tau/16)]));
      }
    }
    for(let i=0;i<5;i++)line([.04,-.045,-.013-i*.011],[.04,.045,-.013-i*.011]);
  }else if(kind==="weather"){
    cyl(.032,-.72,.1,true);
    for(let j=0;j<3;j++){
      const a=j*tau/3,x=.34*Math.cos(a),y=.34*Math.sin(a);
      line([0,0,.1],[x,y,.1]);box(x-.05,y-.05,x+.05,y+.05,.055,.145,true);
    }
  }else if(["wifi","smoke","occupancy","flow","beacon","vibration","leak"].includes(kind)){
    const r={flow:.19,beacon:.085,vibration:.046,leak:.058,wifi:.143}[kind]??.095;
    cyl(r,-r*.39,r*.39,true);cyl(r*.67,r*.39,r*(kind==="beacon"?2.1:.65));
    if(kind==="smoke"||kind==="occupancy")cyl(r*.75,-r*.73,-r*.39);
    if(kind==="flow"){
      body(.15,.36,.12);barrel(-.16,.16,.072);
      for(const x of [-.16,.16])face(x,.129);
    }
    if(kind==="smoke"||kind==="wifi")for(let i=0;i<16;i++){
      const a=tau*i/16,x=r*Math.cos(a),y=r*Math.sin(a);
      line([x,y,-r*.22],[x,y,r*.23]);
    }
    if(kind==="beacon")for(let j=1;j<4;j++)chain(ring(r*.67).map(p=>[...p,r*(.42+j*.41)]));
  }else if(kind==="light"){
    body(1.2,.24,.08);
    for(const y of [-.07,0,.07])line([-.55,y,-.046],[.55,y,-.046]);
  }else if(kind==="rack"){
    body(.8,1,2);
    for(let i=0;i<15;i++)line([.4,-.45,.88-i*.125],[.4,.45,.88-i*.125]);
  }else if(kind==="exit"){
    body(.46,.09,.235);line([-.19,0,.117],[-.19,0,.24]);line([.19,0,.117],[.19,0,.24]);
  }else if(kind==="contact"){
    body(.094,.046,.034);box(-.047,.03,.047,.06,-.017,.017,true);
  }else if(kind==="blind"){
    body(.065,.55,.075);
  }else{
    const scale={relay:2,thermostat:1,air:1.3,meter:2.4,gateway:1.75,motion:.85,sounder:1}[kind]??1;
    body(.076,.164*scale,.178*scale);plate(.015);
    if(kind==="gateway")for(const y of [-.11,.11])line([0,y,.15],[0,y,.33]);
    if(kind==="motion"||kind==="sounder"){
      barrel(.038,.064,.05);face(.065,.038);
    }else{
      for(let j=0;j<4;j++)line([.039,-.049,-.035-j*.01],[.039,.049,-.035-j*.01]);
      if(kind==="meter"||kind==="relay")for(let j=0;j<5;j++)face(.039,.009,(j-2)*.034,-.13,8);
    }
  }
  return {edges,plan};
}
