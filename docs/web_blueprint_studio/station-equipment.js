// Secondary linework for close-range inspection. Keep small faces above the
// architectural plan cut, so the same assets are legible in both views.
export function benchInstrument(d,x,y){
  const {line,box,loop}=d,l="Instruments";
  box(l,x,y,x+.62,y+.62,.9,1.22);
  // Display bezel, four keys, rotary encoder and ventilation slots.
  const panel=(u,v,a,b,t)=>{
    const at=(r,s)=>[x+r,y-t,.9+s];
    const pts=[at(u,v),at(a,v),at(a,b),at(u,b),at(u,v)];
    for(let i=1;i<pts.length;i++)line(l,pts[i-1],pts[i]);
  };
  panel(.01,.015,.61,.305,.008);
  panel(.042,.065,.37,.265,.013);panel(.055,.078,.357,.252,.016);
  for(let j=0;j<4;j++)panel(.408+j*.045,.052,.437+j*.045,.077,.016);
  const dial=(r,i,t)=>[x+.498+r*Math.cos(i*Math.PI/8),y-t,1.09+r*Math.sin(i*Math.PI/8)];
  for(let i=0;i<16;i++){
    for(const [r,t] of [[.066,.016],[.044,.039]])line(l,dial(r,i,t),dial(r,i+1,t));
    if(!(i%4))line(l,dial(.044,i,.017),dial(.044,i,.039));
  }
  line(l,dial(.024,3,.04),dial(.044,3,.04));
  for(let j=0;j<8;j++){
    const a=x+.125+j*.05;
    loop(l,[[a,y+.3],[a,y+.47]],1.224);
  }
  for(const u of [x+.05,x+.57])for(const v of [y+.07,y+.55]){
    line(l,[u,v,1.22],[u,v,1.229]);
  }
}
export function rackFace(d,x,y,side){
  const {line}=d,l="Rack panels";
  const p=(u,z,t=.012)=>[x+t*side,y+u,z];
  const span=(u,z,v,w,t)=>line(l,p(u,z,t),p(v,w,t));
  function face(u,z,v,w,t){
    span(u,z,v,z,t);span(v,z,v,w,t);span(v,w,u,w,t);span(u,w,u,z,t);
  }
  face(.052,.076,.948,2.12);
  span(.105,.11,.105,2.08);span(.895,.11,.895,2.08);
  for(let i=0;i<7;i++){
    const z=.13+i*.275;
    face(.13,z,.87,z+.25,.02);
    face(.19,z+.039,.78,z+.21,.024);
    for(const u of [.21,.29,.37,.45,.53,.61,.69])span(u,z+.056,u,z+.192,.026);
    span(.818,z+.06,.818,z+.13,.032);
    for(const u of [.15,.85])span(u,z+.046,u,z+.204,.039);
  }
  face(.398,2.06,.6,2.108,.015);
}
