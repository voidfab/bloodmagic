import {importSurvey} from "./ingest.js";

self.onmessage=async e=>{
  try {
    const result=await importSurvey(e.data);
    postMessage(result,result.values ? [result.values.buffer,result.original.values.buffer] : [result.image]);
  } catch(error) {
    postMessage({error:error.message});
  }
};
