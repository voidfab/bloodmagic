// Sheet colors are independent of the surrounding industrial controls.
export const INKS = {
  carbon: {title:"Carbon", paper:"#090c0f", pen:"#f1ebd8", hot:"#ff693d", film:"#aee7fa"},
  cobalt: {title:"Cyanotype", paper:"#062f6b", pen:"#dbf5ff", hot:"#ffdc87", film:"#98e6ff"},
  ivory: {title:"Vellum", paper:"#e6e3d6", pen:"#171d21", hot:"#b42911", film:"#094e65"},
  oxblood: {title:"Oxblood", paper:"#200b0e", pen:"#ffead6", hot:"#ff5743", film:"#ffc7a7"},
};

export const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255);
export const fade = (hex, a) => hex + Math.round(Math.max(0, Math.min(1, a))*255).toString(16).padStart(2,"0");
