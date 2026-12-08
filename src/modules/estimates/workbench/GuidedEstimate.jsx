import React,{useState} from 'react';
import GuidedReviewPanel,{GuidedScopeEditor} from './GuidedReviewPanel.jsx';
import {guidedSteps,guidedAnswers,readGuidedEstimate,guidedQuestionnaire} from './guidedEstimate.mjs';
const heading={display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'};
const panel={border:'1px solid #a9bbc6',borderRadius:8,padding:16,marginBlock:12};
export default function GuidedEstimate({document,locked,onStart,onChange,onGo,onSave,onPatch,loadReviewEvents}){
 const [readStep,setReadStep]=useState('');
 const guide=readGuidedEstimate(document),q=guidedQuestionnaire(document);
 if(!guide)return <section className="editor" style={panel} aria-label="Guided estimate">
  <h2>Help Me Build It</h2><p>The guided workflow uses this same estimate. You can return to the regular Estimate tab at any time.</p>
  {document.guidedEstimate!=null?<p role="alert">This estimate uses a newer guided workflow.</p>:<button type="button" disabled={locked} onClick={onStart}>Start guided workflow</button>}
 </section>;
 const index=guidedSteps.findIndex(s=>s.id===(locked&&readStep?readStep:guide.current)),step=guidedSteps[index];
 const go=id=>locked?setReadStep(id):onChange({type:'step',id});
 return <section className="editor" style={panel} aria-label="Guided estimate">
  <header style={heading}><h2>Help Me Build It</h2><button type="button" disabled={locked} onClick={onSave}>Save guided draft</button></header>
  <p>Step {index+1} of {guidedSteps.length}. Progress is saved with this estimate. Regular estimating remains available.</p>
  <nav className="actions" aria-label="Guided steps">{guidedSteps.map((s,i)=><button key={s.id} type="button" aria-current={s.id===step.id?'step':undefined} aria-pressed={s.id===step.id} onClick={()=>go(s.id)}>{i+1}. {s.title}{guide.completed.includes(s.id)?' (done)':''}</button>)}</nav>
  <h3>{step.title}</h3><p>{step.instruction}</p>
  {step.destination&&<button type="button" onClick={()=>onGo(step.destination)}>Open {step.destination}</button>}
  {['questionnaire','review'].includes(step.id)&&<p role="status">{q.open.length} of {q.questions.length} checks need attention. Blanks, No answers, and missing N/A reasons are shown here; you can still save the draft.</p>}
  {step.id==='rules'&&<GuidedScopeEditor document={document} locked={locked} onPatch={onPatch}/>}
  {step.id==='review'&&loadReviewEvents&&<GuidedReviewPanel document={document} loadEvents={loadReviewEvents}/>}
  {step.id==='questionnaire'&&q.questions.map((row,i)=><fieldset key={row.id} disabled={locked} style={{border:0,borderBottom:'1px solid #a9bbc6',padding:'8px 0'}}>
   <legend>{i+1}. {row.text}</legend>
   <select aria-label={row.text} value={row.answer} onChange={e=>onChange({type:'answer',id:row.id,value:e.target.value})}>
    <option value="">Unanswered</option>{Object.entries(guidedAnswers).map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select>
   {row.answer==='na'&&<label>Required reason for Not Applicable<input aria-invalid={row.state==='reason-required'} aria-required="true" maxLength={500} value={guide.answers[row.id]?.reason??''} onChange={e=>onChange({type:'answer',id:row.id,value:'na',reason:e.target.value})}/></label>}
   {row.state==='review'&&<small> Needs reviewer attention.</small>}
  </fieldset>)}
  {step.id==='review'&&q.open.length>0&&<ul>{q.open.map(row=><li key={row.id}>{row.text} ({row.state==='review'?'No':row.state==='reason-required'?'N/A reason missing':'Unanswered'})</li>)}</ul>}
  <div className="actions" style={{marginTop:12}}>
   <button type="button" disabled={index===0} onClick={()=>go(guidedSteps[index-1].id)}>Back</button>
   <button type="button" disabled={locked} onClick={()=>onChange({type:'complete',id:step.id,complete:!guide.completed.includes(step.id)})}>{guide.completed.includes(step.id)?'Reopen step':'Mark step done'}</button>
   <button type="button" disabled={index===guidedSteps.length-1} onClick={()=>go(guidedSteps[index+1].id)}>Next</button>
  </div>
 </section>;
}
