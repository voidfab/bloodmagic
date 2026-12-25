import {mono,number} from "./atlas.js";
import {colors,paintTile,labelMap} from "./basemap.js";
import {contains} from "./planning.js";
import {spacing,WORLD} from "./survey.js";

export function distance(v){
  return v>=1000?number(v/1000,v>=100000?1:2)+" km":number(v,v<10?1:0)+" m";
}
export function surface(v){
  return v>=1e6?number(v/1e6,v>1e8?1:2)+" km²":v>1e4?number(v/1e4,2)+" ha":number(v)+" m²";
}
export const coords=p=>p[1].toFixed(5)+", "+p[0].toFixed(5);

function grid(c,cam,w,h){
  const step=2**Math.round(Math.log2(120/cam.scale));
  const [l,t]=cam.position(0,0),s=cam.scale*step;
  c.fillStyle="#101417";c.fillRect(0,0,w,h);
  c.lineWidth=1;c.strokeStyle="#23292d";c.beginPath();
  for(let x=(Math.ceil(l/step)*step-l)*cam.scale;x<w;x+=s){c.moveTo(x,0);c.lineTo(x,h);}
  for(let y=(Math.ceil(t/step)*step-t)*cam.scale;y<h;y+=s){c.moveTo(0,y);c.lineTo(w,y);}
  c.stroke();
  c.fillStyle="#77848c";c.font="10px "+mono;
  const dec=Math.max(0,Math.floor(cam.zoom/3));
  for(let x=(Math.ceil(l/step)*step-l)*cam.scale;x<w;x+=s)c.fillText(cam.coordinate(x,0)[0].toFixed(dec)+"°",x+5,h-53);
  for(let y=(Math.ceil(t/step)*step-t)*cam.scale;y<h;y+=s)c.fillText(cam.coordinate(0,y)[1].toFixed(dec)+"°",7,y-5);
}

export function drawBase(c,w,h,cam,tiles,pool,view){
  const tags=[],ink=colors(view.theme);
  grid(c,cam,w,h);
  for(const t of tiles){
    const row=pool.cache.get(t.key);
    const {x,y,size}=cam.rect(t);
    if(!row||row.missing||row.error){
      if(row?.error||row?.missing){
        c.fillStyle=row.error?"#ff9b78":"#94a0ac";c.font="11px "+mono;
        c.textAlign="center";c.fillText(row.error?"READ FAILED":"NO TILE",x+size/2,y+size/2+24);
        c.textAlign="left";
      }
      continue;
    }
    if(row.bitmap){
      c.imageSmoothingEnabled=view.zoom<cam.z+1;
      c.drawImage(row.bitmap,x,y,size+.35,size+.35);
    }else{
      c.fillStyle=view.ocean?ink.water:ink.land;
      c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(x+size)-Math.floor(x),Math.ceil(y+size)-Math.floor(y));
      paintTile(c,{...cam.rect(t),content:row.content},view,tags);
    }
  }
  if(view.relief){
    const img=view.relief;
    c.save();
    // NOAA is equirectangular. Resample by latitude, not by linear rows in
    // Mercator, keeping the shaded relief registered with the vector coast.
    c.globalAlpha=view.theme==="paper"?.21:view.theme==="carbon"?.38:.44;
    if(view.theme==="carbon")c.globalCompositeOperation="luminosity";
    const [x]=cam.project([0,0]);
    const x0=Math.max(0,x),x1=Math.min(w,x+cam.scale),sx=(x0-x)/cam.scale*img.width,sw=(x1-x0)/cam.scale*img.width;
    const row=y=>(90-cam.coordinate(0,y)[1])*img.height/180;
    const y0=Math.max(0,Math.ceil(cam.project([0,0])[1]));
    const y1=Math.min(h,Math.floor(cam.project([0,1])[1]));
    for(let y=y0;y<y1;y+=3){
      const b=Math.min(y+3,y1),a=row(y);
      c.drawImage(img,sx,a,sw,row(b)-a,x0,y,x1-x0,b-y);
    }
    c.restore();
  }
  labelMap(c,tags,view,w,h,view.obstacles||[]);
}

function badge(c,x,y,text,accent=false){
  c.save();c.font="500 11px "+mono;c.textAlign="center";c.textBaseline="middle";
  const width=c.measureText(text).width+16;
  c.fillStyle=accent?"#ff7945":"#080c10ed";c.fillRect(x-width/2,y-11,width,22);
  c.strokeStyle=accent?"#1b1611":"#6d787e";c.lineWidth=1;c.strokeRect(x-width/2,y-11,width,22);
  c.fillStyle=accent?"#0c0e0f":"#e0e6e7";c.fillText(text,x,y+.5);
  c.restore();
}

export function gridTiles(c,cam,tiles,target){
  c.save();
  for(const t of tiles){
    const {x,y,size}=cam.rect(t),active=target?.key===t.key;
    c.strokeStyle=active?"#ff8246":"#97cadd";c.lineWidth=active?2:1;
    if(active){c.fillStyle="#ff752017";c.fillRect(x,y,size,size);}
    c.setLineDash(active?[]:[7,3]);
    c.strokeRect(x+1,y+1,size-2,size-2);
  }
  c.setLineDash([]);
  for(const t of tiles){
    const {x,y,size}=cam.rect(t);
    if(size<145)continue;
    const active=t.key===target?.key;
    const mid=x+size/2,center=y+size/2;
    if(active)badge(c,Math.max(70,Math.min(cam.w-70,mid)),Math.max(95,Math.min(cam.h-60,center)),t.key,true);
    else if(mid>58&&mid<cam.w-58&&center>45&&center<cam.h-50)badge(c,mid,center,t.key);
  }
  c.restore();
}

// A tilted camera supplies its horizontal metric scale. In a north-up view
// use distance along the WGS 84 parallel through the map centre.
export function scaleBar(c,cam,w,h,mpp=spacing(cam.y,{left:0,top:WORLD/2,step:WORLD})[0]/cam.scale){
  const goal=mpp*Math.min(145,w*.24),unit=10**Math.floor(Math.log10(goal));
  const metres=(goal/unit>=5?5:goal/unit>=2?2:1)*unit,len=metres/mpp;
  c.save();
  c.translate(12,h-38);
  c.fillStyle="#090e12dc";c.fillRect(0,0,len+16,27);
  c.fillStyle="#eef3f2";c.font="10px "+mono;c.textAlign="left";
  c.fillText(metres<1?number(metres*100,1)+" cm":distance(metres),8,13);
  c.lineWidth=1.5;c.strokeStyle="#e6eeef";c.beginPath();
  c.moveTo(8,17);c.lineTo(8,21);c.lineTo(8+len,21);c.lineTo(8+len,17);
  c.moveTo(8+len/2,18);c.lineTo(8+len/2,21);c.stroke();c.restore();
}

function poly(target,path,closed,world=Infinity){
  for(let i=0; i<path.length;i++){
    if(i===0||Math.abs(path[i][0]-path[i-1][0])>world*.5)target.moveTo(...path[i]);else target.lineTo(...path[i]);
  }
  if(closed)target.closePath();
}

export function drawPlan(c,cam,plan,dragging,focus,tool){
  if(!plan)return;
  const labels=[];
  for(const s of [...plan.items].sort((a,b)=>(a===plan.current)-(b===plan.current))){
    if(!s.points.length)continue;
    const on=s===plan.current,closed=s.kind==="area"&&s.points.length>2;
    const points=s.points.map(p=>cam.screen(p)),metrics=plan.result(s);
    const path=metrics.track&&!(s.kind==="line"&&on&&dragging?.moved)?
      metrics.track.positions.map(p=>cam.screen(p)):points;
    if(on&&dragging?.at!=null&&dragging.moved)points[dragging.at]=dragging.pixel;
    const line=new Path2D();
    poly(line,path,closed,cam.scale);
    for(const hole of s.holes)poly(line,hole.map(p=>cam.screen(p)),true);
    c.save();c.lineJoin="round";c.lineCap="round";
    const signal=on?"#ff783f":"#79e1de";
    if(closed){
      c.fillStyle=on?"#fc793333":"#5ce5de20";
      c.fill(line,"evenodd");
    }
    if(s.kind!=="pin"){
      c.lineWidth=on?(closed?6:8):4;c.strokeStyle="#091016dc";c.stroke(line);
      c.lineWidth=on?(closed?3:4.5):2;c.strokeStyle=signal;c.stroke(line);
    }
    if(on&&s.kind==="walk"&&dragging?.moved&&dragging.at!=null){
      c.setLineDash([3,5]);c.strokeStyle="#fff";c.lineWidth=2;c.beginPath();
      poly(c,points.slice(Math.max(0,dragging.at-1),dragging.at+2));c.stroke();c.setLineDash([]);
    }
    if(on||s.kind==="pin"||points.length<30){
      for(let i=0;i<points.length;i++){
        const [x,y]=points[i],chosen=on&&focus===i;
        if(points.length>80&&!chosen&&i!==0&&i!==points.length-1&&tool!=="edit")continue;
        if(x<0||y<0||x>cam.w||y>cam.h)continue;
        const big=s.kind==="pin"||on&&(points.length<18||chosen);
        const radius=big?11:3;
        if(chosen){
          c.strokeStyle="#ffe0c9";c.lineWidth=1;c.beginPath();c.arc(x,y,radius+5,0,Math.PI*2);c.stroke();
        }
        c.beginPath();c.arc(x,y,radius,0,Math.PI*2);
        c.fillStyle=chosen?signal:big?"#0b1014":"#ecefe9";c.fill();
        c.lineWidth=big?2:1.2;c.strokeStyle=big?signal:"#10171d";c.stroke();
        if(big){
          c.fillStyle=chosen?"#101318":"#edf1f0";c.textAlign="center";c.textBaseline="middle";
          c.font="600 11px "+mono;c.fillText(s.kind==="pin"?"+":String(i+1),x,y+.6,17);
        }
        if((big&&s.labels[i])||s.kind==="pin")labels.push([x,y-28,s.labels[i]||s.name]);
      }
    }
    if(closed&&metrics.area!=null&&!dragging?.moved){
      const x=points.reduce((sum,p)=>sum+p[0],0)/points.length,y=points.reduce((sum,p)=>sum+p[1],0)/points.length;
      if(contains(points,[x,y])&&!s.holes.some(r=>contains(r,cam.coordinate(x,y))))labels.push([x,y,surface(metrics.area)]);
    }
    c.restore();
  }
  const taken=[];
  for(const [x,y,name] of labels.reverse()){
    const max=Math.min(26,Math.floor(cam.w/12)),label=name.length>max?name.slice(0,max-1)+"…":name;
    const half=label.length*3.4+9;
    if(x<half||x>cam.w-half||y<22||y>cam.h-22||taken.some(([u,v,a])=>Math.abs(x-u)<a+half+3&&Math.abs(y-v)<26))continue;
    badge(c,x,y,label);taken.push([x,y,half]);
  }
}

export function segmentDistance(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(a[0]+t*dx-p[0],a[1]+t*dy-p[1]);
}

// Work in tile coordinates so picking and drawing share the same transform.
export function hitFeature(pool,cam,t,x,y){
  const content=pool.cache.get(t.key)?.content;
  if(!content)return null;
  const r=cam.rect(t),k=4096/r.size,point=[(x-r.x)*k,(y-r.y)*k];
  let best=Infinity,found=null;
  for(const f of content.features){
    let inside=false;
    for(const p of f.parts){
      let prev=[p[p.length-2],p[p.length-1]];
      for(let j=0;j<p.length;j+=2){
        const q=[p[j],p[j+1]];
        if(f.type===3){
          if((q[1]>point[1])!==(prev[1]>point[1])&&point[0]<q[0]+(prev[0]-q[0])*(point[1]-q[1])/(prev[1]-q[1]))inside=!inside;
        }else if(j||f.type===1){
          const dist=segmentDistance(point,prev,q)/k;
          const score=dist+(f.type===2?2:0)+(f.name?0:3);
          if(dist<8&&score<best){best=score;found=f;}
        }
        prev=q;
      }
    }
    if(inside){
      const score=f.style==="footprint"?14:f.name?15:16;
      if(score<best){found=f;best=score;}
    }
  }
  return found;
}

export function markPin(c,cam,p){
  const [x,y]=cam.screen(p);
  c.save();c.translate(x,y);
  for(const [width,color] of [[5,"#091015"],[2,"#f1f6f3"]]){
    c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.arc(0,0,8,0,2*Math.PI);
    for(const s of [-1,1]){c.moveTo(s*5,0);c.lineTo(s*15,0);c.moveTo(0,s*5);c.lineTo(0,s*15);}
    c.stroke();
  }
  c.fillStyle="#ff713d";c.fillRect(-2,-2,4,4);c.restore();
}
