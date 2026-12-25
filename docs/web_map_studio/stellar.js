// Physical dimensions are kilolight-years in the catalog, AU in systems.
// Never cache a typed view across a Blood call that might grow memory.
const names=["Ember","Hale","Kestrel","Mora","Cirrus","Rook","Vesper","Kite","Esker","Solis",
  "Slate","Orin","Thule","Mercer","Eos","Rime","Cairn","Drake","Echo","Yarrow","Vale",
  "Cinder","Lark","Sable","Atlas","Calder","Haven","Peregrine","Mica","Arden"];
export const sectors=["Coreward Bastion","Orion Reach","Perseus Spur","Cygnus Drift","Carina Arc",
  "Norma Vault","Scutum Expanse","Vela Marches","Aquila Gate","Outer Rim"];
const kinds=["Rocky","Ocean","Gas giant","Ringed gas giant","Ice","Desert","Lava"];
const output=(w,n)=>new Float32Array(w.memory.buffer,w.catalog_output(),n);

export function stellarCatalog(wasm,seed){
  const count=wasm.stars(seed,120000);
  if(!count)throw Error("Galaxy catalog could not be generated.");
  const stars=new Float32Array(wasm.memory.buffer,wasm.catalog_ptr(),count*6).slice();
  const n=wasm.sector_centres(),centres=output(wasm,n*2);
  const cells=Array.from({length:n},(_,i)=>[centres[i*2],centres[i*2+1]]);
  // Use the nearest real catalog record to each phyllotactic target, so
  // relays occupy the whole disk and stars can be inspected at any scale.
  const taken=new Set(),hubs=names.map((name,i)=>{
    const radius=Math.sqrt((i+.4)/names.length)*45,a=i*2.39996323-1.1;
    const x=radius*Math.cos(a),z=radius*Math.sin(a);
    let best=Infinity,index;
    for(let star=0;star<count;star++){
      const at=6*star,d=(stars[at]-x)**2+(stars[at+2]-z)**2+.22*stars[at+1]**2;
      if(d<best&&!taken.has(star)){best=d;index=star;}
    }
    taken.add(index);
    return {name,index,id:i,xyz:Array.from(stars.slice(index*6,index*6+3))};
  });
  return {seed,stars,count,hubs,cells};
}

export const separation=(a,b)=>Math.hypot(...a.xyz.map((v,i)=>v-b.xyz[i]));
export function lanes(wasm,hubs,start,end,limit){
  if(hubs.length>128||![start,end].every(i=>Number.isInteger(i)&&hubs[i])||
     !Number.isFinite(limit)||limit<=0)throw Error("Invalid hyperlane request.");
  const io=output(wasm,hubs.length*3);
  const links=[];
  for(const a of hubs){
    io.set(a.xyz,3*a.id);
    for(const b of hubs)if(a.id<b.id&&Math.fround(separation(a,b))<=Math.fround(limit))links.push([a.id,b.id]);
  }
  const n=wasm.lane_path(hubs.length,start,end,limit);
  const data=output(wasm,n+1),hops=Array.from(data.subarray(1));
  const length=n?data[0]:null;
  let total=0;
  const legs=hops.map((id,i)=>{
    const hub=hubs[id],distance=i===0?0:separation(hub,hubs[hops[i-1]]);
    total+=distance;return {hub,distance,total};
  });
  return {links,hops,length,legs};
}

export function system(wasm,cat,index){
  if(!Number.isInteger(index)||index<0||index>=cat.count)throw Error("Star outside this catalog.");
  const n=wasm.star_system(cat.seed,index);
  if(!n)throw Error("Could not compute orbits.");
  const [lon,lat,distance,inner,outer,code,region]=output(wasm,7);
  const xyz=Array.from(cat.stars.slice(index*6,index*6+3)),lum=cat.stars[index*6+3],temp=cat.stars[index*6+4];
  const planets=Array.from({length:n},(_,i)=>{
    const [kind,au,radius,period,temperature,eccentricity,moons,rings]=output(wasm,8+n*8).subarray(8+i*8);
    return {type:kinds[kind],kind,au,radius,period,temperature,eccentricity,moons,rings:rings===1};
  });
  return {index,lon,lat,distance,xyz,lum,temp,inner,outer,spectral:"OBAFGKM"[code],sector:sectors[region],planets};
}

// Elliptical orbit in the model plane, star at the focus. The UI can
// project it linearly or use a labelled compressed radius for legibility.
export function planetOrbit(planet,mean){
  const e=planet.eccentricity;
  let angle=mean%(2*Math.PI);
  const m=angle;
  for(let i=0;i<8;i++)angle-=(angle-e*Math.sin(angle)-m)/(1-e*Math.cos(angle));
  return [planet.au*(Math.cos(angle)-e),planet.au*Math.sqrt(1-e*e)*Math.sin(angle)];
}

export function voronoi(cells,r=51){
  return cells.map(([x,y],i)=>{
    let poly=Array.from({length:160},(_,k)=>[r*Math.cos(k*Math.PI/80),r*Math.sin(k*Math.PI/80)]);
    for(const [j,[a,b]] of cells.entries())if(i!==j){
      const value=([u,v])=>(u-(x+a)/2)*(a-x)+(v-(y+b)/2)*(b-y);
      const next=[];
      for(let k=0;k<poly.length;k++){
        const p=poly[k],q=poly[(k+1)%poly.length],dp=value(p),dq=value(q);
        if(dp<=0)next.push(p);
        if((dp<=0)!==(dq<=0))next.push(p.map((v,m)=>v+(q[m]-v)*dp/(dp-dq)));
      }
      poly=next;
    }
    return poly;
  });
}
