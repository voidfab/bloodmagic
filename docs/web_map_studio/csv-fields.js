const csvCell=value=>{
  const s=value==null?"":String(value);
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
};
export const line=row=>row.map(csvCell).join(",")+"\r\n";

// Quoted, single-line fields with doubled quote escapes. Each importer
// validates its own permitted headers, values and spreadsheet-safe text.
export function fields(line){
  const row=[];
  let i=0;
  while(i<=line.length){
    if(row.length>=128)throw new Error("Too many columns.");
    let value="";
    if(line[i]==='"'){
      i++;
      for(;;){
        const end=line.indexOf('"',i);
        if(end===-1)throw new Error("Unclosed quote.");
        value+=line.slice(i,end);
        i=end+1;
        if(line[i]!=='"')break;
        value+='"';i++;
      }
      if(i<line.length && line[i]!==",")throw new Error("Unexpected character after a quote.");
    }else{
      const end=line.indexOf(",",i);
      value=line.slice(i,end===-1?line.length:end);
      if(value.includes('"'))throw new Error("Quote the entire field.");
      i+=value.length;
    }
    row.push(value.trim());i++;
  }
  return row;
}
