const paths={
  cube:"M12 1 2 6.5v11L12 23l10-5.5v-11L12 1Zm0 22V12L2 6.5M12 12l10-5.5M7 4l10 5.5v4",
  plane:"M4 3h16v18H4zM4 11h6V3m0 8h4m4 0h2M10 16v5",
  section:"M2 12h20M4 9V4h16v5m0 6v5H4v-5m4-2v7m4-7v7m4-7v7",
  locate:"M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m4-3a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  pencil:"m4 15-1 6 6-1 12-12-5-5L4 15Zm9-9 5 5M4 15l5 5",
  back:"M10 5l-7 7 7 7M3 12h18",
  play:"M7 4v16l13-8Z",pause:"M7 4h3v16H7ZM14 4h3v16h-3Z",
  undo:"M8 4 3 9l5 5M3 9h10a5 5 0 0 1 0 10H8",
  redo:"m16 4 5 5-5 5m5-5H11a5 5 0 0 0 0 10h5",
  fit:"M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M8 8h8v8H8Z",
  folder:"M2 6V4h8l2 3h9v3M2 6v14h17l3-10H5L2 20",
  save:"M12 2v13m-5-5 5 5 5-5M3 15v5h18v-5",
  select:"M4 3v16l5-5 4 8 4-2-4-8 7-1Z",
  trace:"M3 16h5v5H3Zm13-13h5v5h-5ZM8 16l8-8M5 13V6h8",
  measure:"m3 15 12-12 6 6-12 12Zm3-3 3 3m0-6 2 2m1-5 3 3",
  scale:"M4 5v14M20 5v14M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4",
  align:"M6 2v16h16M2 6l4-4 4 4m8 8 4 4-4 4M10 14l9-9",
  site:"M12 1v5M12 18v5M1 12h5M18 12h5M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM10 12h4M12 10v4",
  snap:"M4 3v11a8 8 0 1 0 16 0V3h-5v11a3 3 0 0 1-6 0V3ZM4 8h5m6 0h5",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.25L12 13v1.5m0 2v2",
  expand:"M4 4h7M4 4v7M4 4l6 6m10 10h-7m7 0v-7m0 7-6-6",
  shrink:"M10 10H3m7 0V3m0 7L3 3m11 11h7m-7 0v7m0-7 7 7",
  add:"M12 4v16M4 12h16",minus:"M4 12h16",
  copy:"M9 9h11v12H9ZM5 15H3V3h11v2",
  trash:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7",
  layers:"m2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5",
  close:"M5 5l14 14M19 5 5 19",
  eye:"M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  hidden:"M4 4l16 16M8 6q7-4 14 6l-3 3M5 9l-3 3q7 10 14 6"
};
export function icon(name){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const p=document.createElementNS(svg.namespaceURI,"path");
  p.setAttribute("d",paths[name]);
  svg.append(p);
  return svg;
}
