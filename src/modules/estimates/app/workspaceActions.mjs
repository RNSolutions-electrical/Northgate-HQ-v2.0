const roles=['Estimate','Beta','Counter'];
const groupChannel=key=>key+':workspace-actions-v1';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function connectWorkspaceActions({key,getViews,onRemote=()=>{},Channel=globalThis.BroadcastChannel,discoveryMs=300,timeoutMs=16000}){
 const self=crypto.randomUUID(),channel=key&&Channel?new Channel(groupChannel(key)):null;
 const discovery=new Map(),pending=new Map(),remoteBusy=new Set();
 let closed=false,running=false;
 const localRoles=()=>roles.filter(role=>Object.hasOwn(getViews(),role));
 const check=async(role,phase)=>{
  const views=getViews(),names=phase==='save'?[role]:localRoles();
  if(!names.length||!views[role])return {ok:false,message:'This view is no longer open.'};
  try{
   if(phase==='save')return {ok:true,message:await views[role].save()};
   for(const name of names){
    const reason=views[name]?.refreshBlocker?.();
    if(reason)return {ok:false,message:name+': '+reason};
   }
   return {ok:true,message:'Ready to refresh.'};
  }catch(error){return {ok:false,message:String(error?.message||'Could not complete the action.').slice(0,300)};}
 };
 const reload=(role,message)=>getViews()[role]?.refresh?.(message);
 if(channel)channel.onmessage=async({data:m})=>{
  if(closed||typeof m?.request!=='string'||typeof m?.peer!=='string'||m.peer===self)return;
  if(m.type==='discover'){
   const open=localRoles();if(open.length)channel.postMessage({type:'offer',request:m.request,peer:self,roles:open});
  }else if(m.type==='offer'&&Array.isArray(m.roles)){
   discovery.get(m.request)?.set(m.peer,m.roles.filter(r=>roles.includes(r)));
  }else if(m.type==='perform'&&m.target===self&&roles.includes(m.role)&&['save','prepare','refresh'].includes(m.phase)){
   const busy=running||remoteBusy.size>0;
   if(!busy)remoteBusy.add(m.request);
   const result=busy?{ok:false,message:'Another workspace action is running.'}:await check(m.role,m.phase);
   if(!busy)remoteBusy.delete(m.request);
   if(closed)return;
   channel.postMessage({type:'result',request:m.request,peer:self,...result});
   if(!busy&&m.phase==='save')onRemote(m.role,result);
   if(!busy&&m.phase==='refresh'&&result.ok)reload(m.role,'Refreshed.');
  }else if(m.type==='result'&&typeof m.ok==='boolean'&&typeof m.message==='string'){
   const callback=pending.get(m.request);if(callback?.peer===m.peer)callback.finish({ok:m.ok,message:m.message});
  }
 };
 const call=async(peer,role,phase)=>{
  if(peer===self)return check(role,phase);
  return new Promise(resolve=>{
   const request=crypto.randomUUID();
   const finish=result=>{clearTimeout(timer);pending.delete(request);resolve(result);};
   const timer=setTimeout(()=>finish({ok:false,message:'No response from this window. Check it before retrying.'}),timeoutMs);
   pending.set(request,{peer,finish});channel.postMessage({type:'perform',request,peer:self,target:peer,role,phase});
  });
 };
 return {
  async run(role,action,all=false){
   if(closed||running||remoteBusy.size)return {ok:false,message:'Wait for the current workspace action to finish.'};
   if(!localRoles().includes(role))return {ok:false,message:'This view is not ready yet.'};
   if(all&&!channel)return {ok:false,message:'This browser cannot coordinate the other windows. Use each window’s own controls.'};
   running=true;
   try{
    const peers=new Map([[self,all?localRoles():[role]]]);
    if(all){
     const request=crypto.randomUUID();discovery.set(request,peers);
     channel.postMessage({type:'discover',request,peer:self});await delay(discoveryMs);discovery.delete(request);
    }
    if(closed)return {ok:false,message:'The estimate changed. Nothing else was requested.'};
    const views=roles.flatMap(r=>[...peers].filter(([,names])=>names.includes(r)).map(([id])=>({id,role:r})));
    const missing=all?roles.filter(r=>!views.some(v=>v.role===r)):[];
    const suffix=missing.length?' Not open: '+missing.join(', ')+'.':'';
    if(action==='save'){
     const results=[];
     for(const v of views){
      if(closed)break;
      results.push({...v,...await call(v.id,v.role,'save')});
     }
     return {ok:!closed&&results.every(r=>r.ok),message:results.map(r=>r.role+': '+r.message).join(' ') + suffix};
    }
    // Refresh is per tab: a tab may contain both Estimate and inline Beta.
    const windows=[...peers].map(([id,names])=>({id,role:id===self?role:names[0]}));
    const preflight=await Promise.all(windows.map(async w=>({...w,...await call(w.id,w.role,'prepare')})));
    const blocked=preflight.filter(r=>!r.ok);
    if(blocked.length||closed)return {ok:false,message:'Nothing refreshed. '+blocked.map(r=>r.message).join(' ')+suffix};
    // Ask the caller last so its status can survive a clean reload.
    const responses=await Promise.all(windows.filter(v=>v.id!==self).map(async w=>({...w,...await call(w.id,w.role,'refresh')})));
    if(closed)return {ok:false,message:'This estimate was closed before refresh finished.'};
    const own=await check(role,'refresh');
    const failures=responses.filter(r=>!r.ok).map(r=>r.role+': '+r.message);
    const result={ok:own.ok&&!failures.length,message:(own.ok?(failures.length?'Refreshed this window.':'Refreshed '+(all?'open estimator windows.':'this window.')):own.message)+(failures.length?' '+failures.join(' '):'')+suffix};
    if(own.ok)reload(role,result.message);
    return result;
   }finally{running=false;}
  },
  close(){
   closed=true;channel?.close();discovery.clear();
   for(const p of pending.values())p.finish({ok:false,message:'The workspace closed.'});
  }
 };
}
