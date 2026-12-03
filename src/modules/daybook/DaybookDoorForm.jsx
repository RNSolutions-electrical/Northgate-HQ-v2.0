import {useRef,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {createClient} from '@supabase/supabase-js';
import {doorCache,saveDoorCache,UUID} from './daybookDoor.mjs';
import './daybook-wall.css';

export default function DaybookDoorForm(){
 const code=useLocation().hash.slice(1).toLowerCase();
 return UUID.test(code)?<DoorForm code={code} key={code}/>:<main className="wall-page"><h1>Request link unavailable</h1><p>Scan the current code on the door.</p></main>;
}

function DoorForm({code}){
 const [saved,setSaved]=useState(()=>{try{return doorCache(window.localStorage,code);}catch{return [];}});
 const [form,setForm]=useState({title:'',beneficiary:''});
 const [edit,setEdit]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const working=useRef(false),pending=useRef(null);
 const send=async event=>{
  event.preventDefault();if(working.current)return;
  const title=form.title.trim(),beneficiary=form.beneficiary.trim();
  if(!title)return;
  const account=edit||pending.current||{id:crypto.randomUUID(),key:crypto.randomUUID()};
  if(!edit)pending.current=account;
  working.current=true;setBusy(true);setStatus('Sending…');
  try{
   const client=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'daybook-door-guest'}});
   const {data,error}=await client.rpc('submit_daybook_door_request',{
    p_code:code,p_id:account.id,p_key:account.key,p_title:title,p_beneficiary:beneficiary,p_edit:!!edit,
   }).abortSignal(AbortSignal.timeout(12000));
   if(error||data!==true)throw Error('Not accepted');
   const items=[{...account,title,beneficiary},...saved.filter(x=>x.id!==account.id)];
   setSaved(items);let stored=false;
   try{stored=saveDoorCache(window.localStorage,code,items);}catch{}
   setStatus((edit?'Request updated. ':'Request submitted to New Requests. ')+(stored?'Scan again in this browser to edit.':'This browser couldn’t save edit access for another visit.'));
   pending.current=null;setEdit(null);setForm({title:'',beneficiary:''});
  }catch{setStatus('Couldn’t confirm the request. Try again in a moment. If it was closed or the link changed, scan the current code.');}
  finally{working.current=false;setBusy(false);}
 };
 const reset=()=>{pending.current=null;setEdit(null);setForm({title:'',beneficiary:''});setStatus('');};
 return <main className="wall-page"><div className="door-request-form">
  <p className="wall-kicker">Daybook · Office door</p><h1>{edit?'Edit your request':'Add a request'}</h1>
  <p>Text you submit will appear on the office wall under New Requests. It is not a commitment. Don’t include private information.</p>
  <form onSubmit={send}>
   <label>Request<textarea required maxLength={120} rows={3} value={form.title} onChange={e=>setForm(x=>({...x,title:e.target.value}))}/></label>
   <label>Who it’s for <small>(optional)</small><input maxLength={60} value={form.beneficiary} onChange={e=>setForm(x=>({...x,beneficiary:e.target.value}))}/></label>
   <button disabled={busy}>{edit?'Save changes':'Submit request'}</button>
   {edit&&<button type="button" disabled={busy} onClick={reset}>Cancel edit</button>}
  </form>
  <p role="status">{status}</p>
  {saved.length>0&&<section aria-label="Requests from this browser"><h2>Your requests on this browser</h2><ul>{saved.map(item=><li key={item.id}>
    <span>{item.title}</span>{' '}<button type="button" disabled={busy} onClick={()=>{reset();setEdit(item);setForm(item);}}>Edit</button>
  </li>)}</ul></section>}
 </div></main>;
}
