import {parseModel} from "./import.js";

self.onmessage = async ({data:{file,up}}) => {
  try {
    const data = parseModel(file.name,await file.arrayBuffer(),up);
    self.postMessage(data,[data.source.buffer,data.indices.buffer]);
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
