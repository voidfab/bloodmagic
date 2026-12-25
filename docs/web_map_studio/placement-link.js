// A one-shot, same-origin handoff. The fragment contains a random channel
// name only. Neither the site's coordinates nor the drawing go in the URL.
const hint="Download Plan feature and open it in Map Atlas.";
export function openInAtlas(feature,archive,done){
  if(!globalThis.BroadcastChannel||!globalThis.crypto?.randomUUID)
    throw Error("This browser cannot connect the two tabs. "+hint);
  const id="plan-"+crypto.randomUUID(),channel=new BroadcastChannel(id);
  const local=archive instanceof File;
  const url=new URL("./",import.meta.url);
  url.searchParams.set("mode",archive&&!local?7:8);
  url.hash=id;
  let sent=false;
  const stop=message=>{clearTimeout(timeout);channel.close();done(message);};
  const timeout=setTimeout(()=>stop("No reply from Map Atlas. Allow a new tab or use Plan feature."),25000);
  channel.onmessage=({data})=>{
    if(data==="ready"&&!sent){
      sent=true;
      try{channel.postMessage({feature,archive});}
      catch{stop("This browser cannot transfer the map. "+hint);}
    }else if(data==="received"&&sent)stop("Opened the feature in a new Map Atlas tab.");
  };
  try{window.open(url.href,"_blank","noopener,noreferrer");}
  catch{stop("Allow a new tab. "+hint);}
}

export function takePlacement(){
  const id=location.hash.slice(1);
  if(!/^plan-[0-9a-f-]{36}$/.test(id)||!globalThis.BroadcastChannel)return null;
  history.replaceState(history.state,"",location.pathname+location.search);
  return new Promise(resolve=>{
    const channel=new BroadcastChannel(id);
    const finish=data=>{clearTimeout(timer);channel.close();resolve(data);};
    const timer=setTimeout(()=>finish(null),4000);
    channel.onmessage=({data})=>{
      if(data?.feature?.type!=="Feature")return;
      const {archive}=data;
      if(archive!=null&&!(archive instanceof Blob||archive instanceof Uint8Array))return;
      channel.postMessage("received");finish(data);
    };
    channel.postMessage("ready");
  });
}
