// A new request supersedes a pending terrain mask. The caller also
// checks the revision before ever exposing a result or enabling export.
import {analysisKernel} from "./terrain-analysis.js";
let field,kernel;
self.onmessage=async({data:{revision,grid,start,target}})=>{
  if(grid)field=grid;
  try{
    kernel??=analysisKernel();
    const gaps=(await kernel).viewshed(field,start,target);
    self.postMessage({revision,gaps},[gaps.buffer]);
  }catch(e){self.postMessage({revision,error:e.message});}
};
