import {useLocation} from 'react-router-dom';
import {useDaybookNotices} from './DaybookNotices.jsx';
import {useCallback,useEffect,useState} from 'react';
import {useAuth} from '@clerk/clerk-react';
import {withSupabaseTokenRetry} from '../../services/supabaseClient.js';

export default function DaybookDoorPanel({onPrepare}){
 const {userId}=useAuth();
 return <DoorPanel key={userId} onPrepare={onPrepare}/>;
}

function DoorPanel({onPrepare}){
 const {getToken}=useAuth();
 const {search}=useLocation(),notices=useDaybookNotices();
 const [visible,setVisible]=useState(()=>new URLSearchParams(search).get('doorRequests')==='1'),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const rpc=useCallback((name,args)=>withSupabaseTokenRetry(getToken,async client=>{
  const r=await client.rpc(name,args);if(r.error)throw r.error;return r.data;
 }),[getToken]);
 const refresh=useCallback(async()=>{try{setResult(await rpc('get_daybook_door_requests',{p_wall:false}));setError('');}
 catch{setResult(null);setError('Door requests are unavailable.');}},[rpc]);
 useEffect(()=>{
  if(!visible)return;
  refresh();const timer=setInterval(refresh,30000);
  return ()=>clearInterval(timer);
 },[visible,refresh]);
 const update=async(name,args)=>{setBusy(true);try{await rpc(name,args);await refresh();}
 catch{setError('Change could not be confirmed.');}finally{setBusy(false);}};
 return <section className="daybook-door-panel">
  <button type="button" aria-expanded={visible} onClick={()=>setVisible(x=>!x)}>Door Requests</button>
  {visible&&<div>
    <h2>Door Requests</h2>
    {notices&&<div><label><input type="checkbox" checked={notices.enabled} onChange={e=>notices.setOptIn(e.target.checked)}/> Show popups for new requests in signed-in HQ apps</label>
     <p>Popups appear in the HQ window you’re using, without showing the request text. This preference is for this browser profile only.</p>
     {notices.settingsError&&<p role="alert">{notices.settingsError}</p>}</div>}
    <p>Anybody with the active QR can add plain text to New Requests without signing in. No one can read other requests from that link. Turning it off invalidates the current code.</p>
    {error&&<p role="alert">{error}</p>}
    {!result&&!error&&<p>Loading door settings…</p>}
    {result&&<>
     <button type="button" disabled={busy} onClick={()=>{
      if(!result.code&&!window.confirm('Enable a no-sign-in QR? Anyone who has the code can submit text directly to your wall.'))return;
      update('set_daybook_door_requests',{p_enabled:!result.code});
     }}>{result.code?'Turn off door QR':'Enable door QR'}</button>
     {' '}<button type="button" disabled={busy} onClick={refresh}>Refresh requests</button>
     {!result.requests.length?<p>No door requests.</p>:<ul>{result.requests.map(row=><li key={row.id}>
      <strong>{row.title}</strong>{row.beneficiary&&' · For: '+row.beneficiary}
      {' '}<button type="button" disabled={busy} onClick={()=>onPrepare(row)}>Prepare to-do</button>
      {' '}<button type="button" disabled={busy} onClick={()=>update('dismiss_daybook_door_request',{p_id:row.id})}>Remove from wall</button>
     </li>)}</ul>}
     <p>Preparing a to-do doesn’t remove the original request. Remove it here after you’ve saved the to-do.</p>
    </>}
  </div>}
 </section>;
}
