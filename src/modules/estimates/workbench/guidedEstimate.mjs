const stages=[
 ['package','Build the job package','Gather the bid set, scope, addenda, job address, and bid contacts. Identify the drawing revision and record what changed.','Estimate'],
 ['quotes','Request outside pricing','Verify quote-critical scope and details. Send lighting, gear, wire and subcontracted packages early and track replies.','Packages'],
 ['rules','Set categories and wiring rules','Separate what the work is from where it occurs. Compare other trades’ drawings and identify new, reworked, or existing scope.','Estimate'],
 ['count','Count and apply assemblies','Count one drawing at a time by area. Apply the right assemblies without changing the underlying count.','Estimate'],
 ['runs','Add connections, runs, and job costs','Measure connections separately when not covered. Build home runs by route and contents. Include labor, equipment, and job costs.','Estimate'],
 ['reconcile','Reconcile outside quotes','Compare scope and price, replace provisional values, and assign the gaps. Missing cost is not zero.','Packages'],
 ['questionnaire','Complete the questionnaire','Use Yes, No or Not Applicable. An N/A needs a reason. Blanks and No answers may go to review.',''],
 ['review','Review and resolve','Review flags, confirm scope coverage, and use the existing review tools. This pilot does not change approval permissions.','Finalization checklist'],
 ['proposal','Prepare the proposal','Use the bid set dates, accepted scope, qualifications, exclusions, and allowances. Keep the review appendix internal.','Proposal'],
];
export const guidedSteps=Object.freeze(stages.map(([id,title,instruction,destination])=>Object.freeze({id,title,instruction,destination})));
const prompts=[
  "Did you compare the architectural and electrical lighting schedules and account for differences?",
  "Did you check for missed fixture types?",
  "Did you check for transformers and other specialty equipment missing from the takeoff?",
  "Did you confirm the service source and overhead or underground route?",
  "Did you verify the size and number of service conduits?",
  "Did you account for the applicable overhead service or underground sleeves, excavation, trenching, and cut-and-patch?",
  "Did you check for shared neutrals?",
  "Did you confirm whether mechanical and plumbing controls are included, and who furnishes them?",
  "Did you verify lighting control requirements, including inverters, contactors, time clocks, overrides, sensors, and power packs where applicable?",
  "Did you include data board bonding where required?",
  "Did you account for lighting restoration where applicable?",
  "Did you account for out-of-radius fuel?",
  "Did you account for service-call fuel or truck charges?",
  "Did you carry layout time?",
  "Did you carry material acquisition time?",
  "Did you account for extra wire-pulling labor where needed?",
  "Did you carry equipment rental?",
  "Did you carry lift rental?",
  "Did you check for specialty tools?",
  "Did you account for material storage?",
  "Did you carry storage container costs for the required duration?",
  "Did you explicitly include or exclude the permit?",
  "Did you carry fire caulking where required?",
  "Did you carry labeling labor?",
  "Did you include phenolic equipment labels and available fault current labels where required?",
  "Did you carry PM time and cost?",
  "Did you verify smoke detector scope?",
  "Did you confirm whether TV/data uses Wi-Fi, CAT6, or RG6?",
  "Did you confirm traditional cans versus wafer fixtures?",
  "Did you confirm who provides the lighting package and identify any owner-supplied fixture specs or submittals needed before buyout?"
];
export const guidedQuestions=Object.freeze(prompts.map((text,i)=>Object.freeze({id:'q'+String(i+1).padStart(2,'0'),text})));
export const guidedAnswers=Object.freeze({yes:'Yes',no:'No',na:'Not Applicable'});
const keys=new Set(guidedQuestions.map(q=>q.id));
const stepIds=new Set(guidedSteps.map(s=>s.id));
const has=(obj,key)=>Object.prototype.hasOwnProperty.call(obj??{},key);
export function readGuidedEstimate(document){
 const x=document?.guidedEstimate;
 if(x?.version!==1)return null;
 const answers={};
 for(const id of keys){
  const row=x.answers?.[id];if(!has(guidedAnswers,row?.value))continue;
  answers[id]={value:row.value,...(row.value==='na'?{reason:typeof row.reason==='string'?row.reason.slice(0,500):''}:{})};
 }
 return {version:1,current:stepIds.has(x.current)?x.current:'package',completed:[...stepIds].filter(id=>Array.isArray(x.completed)&&x.completed.includes(id)),answers};
}
export function startGuidedEstimate(document){
 if(document?.guidedEstimate!=null){if(!readGuidedEstimate(document))throw Error('This guided workflow version is not supported.');return document;}
 return {...document,guidedEstimate:{version:1,current:'package',completed:[],answers:{}}};
}
export function changeGuidedEstimate(document,event){
 const x=readGuidedEstimate(document);if(!x)throw Error('Start the guided workflow first.');
 if(event.type==='step' && stepIds.has(event.id))x.current=event.id;
 else if(event.type==='complete' && stepIds.has(event.id))x.completed=event.complete?[...new Set([...x.completed,event.id])]:x.completed.filter(id=>id!==event.id);
 else if(event.type==='answer' && keys.has(event.id)){
  if(event.value==='')delete x.answers[event.id];
  else if(has(guidedAnswers,event.value)){
   const earlier=x.answers[event.id];
   x.answers[event.id]={value:event.value,...(event.value==='na'?{reason:typeof event.reason==='string'?event.reason.slice(0,500):earlier?.reason??''}:{})};
  }else throw Error('Choose a supported questionnaire answer.');
 }else throw Error('Invalid guided estimate change.');
 return {...document,guidedEstimate:{...document.guidedEstimate,...x}};
}
export function guidedQuestionnaire(document){
 const guided=readGuidedEstimate(document);if(!guided)return null;
 const questions=guidedQuestions.map(q=>{
  const answer=guided.answers[q.id],reason=answer?.reason?.trim()||'';
  return {...q,answer:answer?.value||'',reason,state:!answer?'unanswered':answer.value==='no'?'review':answer.value==='na'&&!reason?'reason-required':'addressed'};
 });
 return {questions,open:questions.filter(q=>q.state!=='addressed')};
}
