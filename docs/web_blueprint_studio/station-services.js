// Overhead runs are editable linework, kept out of architectural plan cuts.
export function services(d,i){
  const {f,h,line,run,bay,box,tube}=d;
  function ladder(a,b,z){
    const {at,n}=bay(a,b);
    for(const v of [-.17,.17]){
      run("Cable trays",at(0,v),at(n,v),z);
      run("Cable trays",at(0,v),at(n,v),z+.09);
    }
    const count=Math.ceil(n/.46);
    for(let j=0;j<=count;j++){
      const u=j*n/count;
      run("Cable trays",at(u,-.17),at(u,.17),z);
      if(j%6===0)for(const v of [-.19,.19]){
        const p=at(u,v);
        line("Hangers",[...p,z-.02],[...p,h]);
      }
    }
  }
  if(!i)ladder([6,16],[54,16],h-.53);
  if(i>0&&i<=3){
    ladder([8.55,.2],[8.55,25.71],h-.68);
    ladder([8.55,25.71],[15.7,25.71],h-.68);
    for(const y of [4.9,12.9,20.9]){
      for(const x of [3,15])run("Lighting circuits",[8.55,y],[x,y],h-.52);
      line("Lighting circuits",[8.55,y,h-.68],[8.55,y,h-.52]);
    }
    for(const x of [13.3,15.7]){
      // Flanges and isolation hardware at the pipe chase.
      for(const z of [.32,h-.36])tube("Risers",x,29.6,.72,z,z+.075,20,5);
    }
  }
  if(i===1||i===2){
    ladder([58.1,2],[58.1,23],h-.52);
    ladder([42.3,16.82],[58.1,16.82],h-.52);
    if(i===2)for(const x of [43.7,47.7,51.7,55.7])ladder([x,9],[x,16.82],3.28);
    if(i===1){
      // Light bridge and transverse rails across the high bay.
      for(const y of [10,17.55,20.5]){
        for(const t of [-.04,.04])run("Lighting bridge",[18,y+t],[42,y+t],5.31);
        for(let x=18;x<=42;x+=3)run("Lighting bridge",[x,y-.09],[x,y+.09],5.31);
      }
    }
  }
  for(const device of f.fixtures){
    const {kind,mount:z,point:[x,y],turn}=device;
    if(i===1&&y<-.5)continue; // Forecourt equipment has its own supports.
    const a=turn*Math.PI/180,ux=Math.cos(a),uy=Math.sin(a);
    if(kind==="camera"){
      const u=x-.273*ux,v=y-.273*uy;
      if(i===3||i===4){
        box("Camera supports",u-.13,v-.13,u+.13,v+.13,0,.08);
        tube("Camera supports",u,v,.045,.08,z,12,3);
      }else{
        const root=i===1&&y<0?[6,0]:i===1&&x<20?[18,4]:i===1?[60,0]:
          i===2?[60,16]:[6,y];
        for(const t of [-.145,-.04])run("Camera supports",root,[u,v],z+t);
        line("Camera supports",[...root,z-.15],[u,v,z-.036]);
      }
      box("Camera supports",u-.046,v-.046,u+.046,v+.046,z-.18,z-.01);
    }else if(kind==="light"||kind==="dome"||kind==="wifi"||kind==="smoke"||kind==="occupancy"){
      const high=i===1&&x>18&&x<42?5.31:h;
      for(const t of kind==="light"?[-.46,.46]:[0]){
        const u=x+ux*t,v=y+uy*t;
        line("Hangers",[u,v,z+.036],[u,v,high]);
      }
    }else if(kind==="reader"||kind==="intercom"){
      const u=x-.071*ux,v=y-.071*uy;
      // Backplate and conduit to the header.
      box("Conduit",u-.042,v-.042,u+.042,v+.042,z-.1,z+.1);
      line("Conduit",[u,v,z+.1],[u,v,h-.32]);
    }
  }
}
