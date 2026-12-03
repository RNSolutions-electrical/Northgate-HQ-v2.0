const PROBE_MS=250;
const LIFETIME_MS=15000;
const workId=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id)?id:undefined;
export const counterChannel=key=>key+':package-counter';
export const counterPending=request=>!!request&&request.deadline>Date.now();
export function makeCounterRequest(){return {id:crypto.randomUUID(),deadline:Date.now()+LIFETIME_MS};}
export function chooseCounterPackage(history){
 const withDrawings=history.filter(entry=>entry.files?.some(file=>file.sheets?.length));
 return withDrawings.length===1?withDrawings[0]:null;
}
export function listenForCounter(key,onRequest,Channel=globalThis.BroadcastChannel){
 if(!key||!Channel)return ()=>{};
 const bus=new Channel(counterChannel(key)),receiver=crypto.randomUUID(),offers=new Map();
 bus.onmessage=({data:m})=>{
  if(typeof m?.id!=='string'||!counterPending(m))return;
  if(m.kind==='probe'){
   for(const [id,deadline] of offers)if(deadline<=Date.now())offers.delete(id);
   offers.set(m.id,m.deadline);
   bus.postMessage({kind:'offer',id:m.id,receiver});
  }
  if(m.kind==='activate'&&m.receiver===receiver&&offers.get(m.id)===m.deadline){
   offers.delete(m.id);
   const reply=(level,message)=>{if(counterPending(m))bus.postMessage({kind:'result',id:m.id,receiver,level,message});};
   onRequest({id:m.id,deadline:m.deadline,reply,...(workId(m.workItemId)?{workItemId:m.workItemId}:{})});
  }
 };
 return ()=>{bus.close();offers.clear();};
}
export function requestCounter(key,{onUpdate,signal,workItemId}={},Channel=globalThis.BroadcastChannel){
 if(!key||!Channel)return Promise.resolve({level:'fallback',message:'Open Estimate Packages → Open drawing coverage → Count devices in the estimate tab.'});
 const request=makeCounterRequest(),bus=new Channel(counterChannel(key)),offers=new Set();
 return new Promise(resolve=>{
  let receiver,probeTimer,finalTimer,done=false;
  const finish=(level,message)=>{
   if(done)return;done=true;
   clearTimeout(probeTimer);clearTimeout(finalTimer);signal?.removeEventListener('abort',abort);bus.close();resolve({level,message});
  };
  const abort=()=>finish('canceled','');
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  bus.onmessage=({data:m})=>{
   if(m?.id!==request.id)return;
   if(m.kind==='offer'&&!receiver&&typeof m.receiver==='string')offers.add(m.receiver);
   if(m.kind==='result'&&m.receiver===receiver&&receiver){
    if(m.level==='opening'){onUpdate?.(m.message);return;}
    finish(m.level,m.message);
   }
  };
  bus.postMessage({kind:'probe',...request});
  probeTimer=setTimeout(()=>{
   if(offers.size!==1){
    finish('fallback',offers.size?'More than one matching estimate tab is open. Use Count devices in the one you want.':'Open this same estimate in a regular tab first, or use Estimate Packages → Open drawing coverage → Count devices.');return;
   }
   receiver=[...offers][0];bus.postMessage({kind:'activate',...request,receiver,workItemId:workId(workItemId)});
  },PROBE_MS);
  finalTimer=setTimeout(()=>finish('fallback','The counter didn’t confirm it was ready. Check Estimate Packages in the other tab.'),LIFETIME_MS-50);
 });
}
