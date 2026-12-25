// Shared material and layer decisions for WebGL and the software proof.
export function passes({plan,split,matrix,stagger,zoom},scene,probe){
  const detail=1-plan;
  const recipe={
    atmosphere:[1,1],sphere:[1,1],frontiers:[1,.57],land:[1.11,.64],spires:[1,.6*matrix,.0,.72],
    cities:[1.48,.75,0,-1],haze:[8,.55,0,1],
    samples:[1.6,(.08+1.2*split)*detail,.275*split],
    drop:[1,.34*detail*(1-split)],returns:[1.34,(.15+.95*split)*detail,.275*split],
    deck:[0,1],outline:[1,.81],structure:[1,.44],sensors:[1,.59,0,1],nodes:[10,1.33,0,1],
    glints:[1,.69,0,1],base:[1,.21],water:[1.27,.53],roads:[1,.64],trees:[1.4,.58],building:[0,1],
    edges:[1,1.22],windows:[1.57,1.68,0,-1],lamps:[8,1.28,0,1],detail:[1,1,0,1],
    traffic:[8+split,1.61,0,1],cells:[0,matrix],
    foot:[1,.51*detail,-.18*split],wall:[1.28,1.26*detail*(1-split)],
    ground:[0,1],soil:[1.31,.315*(1-.76*plan)*(1-matrix)],crown:[1.33,.53*detail,.275*split],
  };

  const result=[];
  for(const [index,g] of scene.groups.entries()){
    const mesh=g.type==="mesh",face=g.type==="faces",points=g.type==="points";
    let [size,alpha,lift=0,signal=0]=recipe[g.role],dx=0;
    if(g.floor!==undefined){
      const selected=g.floor===probe.floor;
      if(!selected&&plan>.48)continue;
      if(g.role==="deck"&&matrix>.5)continue;
      if(!selected&&g.role!=="deck")alpha*=.6+.19*split;
      if(g.role==="sensors"||g.role==="nodes")alpha*=1+.8*matrix;
      else alpha*=1-.85*matrix;
      dx=(g.floor-2.5)*split*stagger*zoom;
    }else if(matrix===1&&scene.built&&!mesh)continue;
    if(alpha<.001)continue;
    if(g.offset!==undefined)lift=g.offset*split;
    const flat=g.role==="spires"?1-matrix:mesh&&!scene.earth?matrix:0;
    const kind=g.role==="atmosphere"?6:g.role==="sphere"?5:mesh?0:points?1:face?4:2;
    const pass={index,role:g.role,size,alpha,lift,signal,dx,flat,kind,solid:mesh||face};
    if(mesh&&split>.001&&!scene.built&&!scene.earth)
      result.push({...pass,flat:1,lift:-.135-.18*split,alpha:split,kind:3});
    result.push(pass);
  }
  return result;
}
