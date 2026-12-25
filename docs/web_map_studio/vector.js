// The Blood decoder checks protobuf lengths, budgets, geometry and dictionary
// references once. Copy the word stream before the next call reuses scratch.
export function unpackVector(wasm,bytes){
  if(bytes.byteLength>8*1024*1024)throw Error("Vector tile exceeds 8 MiB");
  const ptr=wasm.vector_ptr();
  new Uint8Array(wasm.memory.buffer,ptr,bytes.byteLength).set(bytes);
  const count=wasm.vector_decode(bytes.byteLength);
  if(!count){
    const reasons=["output size","short read","wire type","integer overflow","layer version or extent",
      "property","tag index","geometry command","resource limit","text"];
    const code=new Uint32Array(wasm.memory.buffer,ptr,1)[0];
    throw Error("Invalid MVT tile ("+(reasons[code]||"output size")+")");
  }
  return new Uint32Array(wasm.memory.buffer,ptr,count).slice();
}

const decoder=new TextDecoder("utf-8",{fatal:true});

export function vectorFeatures(words,bytes){
  const view=new DataView(words.buffer,words.byteOffset,words.byteLength);
  function integer(i,signed){
    const value=signed?view.getBigInt64(i*4,true):view.getBigUint64(i*4,true);
    return Number.isSafeInteger(Number(value))?Number(value):String(value);
  }
  function string(i){return decoder.decode(bytes.subarray(words[i],words[i+1]));}
  function scalar(i){
    switch(words[i]){
      case 1:return string(i+1);
      case 2:return view.getFloat32((i+1)*4,true);
      case 3:return view.getFloat64((i+1)*4,true);
      case 4:case 6:return integer(i+1,true);
      case 5:return integer(i+1,false);
      case 7:return !!words[i+1];
      default:throw Error("Unsupported vector property");
    }
  }
  let i=1;
  const features=[],layers=new Map();
  for(let n=0;n<words[0];n++){
    const layer=string(i),extent=words[i+2],version=words[i+3],scale=4096/extent;
    const nk=words[i+4],nv=words[i+5],count=words[i+6];
    if(layers.has(layer))throw Error("Duplicate MVT layer name");
    layers.set(layer,{version,extent,count});
    i+=7;
    const keys=[],values=[];
    for(let k=0;k<nk;k++,i+=2)keys.push(string(i));
    for(let k=0;k<nv;k++,i+=3)values.push(scalar(i));
    for(let f=0;f<count;f++){
      const type=words[i],id=words[i+1]?integer(i+2,false):null;
      const pairs=words[i+4],vertices=words[i+5],parts=[],props=Object.create(null);
      i+=6;
      for(let p=0;p<pairs;p++,i+=2)props[keys[words[i]]]=values[words[i+1]];
      let points;
      for(let p=0;p<vertices;p++,i+=3){
        if(words[i]){points=[];parts.push(points);}
        points.push((words[i+1]|0)*scale,(words[i+2]|0)*scale);
      }
      features.push({layer,id,type,props,parts});
    }
  }
  if(i!==words.length)throw Error("Incomplete MVT draw stream");
  return {features,layers};
}
