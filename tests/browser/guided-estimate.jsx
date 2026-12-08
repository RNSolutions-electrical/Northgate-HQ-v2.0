import React,{useCallback,useState} from 'react';
import {createRoot} from 'react-dom/client';
import GuidedEstimate from '../../src/modules/estimates/workbench/GuidedEstimate.jsx';
import GuidedReviewPanel from '../../src/modules/estimates/workbench/GuidedReviewPanel.jsx';
import {guidedQuestions,startGuidedEstimate,changeGuidedEstimate} from '../../src/modules/estimates/workbench/guidedEstimate.mjs';
const sample=()=>({entries:[{section:'Floor 1',items:[{id:'rec',name:'Receptacles',qty:100,lines:[]}]}]});
const seeded=()=>({...startGuidedEstimate(sample()),guidedEstimate:{version:1,current:'review',completed:[],scope:[{label:'Floor 1',status:'included',wiring:'mc'}],answers:Object.fromEntries(guidedQuestions.map(q=>[q.id,{value:q.id==='q01'?'no':'yes'}]))}});
const events=JSON.parse(sessionStorage.getItem('guided-events')||'[]');
const load=async()=>structuredClone(events);
function Fixture(){
 const [doc,setDoc]=useState(()=>JSON.parse(sessionStorage.getItem('guided-fixture')||'null')||sample());
 const [request,setRequest]=useState(null),[ready,setReady]=useState(false);
 const record=useCallback(async e=>{
  const n={id:events.length+1,request_id:request,actor:'fixture-reviewer',happened_at:new Date().toISOString(),...e};
  events.push(n);sessionStorage.setItem('guided-events',JSON.stringify(events));return n;
 },[request]);
 return <>
  <button onClick={()=>{setDoc(seeded());setRequest('first');}}>Open synthetic submission</button>
  <button onClick={()=>{setReady(false);setRequest('second');}}>Simulate returned and resubmitted</button>
  {request?<><p data-testid="readiness">{ready?'Ready for approval':'Needs review'}</p><GuidedReviewPanel key={request} document={doc} request={{destination_id:request}} loadEvents={load} record={record} onReady={setReady}/></>:
   <GuidedEstimate document={doc} locked={false} onStart={()=>setDoc(startGuidedEstimate(doc))}
    onChange={e=>setDoc(d=>changeGuidedEstimate(d,e))} onGo={()=>{}}
    onPatch={patch=>setDoc(d=>({...d,guidedEstimate:{...d.guidedEstimate,...patch}}))}
    onSave={()=>sessionStorage.setItem('guided-fixture',JSON.stringify(doc))}/>}
 </>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
