import {level,capacity} from "./geometry.js";

import {nextTag,tags,checkFixture} from "./fixtures.js";

const historyLimit=48;
// Keep undo for vector edits cheap. Images and paths are shared until edited.
export class Drawing{
  constructor(kernel,doc){
    this.kernel=kernel;
    this.images=new WeakMap();
    this.past=[];this.future=[];
    this.install(doc);
  }
  get floor(){return this.doc.levels[this.doc.active];}
  get current(){return this.parts[this.doc.active];}
  install(doc){
    capacity(doc);
    const prior=new Map(this.doc?.levels.map((l,i)=>[l,this.parts[i]]));
    const parts=doc.levels.map(l=>prior.get(l)??this.kernel.lift(l));
    this.doc=doc;this.parts=parts;
  }
  commit(doc){
    const prev=this.doc;
    this.install(doc);
    this.future.length=0;
    this.past.push(prev);
    this.trim();
  }
  trim(){
    const seen=new Set();
    let pixels=0;
    for(let i=this.past.length;i>=0;i--){
      const state=this.past[i]??this.doc;
      for(const {reference:r} of state.levels)if(r&&!seen.has(r)){
        pixels+=r.width*r.height;
        seen.add(r);
      }
      if(pixels>96*1024*1024||this.past.length-i>historyLimit){
        this.past.splice(0,i+1);break;
      }
    }
  }
  travel(redo=false){
    const [from,to]=redo?[this.future,this.past]:[this.past,this.future];
    if(!from.length)return false;
    const prev=this.doc;
    this.install(from.at(-1));from.pop();to.push(prev);
    return true;
  }
  focus(i){
    if(this.doc.levels[i])this.doc={...this.doc,active:i};
  }
  update(patch,index=this.doc.active){
    const levels=this.doc.levels.slice();
    levels[index]={...levels[index],...patch};
    this.commit({...this.doc,levels});
  }
  changeStroke(id,line){
    const strokes=this.floor.strokes.slice();
    if(line)strokes[id]=line;
    else strokes.splice(id,1);
    this.update({strokes});
  }
  changeFixture(index,item){
    const fixtures=(this.floor.fixtures||[]).slice();
    if(!Number.isInteger(index)||index<0||index>fixtures.length)throw Error("Choose an item on the active level.");
    if(item)fixtures[index]=checkFixture(item);else fixtures.splice(index,1);
    this.update({fixtures});
  }
  insert(item=null,mode="add"){
    const l=this.floor;
    const levels=this.doc.levels.slice();
    const blank=level("Level "+(levels.length+1),l.z+l.height,l.height);
    if(mode==="replace"){
      levels[this.doc.active]={...item,z:l.z,height:l.height};
      this.commit({...this.doc,levels});
      return;
    }
    if(mode==="duplicate"){
      item={...l,name:(l.name+" copy").slice(0,60)};
      const seen=tags(this.doc);
      if(l.fixtures)item.fixtures=l.fixtures.map(f=>({...f,tag:nextTag(seen,f.kind)}));
    }
    const z=levels.reduce((max,f)=>Math.max(max,f.z+f.height),-Infinity);
    if(Math.abs(z)>1e7)throw Error("The next elevation exceeds the project limit.");
    levels.push({...(item||blank),z,visible:true});
    this.commit({...this.doc,levels,active:levels.length-1});
  }
  remove(){
    if(this.doc.levels.length===1)return;
    const levels=this.doc.levels.slice();
    levels.splice(this.doc.active,1);
    this.commit({...this.doc,levels,active:Math.min(this.doc.active,levels.length-1)});
  }
}
