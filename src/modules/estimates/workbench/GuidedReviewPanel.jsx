import React,{useEffect,useMemo,useState} from 'react';
import {guidedReviewStatus} from './guidedReview.mjs';
import {guidedAnswers} from './guidedEstimate.mjs';

const dispositions={included:'Included',excluded:'Excluded',na:'Not Applicable'};
export function GuidedScopeEditor({document,locked,onPatch}){
 const scope=guidedReviewStatus(document).scope, [name,setName]=useState(''),[flag,setFlag]=useState('');
 function update(key,p){
  const next=scope.map(row=>row.key===key?{...row,...p}:row);
  onPatch({scope:next});
 }
 return <>
 <fieldset disabled={locked}><legend>Estimate categories and wiring</legend>
  {scope.map(row=><section key={row.key} style={{marginBottom:8}}>
   <strong>{row.label}</strong>{' '}
   <select aria-label={row.label+' disposition'} value={row.status} onChange={e=>update(row.key,{status:e.target.value})}>
    <option value="">Unreviewed</option>{Object.entries(dispositions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select>{' '}
   <select aria-label={row.label+' wiring method'} value={row.wiring} onChange={e=>update(row.key,{wiring:e.target.value})}>
    <option value="">Other or not selected</option><option value="mc">MC cable</option>
   </select>
   {row.wiring==='mc'&&<input aria-label={row.label+' MC coverage reference'} placeholder="Assembly, takeoff line, or drawing reference" maxLength={250}
    value={row.evidence} onChange={e=>update(row.key,{evidence:e.target.value})}/>}
  </section>)}
  <input value={name} aria-label="New estimate category" maxLength={120} onChange={e=>setName(e.target.value)}/>{' '}
  <button type="button" disabled={!name.trim()||scope.some(s=>s.key===name.trim().toLowerCase())} onClick={()=>{onPatch({scope:[...scope,{label:name.trim(),status:'',wiring:'',evidence:''}]});setName('');}}>Add category</button>
 </fieldset>
 <fieldset disabled={locked}><legend>Send a review flag</legend>
  {(document.guidedEstimate.flags||[]).map(f=><p key={f.id}>{f.text}</p>)}
  <input value={flag} maxLength={500} aria-label="New review flag" onChange={e=>setFlag(e.target.value)}/>{' '}
  <button type="button" disabled={!flag.trim()} onClick={()=>{onPatch({flags:[...(document.guidedEstimate.flags||[]),{id:'manual:'+crypto.randomUUID(),text:flag.trim()}]});setFlag('');}}>Flag for review</button>
 </fieldset>
 </>;
}

export default function GuidedReviewPanel({document,request,loadEvents,record,onReady,flagsOnly=false}){
 const [events,setEvents]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [target,setTarget]=useState('estimate'),[message,setMessage]=useState(''),[reasons,setReasons]=useState({});
 useEffect(()=>{let active=true;setEvents(null);setError('');loadEvents().then(rows=>{if(active)setEvents(rows);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[loadEvents]);
 const view=useMemo(()=>guidedReviewStatus(document,events??[],request?.destination_id),[document,events,request?.destination_id]);
 useEffect(()=>{onReady?.(events!==null&&!busy&&view.ready);},[onReady,events,busy,view.ready]);
 async function send(action,key,value='',note=''){
  if(!record||busy)return false;
  setBusy(true);setError('');
  try{const row=await record({action,target:key,value,note});setEvents(rows=>[...(rows??[]),row]);return true;}
  catch(e){setError(e.message||'Could not save the review action.');return false;}
  finally{setBusy(false);}
 }
 const noteField=k=><input aria-label={'Optional note for '+k} placeholder="Optional clearance note" maxLength={500} value={reasons[k]??''}
  onChange={e=>setReasons(old=>({...old,[k]:e.target.value}))}/>;
 const labels={note:'Note',scope:'Scope decision',clear:'Cleared',answer:'Answered'};
 const targets=[['estimate','Estimate'],...view.scope.map(x=>['category:'+x.key,x.label]),...view.flags.map(f=>['flag:'+f.id,f.text]),
  ...view.questions.map(q=>['question:'+q.id,q.text]),
  ...(document.quotes||[]).filter(q=>q.id).map(q=>['quote:'+q.id,q.name||q.title||'Quote']),
  ...(document.entries||[]).flatMap(e=>(e.items||[]).flatMap(i=>[['work:'+i.id,i.name],...(i.blankQuotes||[]).map(q=>['quote:'+q.id,q.name||'Quote']),...(i.lines||[]).map(l=>['resource:'+l.id,l.name])]))];
 return <section className="job-financials-form" aria-label="Guided estimate review">
  <h2>Guided estimate review</h2>
  {error&&<p role="alert">{error}</p>}
  {events===null?<p>Loading saved review history…</p>:<>
   {record&&<>
   {!flagsOnly&&<><p role="status">{view.ready?'Guided review checks are addressed. Existing approval requirements still apply.':'Finish category dispositions, questionnaire, and flags before approval.'}</p>
   <details open><summary>Category decisions</summary>{view.scope.map(row=><p key={row.key}>{row.label}{' '}
    <select disabled={busy} aria-label={row.label+' review disposition'} value={row.status} onChange={e=>send('scope',row.key,e.target.value)}>
     <option value="" disabled>Unreviewed</option>{Object.entries(dispositions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></p>)}</details>
   <details><summary>Questionnaire ({view.remainingQuestions.length} open)</summary>
    {view.questions.map(q=><div key={q.id} style={{marginBlock:10}}>
     <strong>{q.text}</strong><div>
     <select aria-label={q.text} value={q.answer} disabled={busy} onChange={e=>{const v=e.target.value;if(v==='na'){const reason=window.prompt('Why is this not applicable?',q.reason);if(!reason?.trim())return;send('answer',q.id,v,reason);}else send('answer',q.id,v);}}>
     <option value="" disabled>Unanswered</option>{Object.entries(guidedAnswers).map(([k,v])=><option key={k} value={k}>{v}</option>)}
     </select>
     {q.reason&&<span> {q.reason}</span>}
     {q.state==='reason-required'&&<button type="button" disabled={busy} onClick={()=>{const reason=window.prompt('Why is this not applicable?');if(reason?.trim())send('answer',q.id,'na',reason);}}>Add required reason</button>}
     {q.answer==='no'&&(view.clearances.has('question:'+q.id)?<small> Cleared by reviewer</small>:<>{noteField('question:'+q.id)}<button type="button" disabled={busy} onClick={()=>send('clear','question:'+q.id,'',reasons['question:'+q.id]??'')}>Clear No</button></>)}
     </div></div>)}
   </details>
   </>}
   <details open><summary>Review flags</summary>{view.flags.length===0?<p>No flags detected.</p>:view.flags.map(f=><div key={f.id}>
    <p>{f.kind}: {f.text}</p>{f.clearance?<small>Cleared in review</small>:<>{noteField(f.id)}<button type="button" disabled={busy} onClick={()=>send('clear',f.id,'',reasons[f.id]??'')}>Clear flag</button></>}
   </div>)}</details>
   {!flagsOnly&&<><label>Review note target<select value={target} onChange={e=>setTarget(e.target.value)}>{[...new Map(targets)].map(([key,label])=><option value={key} key={key}>{label||key}</option>)}</select></label>
   <label>Internal note<textarea value={message} maxLength={2000} onChange={e=>setMessage(e.target.value)}/></label>
   <button type="button" disabled={busy||!message.trim()} onClick={async()=>{if(await send('note',target,'',message))setMessage('');}}>Save review note</button></>}
   </>}
   <details open><summary>Internal review history</summary>
    {!events.length?<p>No saved reviewer actions yet.</p>:<ol>{events.map(e=><li key={e.id}>
     {labels[e.action]} · {targets.find(([id])=>id===e.target)?.[1]||e.target}{e.value?' · '+(guidedAnswers[e.value]||dispositions[e.value]||e.value):''}
     {' · '+(e.actor_name||e.actor)+' · '+new Date(e.happened_at).toLocaleString()}{e.note&&<p>{e.note}</p>}
    </li>)}</ol>}
   </details>
  </>}
 </section>;
}
