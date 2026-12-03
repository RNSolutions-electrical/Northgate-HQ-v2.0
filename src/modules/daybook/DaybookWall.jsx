import { useEffect, useRef, useState } from 'react';
import { ClerkLoading, RedirectToSignIn, SignedIn, SignedOut, useAuth } from '@clerk/clerk-react';
import { withSupabaseTokenRetry } from '../../services/supabaseClient.js';
import './daybook-wall.css';

const lanes = [['committed', 'Committed'], ['request', 'New Requests']];
const intervalMs = 30000;

export default function DaybookWall() {
 return <><ClerkLoading><main className="wall-page">Checking sign-in…</main></ClerkLoading>
  <SignedIn><AuthenticatedWall /></SignedIn>
  <SignedOut><RedirectToSignIn /></SignedOut></>;
}

function AuthenticatedWall() {
 const {userId, getToken} = useAuth();
 return <Wall key={userId} userId={userId} getToken={getToken}/>;
}

function Wall({userId, getToken}) {
 const token = useRef(getToken);
 token.current=getToken;
 const [snapshot, setSnapshot]=useState(null);
 const [status, setStatus]=useState('Loading wall cards…');
 useEffect(()=>{
  if(!userId) return;
  let active=true, generation=0, controller, timeout;
  const refresh=async()=>{
   if(!active||document.hidden) return;
   const current=++generation;
   controller?.abort();
   clearTimeout(timeout);
   controller=new AbortController();
   const {signal}=controller;
   timeout=setTimeout(()=>{
    if(!active||current!==generation) return;
    generation++;controller.abort();setSnapshot(null);setStatus('Can’t reach Daybook. Reconnecting…');
   },10000);
   try {
    const {data,error}=await withSupabaseTokenRetry((...args)=>token.current(...args),async client=>{
     if(signal.aborted) throw Error('Refresh ended');
     const result=await client.rpc('get_daybook_wall_view').abortSignal(signal);
     if(result.error) throw result.error;
     return result;
    });
    if(error||!Array.isArray(data)) throw Error('Wall unavailable');
    if(active&&generation===current) {
     setSnapshot({cards:data, time:new Date()});setStatus('');
    }
   } catch {
    if(active&&generation===current) {setSnapshot(null);setStatus('Wall View unavailable. Checking again…');}
   } finally {if(generation===current) clearTimeout(timeout);}
  };
  const visibility=()=>{
   if(document.hidden){
    generation++;controller?.abort();clearTimeout(timeout);setSnapshot(null);setStatus('Refreshing wall cards…');
   } else refresh();
  };
  const offline=()=>{generation++;controller?.abort();clearTimeout(timeout);setSnapshot(null);setStatus('Offline. Waiting for a connection…');};
  const interval=setInterval(refresh,intervalMs);
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('online',refresh);
  window.addEventListener('offline',offline);
  refresh();
  return ()=>{
   active=false;controller?.abort();clearTimeout(timeout);clearInterval(interval);
   document.removeEventListener('visibilitychange',visibility);
   window.removeEventListener('online',refresh);
   window.removeEventListener('offline',offline);
  };
 },[userId]);

 return <main className="wall-page">
  <header className="wall-heading">
   <div><p className="wall-kicker">Daybook · Staging</p><h1>Workload board</h1></div>
   <div className="wall-controls">
    <span role="status">{snapshot ? 'Updated '+snapshot.time.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : status}</span>
    {document.fullscreenEnabled&&<button type="button" onClick={()=>{const change=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();change?.catch(()=>{});}}>Toggle fullscreen</button>}
   </div>
  </header>
  {snapshot&&<div className="wall-lanes">{lanes.map(([lane,label])=>{
   const cards=snapshot.cards.filter(card=>card.lane===lane);
   return <section className={'wall-lane wall-'+lane} key={lane}>
    <h2>{label} <span>{cards.length}</span></h2>
    {cards.length?<ul>{cards.map((card,index)=><li key={index}>
     <h3>{card.title}</h3>
     <p>{[card.priority&&'P'+card.priority,card.owner||(lane==='request'?'Unassigned':null),card.due&&'Due '+card.due].filter(Boolean).join(' · ')}</p>
    </li>)}</ul>:<p>No cards in this column.</p>}
   </section>;
  })}</div>}
 </main>;
}
