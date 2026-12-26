import {INKS} from "./inks.js";
import {measure, pad, count} from "./draft.js";
import {calendarAt} from "./flight.js";

// Export in a fixed, right-handed view, independent of the camera.
// Model coordinates are left unscaled in the paths. The transform on
// the contours group maps into the sheet and flips the SVG Y axis.
const planes = [
  {h:2,v:1,sign:-1}, // looking from +X, right is -Z
  {h:0,v:2,sign:1},  // looking from +Y, up is -Z
  {h:0,v:1,sign:1},  // looking from +Z, up is +Y
];

const xml = value => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  .replaceAll('"',"&quot;").replaceAll("'","&apos;");
const shorten = (s,n) => s.length > n ? s.slice(0,n-1)+"…" : s;

export function sectionSVG(s, kernel, cut) {
  if (!cut) throw Error("Turn on Section and move the plane through the model.");
  const {index,cut:position} = cut;
  const {h,v,sign} = planes[index];
  const up = index === 1 ? -1 : 1;
  const {subject,mesh,selected,isolated} = s;
  const {pen,paper,hot} = INKS[s.palette];
  const segments = kernel.section(mesh,index,position);
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  const paths = new Map();
  let total = 0;
  for (let i=0; i<segments.length; i+=8) {
    const id = segments[i+3]-1;
    if (isolated && id !== selected) continue;
    const x = sign*segments[i+h], y = up*segments[i+v];
    const a = sign*segments[i+4+h], b = up*segments[i+4+v];
    if (x === a && y === b) continue;
    left = Math.min(left,x,a); right = Math.max(right,x,a);
    bottom = Math.min(bottom,y,b); top = Math.max(top,y,b);
    if (!paths.has(id)) paths.set(id,[]);
    paths.get(id).push("M"+x+" "+y+"L"+a+" "+b);
    ++total;
  }
  if (!total) throw Error("No intersections here. Move the section plane through a surface.");
  const w = right-left, height = top-bottom;
  const scale = Math.min(1020/w,756/height);
  const tx = 611-(right+left)*.5*scale, ty = 535+(bottom+top)*.5*scale;
  const x0 = 611-w*.5*scale, x1 = 611+w*.5*scale;
  const y0 = 535-height*.5*scale, y1 = 535+height*.5*scale;
  const partIDs = [...paths.keys()].sort((a,b) => a-b);
  const unit = subject.unit;
  const title = subject.name.toUpperCase();
  const plane = "XYZ"[index]+" = "+measure(position,unit);
  const label = (x,y,str,color=pen,size=17,anchor="start") =>
    '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" text-anchor="'+anchor+'">'+xml(str)+'</text>';
  const line = (d,width=1,opacity=.57) =>
    '<path fill="none" stroke="'+pen+'" stroke-width="'+width+'" opacity="'+opacity+'" d="'+d+'"/>';
  const out = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1100" width="1600" height="1100" font-family="monospace">',
    "<title>"+xml(title+" / "+plane)+"</title>",
    "<desc>Intersections with triangles in the displayed pose. Model units "+xml(unit)+". Open contours are possible.</desc>",
    '<rect width="1600" height="1100" fill="'+paper+'"/>',
    line("M25 25H1575V1075H25Z M25 115H1575 M25 980H1575 M1210 25V1075"),
    label(52,62,"BLOODMAGIC   /   "+subject.code+"   /   SECTION THROUGH MODEL",hot),
    label(50,96,shorten(title,45),pen,29),
    label(1180,92,plane,pen,25,"end"),
    label(1236,62,"CUT PARTS     /     "+pad(paths.size),hot),
    label(1236,92,count(total)+" SEGMENTS"),
    line("M"+x0+" 933v20m0 -10H"+x1+"m0 -10v20 M1138 "+y0+"h20m-10 0V"+y1+"m-10 0h20"),
    label(611,967,measure(w,unit),pen,17,"middle"),
    '<g transform="translate(1178 535) rotate(-90)">'+label(0,0,measure(height,unit),pen,17,"middle")+"</g>",
    '<g id="contours" data-unit="'+xml(unit)+'" fill="none" stroke-width="'+1.4/scale+
      '" stroke-linecap="round" transform="translate('+tx+' '+ty+') scale('+scale+' '+(-scale)+')">',
  ];
  for (const id of partIDs) {
    const color = id === selected ? hot : pen;
    out.push('<g id="part-'+pad(id+1)+'" stroke="'+color+'"><title>'+xml(mesh.parts[id].title)+'</title>');
    // A single arbitrarily long d attribute can exceed an editor's XML limit.
    const path = paths.get(id);
    for (let i=0; i<path.length; i+=8192) out.push('<path d="'+path.slice(i,i+8192).join("")+'"/>');
    out.push("</g>");
  }
  out.push("</g>");
  const space = Math.min(39,799/Math.min(32,paths.size));
  partIDs.slice(0,32).forEach((id,i) => {
    const y = 160+space*i;
    out.push(label(1236,y,pad(id+1),hot,15),
      label(1276,y,shorten(mesh.parts[id].title,29),id===selected?hot:pen,15));
  });
  if (paths.size > 32) out.push(label(1236,958,"+"+(paths.size-32)+" more in contours",hot,15));
  const orientation = (sign < 0 ? "−" : "+")+"XYZ"[h]+" RIGHT   /   "+(up < 0 ? "−" : "+")+"XYZ"[v]+" UP";
  out.push(label(53,1020,subject.credit),
    label(53,1051,"TRIANGLE INTERSECTIONS   /   OPEN EDGES POSSIBLE",hot,15),
    label(1180,1020,orientation,pen,17,"end"),
    label(1180,1051,"DIMENSIONS OF CUT   /   "+unit,pen,15,"end"),
    label(1236,1020,"POSE    "+s.time.toFixed(2)+" s"),
    label(1236,1051,"SEPARATION    "+Math.round(s.separate*100)+"%",hot,15),"</svg>");
  return out.join("\n");
}

export function crossingsCSV(mission) {
  const rows = ["pass,estimated_tdb,radius_km,speed_km_s,x_km,y_km,z_km,vx_km_s,vy_km_s,vz_km_s"];
  for (const [i,q] of mission.crossings.entries()) {
    // Calendar times are TDB, so there is deliberately no UTC suffix.
    const time = calendarAt(q.time).toISOString().slice(0,19);
    rows.push([i+1,time,q.radius.toFixed(1),q.speed.toFixed(4),
      ...[q.x,q.y,q.z].map(n => (Math.abs(n)<.05 ? 0 : n).toFixed(1)),...[q.vx,q.vy,q.vz].map(n => n.toFixed(4))].join(","));
  }
  return rows.join("\r\n")+"\r\n";
}
