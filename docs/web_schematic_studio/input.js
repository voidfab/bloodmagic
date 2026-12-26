import {inside,clamp} from "./camera.js";

export const wrap = a => ((a+180)%360+360)%360-180;
export function zoom(view, port, factor, x, y, center) {
  const next = clamp(view.zoom*factor,.4,15);
  // The title and scale bar reserve different amounts of space. Anchor
  // to the fitted subject center so the point under the cursor stays put.
  const [cx,cy] = center || [port.x+port.w/2,port.y+port.h/2];
  const u = ((x ?? cx)-cx)/port.w, v = ((y ?? cy)-cy)/port.h;
  view.dx = clamp(u+(view.dx-u)*next/view.zoom,-8,8);
  view.dy = clamp(v+(view.dy-v)*next/view.zoom,-8,8);
  view.zoom = next;
}

export function interact(canvas, api) {
  const pointers = new Map();
  let last, origin, action;
  function local(e) {
    const r = canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function pair() {
    const [a,b] = pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  canvas.addEventListener("pointerdown",e => {
    if (e.button !== 0 && e.button !== 1 || !api.ready()) return;
    const p = local(e);
    const board = api.board();
    api.pause();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,p);
    if (pointers.size === 1) {
      origin = last = p;
      action = board.scrub?.(p) ? "track" : e.shiftKey || e.button === 1 ? "pan" : "tap";
    } else {
      action = "pinch";
      last = pair();
    }
  });
  canvas.addEventListener("pointermove",e => {
    const p = local(e);
    if (!api.ready()) return;
    const board = api.board();
    if (!pointers.has(e.pointerId)) {
      const over = board.tags?.some(tag => inside(tag,p.x,p.y));
      canvas.style.cursor = over ? "pointer" : board.cursor?.(p) || "grab";
      return;
    }
    pointers.set(e.pointerId,p);
    if (action === "track") { board.scrub?.(p,true); return; }
    if (action === "tap") {
      if (Math.hypot(p.x-origin.x,p.y-origin.y) < 4) return;
      action = "orbit";
    }
    const point = action === "pinch" ? pair() : p;
    const view = api.view();
    const dx = point.x-last.x, dy = point.y-last.y;
    if (action === "pan" || action === "pinch") {
      const port = board.main;
      if (action === "pinch") zoom(view,port,point.d/last.d,last.x,last.y,board.hero.center);
      view.dx = clamp(view.dx + dx/port.w,-8,8);
      view.dy = clamp(view.dy + dy/port.h,-8,8);
    } else {
      view.az = wrap(view.az - dx*.42);
      view.el = clamp(view.el + dy*.35,-90,90);
    }
    last = point;
    api.update(true);
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size > 1) { last = pair(); return; }
    if (pointers.size) { action = "pan"; last = pointers.values().next().value; return; }
    if (!api.ready()) return;
    if (action === "tap" && e.type === "pointerup") api.pick(local(e));
    else api.update(false);
    action = null;
  }
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(event,end);
  canvas.addEventListener("wheel",e => {
    if (!api.ready()) return;
    const {x,y} = local(e);
    const {main,hero} = api.board();
    if (!inside(main,x,y)) return;
    e.preventDefault();
    api.pause();
    const delta = e.deltaY*(e.deltaMode===1 ? 12 : e.deltaMode===2 ? 180 : 1);
    zoom(api.view(),main,Math.exp(-clamp(delta,-160,160)*.0028),x,y,hero.center);
    api.wheel();
  },{passive:false});
}
