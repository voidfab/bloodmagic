import {geometry} from "./kernel.js";
import {software} from "./software.js";
import {pose} from "./mesh.js";
import {iris} from "./iris.js";
import {frame,rect} from "./camera.js";
import {pen,mono} from "./draft.js";

// No GPU context or model download is needed for the Storybook sample.
// The two projections use the same articulated mesh as the full drawing.
export async function irisSample(canvas, theme) {
  const kernel = await geometry(), raster = software(kernel), mesh = iris();
  const ctx = canvas.getContext("2d");
  const palette = {paper:theme.bg,pen:theme.text,hot:theme.accent,film:theme.info || theme.text2};
  const t = pen(ctx,palette);
  function paint(diameter,angle,separation) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1,2);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const compact = height<145;
    const left = !compact && width > 440 ? width*.44 : 0;
    const box = rect(8,6,width-16,height-12);
    t.ground(rect(0,0,width,height),21);
    t.register(box,true);
    function render(port,az,el,spread,style) {
      const view = frame(mesh,port,port,{az,el});
      const density = raster.begin(mesh,port.w,port.h,2);
      raster.draw(ctx,view,palette,{style,selected:2,thickness:.78},density);
      if (compact) return;
      const caption = style==="ink" ? "FRONT" : spread ? "SEPARATED" : "ASSEMBLED";
      t.label(caption,port.x,box.y+17,t.ink,mono(10));
    }
    pose(mesh,(diameter-4)/4.5,0);
    if (left) {
      render(rect(23,35,left-38,height-52),0,0,0,"ink");
      t.line(left,box.y,left,box.y+box.h,theme.border);
    }
    pose(mesh,(diameter-4)/4.5,separation);
    render(compact?box:rect(left+17,35,width-left-39,height-52),angle,19,separation,"xray");
  }
  return {paint,dispose:kernel.dispose};
}
