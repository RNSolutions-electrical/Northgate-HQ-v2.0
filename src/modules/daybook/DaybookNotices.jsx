import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {useAuth} from '@clerk/clerk-react';
import {useHref} from 'react-router-dom';
import {withSupabaseTokenRetry} from '../../services/supabaseClient.js';
import {bindTokenToActor} from '../dwelling-load/sessionSafety.js';
import {doorNoticeCheckMs,doorNoticeStorageKey,nextDoorNotices,readDoorNoticeSettings} from './daybookNoticeState.mjs';
import './daybookNotices.css';

const NoticeContext=createContext(null);
const available=['production','staging'].includes(import.meta.env.VITE_APP_ENV||'production');
const storage=()=>{try{return window.localStorage;}catch{return null;}};
export const useDaybookNotices=()=>useContext(NoticeContext);

export default function DaybookNotices({children}){
 const {userId,getToken}=useAuth();
 if(!available||!userId)return children;
 return <NoticeSession key={userId} actor={userId} getToken={getToken}>{children}</NoticeSession>;
}
function NoticeSession({actor,getToken,children}){
 const key=doorNoticeStorageKey(actor);
 const [enabled,setEnabled]=useState(()=>readDoorNoticeSettings(storage(),key).enabled);
 const [notice,setNotice]=useState(0),[settingsError,setSettingsError]=useState('');
 const running=useRef(false),lifecycle=useRef(0);
 const href=useHref('/daybook/?daybookApp=1&doorRequests=1');
 const setOptIn=useCallback(value=>{
  const s=storage();setSettingsError('');
  try{
   if(!s)throw Error('Browser storage is unavailable.');
   s.setItem(key,JSON.stringify({enabled:!!value,cursor:null}));
   setEnabled(!!value);if(!value)setNotice(0);
  }catch{setSettingsError('Could not save the notification preference in this browser.');}
 },[key]);
 useEffect(()=>{
  const sync=e=>{if(e.key!==key&&e.key!==null)return;const next=readDoorNoticeSettings(storage(),key).enabled;setEnabled(next);if(!next)setNotice(0);};
  window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[key]);
 useEffect(()=>{
  if(!enabled)return;
  const runId=++lifecycle.current;
  const active=()=>lifecycle.current===runId&&readDoorNoticeSettings(storage(),key).enabled;
  let timer=null,controller=null,backoffUntil=0;
  const foreground=()=>!document.hidden&&document.hasFocus();
  const poll=async()=>{
   if(!active()||!foreground()||running.current||Date.now()<backoffUntil)return;
   running.current=true;controller=new AbortController();
   try{
    const result=await withSupabaseTokenRetry(bindTokenToActor(getToken,actor,active),async db=>{
     if(!active())return null;
     const r=await db.rpc('get_daybook_door_requests',{p_wall:false}).abortSignal(controller.signal);
     if(r.error)throw r.error;
     return r.data?.requests;
    });
    if(!active()||!foreground())return;
    const commit=()=>{
     if(!active()||!foreground())return;
     const s=storage(),state=readDoorNoticeSettings(s,key);
     const update=nextDoorNotices(result,state.cursor);
     if(!s||!state.enabled||!update)return;
     s.setItem(key,JSON.stringify({enabled:true,cursor:update.cursor}));
     if(update.count>0)setNotice(previous=>previous+update.count);
    };
    if(navigator.locks)await navigator.locks.request(key+':notice',{ifAvailable:true},lock=>{if(lock)commit();});
    else commit();
   }catch{backoffUntil=Date.now()+60000;}
   finally{controller=null;running.current=false;}
  };
  timer=setInterval(poll,doorNoticeCheckMs);void poll();
  window.addEventListener('focus',poll);document.addEventListener('visibilitychange',poll);
  return()=>{lifecycle.current++;clearInterval(timer);controller?.abort();window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll);};
 },[actor,enabled,getToken,key]);
 return <NoticeContext.Provider value={{enabled,setOptIn,settingsError}}>
  {children}
  {notice>0&&<aside className="daybook-request-notice" aria-label="Daybook request notification">
   <p role="status">{notice===1?'New Daybook request.':notice+' new Daybook requests.'}</p>
   <div><a href={href} target="_blank" rel="noopener noreferrer" onClick={()=>setNotice(0)}>Open Door Requests</a>
    <button type="button" onClick={()=>setNotice(0)} aria-label="Dismiss Daybook notification">Dismiss</button></div>
  </aside>}
 </NoticeContext.Provider>;
}
