import {clamp,mix} from "./geometry.js";
import {flowBox} from "./flow.js";

export const inks={
  blue:{name:"Cobalt",ink:"#183d88",light:"#468bff",ice:"#d3f6ff",spot:"#ff8046"},
  pearl:{name:"Silver",ink:"#414a56",light:"#acbbc8",ice:"#fffff4",spot:"#ff6637"},
  gold:{name:"Amber",ink:"#75300f",light:"#ff932c",ice:"#fff3bf",spot:"#6de1ec"},
  mint:{name:"Glacier",ink:"#155a68",light:"#27cacc",ice:"#dcfff6",spot:"#ffae57"}
};

export function projection(kernel,pose,width,height,ratio){
  const {yaw,pitch,split,mag,dx,dy,plan}=pose;
  const short=width<=680||height<450;
  const stagger=clamp((width/height-.84)*.35,0,.195);
  let zoom=mag*(pose.station
    ?Math.min(width*(.93-.085*split)/(1+split*stagger*5),height*(.98-(width<height?.405:.36)*split))
    :Math.min(width*(.655+.215*plan),height*(.98-.14*plan))/(1+split*.36));
  let x=width*(.5+dx),y=height*((short?.49:.485)+dy-(pose.station&&width<height?.04*split:0));
  if(pose.earth){
    // Keep the curled sheet in frame as the two meridians open.
    const curl=1-plan,r=mix(.5,1/(2*Math.PI),plan);
    const extent=curl<.001?1:2*r/curl*(curl>.5?1:Math.sin(Math.PI*curl));
    zoom=mag*mix(Math.min(width*.84,height*(.88-.24*split-.12*pose.matrix)),
      Math.min(width*.82,height*1.55),plan)/extent;
  }
  if(pose.flow){
    const {cx,cy,size}=flowBox(width,height);
    x=mix(x,cx,pose.flow);y=mix(y,cy,pose.flow);zoom=mix(zoom,size,pose.flow);
  }
  const camera=kernel.camera(yaw,pitch);
  const [a,b,c,d,e,f]=camera;
  function screen(u,v,z=0){
    return [x+zoom*(a*u+b*v+c*z),y+zoom*(d*u+e*v+f*z)];
  }
  return {x,y,width,height,ratio,zoom,camera,stagger,screen,...pose};
}

export function section(kernel,scene,u,v){
  const values=kernel.section(v);
  return {u,v,z:kernel.height(u-.5,v-.5),values};
}

export function home(scene,view,probe) {
  const station=!!scene.floors;
  const plan=+(view==="plan"||view==="flow"||(!station&&view==="matrix")),split=+(view==="layers"||(station&&view==="matrix"));
  if(scene.earth){
    const atlas=+(view==="plan");
    let {yaw,pitch}=scene;
    if(probe&&(probe.from.name!=="London"||probe.to.name!=="New York")){
      // Place the centre of the great circle on the camera normal.
      const points=probe.active.points;
      const [longitude,latitude]=points[Math.floor(points.length/2)];
      yaw=longitude*Math.PI/180;
      pitch=latitude*Math.PI/180;
    }
    return {earth:1,mag:1,dx:0,dy:0,plan:atlas,split,matrix:+(view==="matrix"),
      yaw:atlas?0:yaw,pitch:atlas?0:pitch};
  }
  if(station)return {station:1,flow:+(view==="flow"),mag:split?1:plan?1.32:1.07,dx:0,dy:split?.065:plan?0:.05,
    plan,split,matrix:+(view==="matrix"),yaw:plan?0:split?.43:scene.yaw,pitch:plan?Math.PI/2:split?.285:scene.pitch};
  if(scene.local&&!plan){
    const mag=.94/Math.max(1,scene.high*1.2+.53);
    return {mag,dx:0,dy:mag*scene.high*.31,plan,split,matrix:0,yaw:scene.yaw,pitch:split?.396:scene.pitch};
  }
  return {mag:scene.id==='meridian'&&view==='relief'?1.29:scene.origin&&!plan?.88:1,dx:0,dy:plan?0:scene.origin?.065:scene.id==='meridian'&&!split?.068:0,plan,split,matrix:+(view==="matrix"),
    yaw:plan?0:scene.yaw,pitch:plan?Math.PI/2:split?.396:scene.pitch};
}

export function tween(from,to,t){
  const out={};
  for(const [k,v] of Object.entries(from))out[k]=v+(to[k]-v)*t;
  return out;
}

export function profileBox(width,height){
  const small=width<740||height<480,margin=small?16:32;
  const w=Math.round(Math.min(306,width*(small?.44:.20)));
  const h=small?40:Math.min(87,Math.round(.09*height));
  return {x:width-w-margin,y:height-h-(small?30:46),w,h,small};
}

// Pick the exact upper envelope. Keep the measuring surface independent
// of the display offsets for exploded sheets and return clouds.
export function locate(kernel,view,px,py) {
  if(view.matrix>.999){
    const sx=(px-view.x)/view.zoom,sy=(py-view.y)/view.zoom;
    const [a,b,,d,e]=view.camera,det=a*e-b*d;
    if(Math.abs(det)<1e-6)return null;
    const u=.5+(e*sx-b*sy)/det,v=.5+(a*sy-d*sx)/det;
    return u>=0&&u<=1&&v>=0&&v<=1?[u,v]:null;
  }
  const hit=kernel.pick(view.yaw,view.pitch,(px-view.x)/view.zoom,(py-view.y)/view.zoom);
  return hit&&[clamp(hit[0]+.5),clamp(hit[1]+.5)];
}
