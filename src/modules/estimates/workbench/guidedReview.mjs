import {guidedQuestionnaire} from './guidedEstimate.mjs';

const statuses=['included','excluded','na'];
const clean=x=>typeof x==='string'?x.trim():'';
export const guidedScopeKey=value=>clean(value).toLowerCase()||'general';
const forItems=doc=>(doc.entries||[]).flatMap(group=>(group.items||[]).map(item=>({group,item,key:guidedScopeKey(group.section)})));

export function guidedScope(document){
 const records=new Map();
 for(const row of document.guidedEstimate?.scope||[]){
  const label=clean(row.label);
  if(!label||label.length>120)continue;
  const key=guidedScopeKey(label);
  records.set(key,{key,label,status:statuses.includes(row.status)?row.status:'',wiring:row.wiring==='mc'?'mc':'',evidence:typeof row.evidence==='string'?row.evidence.slice(0,250):''});
 }
 for(const {group,key} of forItems(document)){
  if(!records.has(key))records.set(key,{key,label:clean(group.section)||'General',status:'',wiring:'',evidence:''});
 }
 return [...records.values()];
}

export function guidedFlags(document){
 const guide=document.guidedEstimate;
 const own=(guide?.flags||[]).filter(f=>/^manual:[a-f0-9-]{36}$/.test(f?.id)&&clean(f.text)).map(f=>({...f,kind:'Manual'}));
 const items=forItems(document);
 for(const {item} of items){
  if(item.internalReview===true)own.push({id:'work:'+item.id,text:'Work item: '+item.name,kind:'Work item'});
  for(const line of item.lines||[])if(line.internalReview===true)own.push({id:'resource:'+line.id,text:'Resource: '+line.name,kind:'Resource'});
 }
 for(const row of guidedScope(document)){
  if(row.wiring!=='mc'||row.status==='excluded'||row.status==='na')continue;
  const entries=items.filter(x=>x.key===row.key);
  const devices=entries.reduce((sum,{item})=>/\breceptacles?\b/i.test(item.name||'')&&item.workQuantityUnit!=='LF'?sum+Math.max(0,Number(item.qty)||0):sum,0);
  const hasWiring=entries.some(({item})=>/\bmc\b/i.test(item.name||'')&&item.workQuantityUnit==='LF'||
   (item.lines||[]).some(l=>/\bmc\b/i.test(l.name||'')&&Number(l.qty)>0));
  if(devices>=2&&!clean(row.evidence)&&!hasWiring)own.push({id:'mc:'+row.key,kind:'Coverage check',
   text:row.label+': '+devices+' receptacles, MC wiring selected, and no MC cable quantity found. Check where device-to-device wiring is carried.'});
 }
 return own;
}

// Latest scoped events win for responses and clearances. Notes remain in history.
export function guidedReviewStatus(document,events=[],requestId=null){
 const current=events.filter(e=>requestId&&e.request_id===requestId);
 const responses=new Map(),clearances=new Map(),scopeDecisions=new Map();
 for(const e of current){
  if(e.action==='answer'){responses.set(e.target,e);clearances.delete('question:'+e.target);}
  if(e.action==='clear')clearances.set(e.target,e);
  if(e.action==='scope')scopeDecisions.set(e.target,e);
 }
 const answers={...document.guidedEstimate?.answers};
 for(const e of responses.values())answers[e.target]={value:e.value,reason:e.note};
 const questionnaire=guidedQuestionnaire({...document,guidedEstimate:{...document.guidedEstimate,answers}});
 const scope=guidedScope(document).map(x=>({...x,status:scopeDecisions.get(x.key)?.value??x.status}));
 const flags=guidedFlags(document).map(f=>({...f,clearance:clearances.get(f.id)}));
 const remainingQuestions=(questionnaire?.open||[]).filter(q=>q.state!=='review'||!clearances.has('question:'+q.id));
 return {scope,flags,questions:questionnaire?.questions||[],remainingQuestions,clearances,
  history:events,ready:!!questionnaire&&scope.length>0&&scope.every(x=>x.status)&&!remainingQuestions.length&&flags.every(f=>f.clearance)};
}
