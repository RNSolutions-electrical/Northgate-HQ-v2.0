import {newWorkspace,runReview} from './electricalBeta.mjs';

export const betaStorageKey=(actor,estimate)=>actor&&estimate?'hq.electricalBeta.v1:'+actor+':'+estimate:null;
export const betaChanged='hq:electrical-beta-changed';

export function betaRoute({pathname,search},detached){
 const params=new URLSearchParams(search);
 if(detached)params.set('electricalBeta','popout');else params.delete('electricalBeta');
 const query=params.toString();
 return pathname+(query?'?'+query:'');
}

export function readBeta(storage,key){
 if(!key)return null;
 try{
  const raw=JSON.parse(storage.getItem(key)||'null');
  return raw?.version===1&&Array.isArray(raw.runs)?{...newWorkspace(),...raw}:null;
 }catch{return null;}
}

export function previewBeta(data){
 return (data?.runs||[]).filter(row=>row&&!row.archived).map(row=>{
  const lines=Array.isArray(row.lines)?row.lines.filter(line=>line&&typeof line==='object'):[];
  const shown=runReview({...row,name:'Preview',start:'',end:'',lines:lines.slice(0,30)}).rows;
  return {id:row.id,name:row.name||'Untitled work item',lineCount:lines.length,
   lines:shown.map(line=>({id:line.id,name:line.name||'Unnamed material',quantity:line.quantity,unit:line.unit||''}))};
 });
}

export function watchBeta(target,key,read){
 const storage=e=>{if(e.key===key||e.key===null)read();};
 const local=e=>{if(e.detail===key)read();};
 target.addEventListener('storage',storage);target.addEventListener(betaChanged,local);
 return ()=>{target.removeEventListener('storage',storage);target.removeEventListener(betaChanged,local);};
}

// Keep one writer per estimate in this browser. Abort queued locks on navigation;
// releasing the active lock lets a waiting tab reload the latest snapshot.
export function claimBetaWriter(locks,key,onAcquire,onFail){
 const controller=new AbortController();
 let release=()=>{};
 locks.request(key,{mode:'exclusive',signal:controller.signal},()=>{
  if(controller.signal.aborted)return;
  return new Promise(resolve=>{release=resolve;onAcquire();});
 }).catch(error=>{if(!controller.signal.aborted)onFail(error);});
 return ()=>{controller.abort();release();};
}
