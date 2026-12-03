import React,{useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react';
import ElectricalBetaDrawing from './ElectricalBetaDrawing.jsx';
import BuilderCatalogueStarter from './BuilderCatalogueStarter.jsx';
import {builderCatalogueLine} from './builderCatalogue.mjs';
import DrawingAssemblyActions from './DrawingAssemblyActions.jsx';
import SharedAssemblyMaterialRow from './SharedAssemblyMaterialRow.jsx';
import {betaAssemblyResources,betaWorkForAssembly} from './drawingAssemblies.mjs';
import {basicEmtSuggestion,canMoveGroup,csvRequests,groupLabel,newRun,newWorkspace,quoteReview,runReview,searchMaterials,stepTimer} from './electricalBeta.mjs';
import {betaFile} from './electricalBetaFiles.mjs';
import {betaChanged,claimBetaWriter,readBeta} from './electricalBetaSync.mjs';
import {betaMaterialDraftLines} from './sharedWorkItems.mjs';
import {assemblyCountPending,liveAssemblyCount,savedAssemblyCount,withCarriedDrawingCount} from './assemblyDrawingCount.mjs';
import RibbonGlyph from './RibbonGlyph.jsx';
import './electricalBeta.css';
const id=()=>crypto.randomUUID();
const money=n=>n==null?'Unresolved':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const fromStorage=key=>{try{return readBeta(window.localStorage,key)||newWorkspace();}catch{return newWorkspace();}};
const input=(label,value,change,opts={})=><label>{label}<input {...opts} value={value??''} onChange={e=>change(e.target.value)}/></label>;
const select=(label,value,change,options)=><label>{label}<select value={value??''} onChange={e=>change(e.target.value)}>{options.map(o=><option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></label>;
const routeOptions=[['home','Home Run'],['conduit','Conduit Run'],['cable','Cable Run']];
const kindOptions=[...routeOptions,['device','Device Assembly'],['light','Lighting & Fixture'],['equipment','Equipment Connection'],['custom','Custom Assembly']];
export default function ElectricalBeta({storageKey,project,catalogue,listDrawings,loadDrawing,createDraft,onClose,onCountDrawing,drawingCounts,liveDrawingCount,sharedItems=[],publishSharedWork,detached=false,workspaceRef,workspaceTools,selectedSharedItemId,selectedSharedItemToken,onSelectSharedItem,loadAssemblies,recipeClient,recipeDivision,assemblyDocument,onUseAssemblyAsNew,renderWorkspaceTools}){
 const [data,showData]=useState(()=>fromStorage(storageKey)),[active,setActive]=useState(''),[tab,setTab]=useState('Work Items'),[now,setNow]=useState(Date.now),[query,setQuery]=useState(''),[std,setStd]=useState(true),[drawing,setDrawing]=useState(false),[err,setErr]=useState(''),[newName,setNewName]=useState(''),[groupName,setGroupName]=useState(''),[chosen,setChosen]=useState([]),[undo,setUndo]=useState(null);
 const run=data.runs.find(r=>r.id===active),qResult=quoteReview(data.quotes);
 const [drawingSources,setDrawingSources]=useState([]),[drawingNote,setDrawingNote]=useState(''),[savingCopy,setSavingCopy]=useState(false),[copy,setCopy]=useState(null),[copyError,setCopyError]=useState('');
 const [timerCorrection,setTimerCorrection]=useState(false),[newMinutes,setNewMinutes]=useState(''),[timerNote,setTimerNote]=useState('');
 const [quoteFileError,setQuoteFileError]=useState('');
 const [recipeIssue,setRecipeIssue]=useState('');
 const [assemblyOpen,setAssemblyOpen]=useState(false),[assemblyStatus,setAssemblyStatus]=useState('');
 const [lastRemoved,setLastRemoved]=useState(null);
 const [sharedStatus,setSharedStatus]=useState('');
 const [materialStatus,setMaterialStatus]=useState(null);
 const [selectionHint,setSelectionHint]=useState(false);
 const lastExternal=useRef(null),queuedExternal=useRef(null),followLatest=useRef(null),registeredSelection=useRef(null),activeSelection=useRef(active);
 activeSelection.current=active;
 const materialSweep=useRef(null),materialFailures=useRef(new Map()),materialQueued=useRef(false),confirmedDrafts=useRef(new Set());
 const pendingNames=useRef(new Map()),attachmentWrites=useRef(0),draftWriteFailed=useRef(false),betaDrawingRef=useRef(null);
 const shared=sharedItems.find(i=>i.id===active);
 const estimateMaterials=(shared?.materials||[]).filter(material=>!run?.lines.some(line=>line.id===material.id));
 const [counterStatus,setCounterStatus]=useState(''),[counterBusy,setCounterBusy]=useState(false);
 const counterAbort=useRef(null);
 useEffect(()=>()=>counterAbort.current?.abort(),[]);
 async function countDrawing(){
  if(!onCountDrawing||counterAbort.current)return;
  const controller=new AbortController();counterAbort.current=controller;
  setCounterBusy(true);setCounterStatus(detached?'Finding Drawings…':'Opening Drawings…');
  try{
   const workItemId=run&&publishSharedWork?await syncWorkName(run):shared?.id;
   if(controller.signal.aborted)return;
   const reply=await onCountDrawing({workItemId,signal:controller.signal,onUpdate:setCounterStatus});
   if(!controller.signal.aborted)setCounterStatus(reply.message);
  }catch(error){
   if(!controller.signal.aborted)setCounterStatus(error?.message||'Open Drawings and choose a work item to count.');
  }finally{
   counterAbort.current=null;if(!controller.signal.aborted)setCounterBusy(false);
  }
 }

 const inFlight=useRef(false);
 const materials=useMemo(()=>searchMaterials([...data.materials,...catalogue],query,std),[data.materials,catalogue,query,std]);
 const syncLocks=typeof navigator!=='undefined'&&navigator.locks;
 const writer=useRef(false),latest=useRef(data);
 const [editorReady,setEditorReady]=useState(false),[lockError,setLockError]=useState(false);
 useEffect(()=>{
  const ready=()=>{latest.current=fromStorage(storageKey);showData(latest.current);writer.current=true;setEditorReady(true);};
  if(!syncLocks){if(!detached)ready();return ()=>{writer.current=false;};}
  const release=claimBetaWriter(syncLocks,storageKey,ready,()=>setLockError(true));
  return ()=>{writer.current=false;release();};
 },[storageKey,syncLocks,detached]);
 const setData=update=>{
  if(!writer.current)return;
  const next=typeof update==='function'?update(latest.current):update;
  latest.current=next;showData(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));draftWriteFailed.current=false;window.dispatchEvent(new CustomEvent(betaChanged,{detail:storageKey}));setErr('');}
  catch{draftWriteFailed.current=true;setErr('Browser storage is unavailable. Export the review before closing.');}
 };
 useEffect(()=>{if(data.timer.started==null)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[data.timer.started]);
 const patch=(k,fn)=>setData(d=>({...d,[k]:fn(d[k])}));
 const patchRun=fn=>patch('runs',rs=>rs.map(r=>r.id===active?fn(r):r));
 const runFields=f=>patchRun(r=>({...r,...f}));
 function syncWorkName(candidate){
  const existing=sharedItems.find(i=>i.id===candidate.id),name=candidate.name.trim();
  if(!publishSharedWork)return Promise.resolve(existing?.id);
  if(!name)return Promise.reject(Error('Enter a work-item name before syncing.'));
  if(existing?.name===name)return Promise.resolve(existing.id);
  const pending=pendingNames.current.get(candidate.id);
  if(pending){
   if(pending.name===name)return pending.promise;
   return pending.promise.then(()=>{throw Error('The earlier name has synced. Save the edited name again.');});
  }
  setSharedStatus('Syncing work item…');
  const promise=publishSharedWork({id:candidate.id,name,previousName:candidate.sharedName??existing?.name})
   .then(result=>{
    if(!existing||existing.draft)confirmedDrafts.current.add(candidate.id);
    if(!existing&&activeSelection.current===candidate.id)registeredSelection.current=candidate.id;
    patch('runs',rows=>rows.map(r=>r.id===candidate.id?{...r,sharedName:name}:r));
    setSharedStatus('Work item linked. Ready in Drawings.');return result;
   }).catch(error=>{setSharedStatus(error.message||'Could not sync the work item. Your assembly draft is retained.');throw error;})
   .finally(()=>pendingNames.current.delete(candidate.id));
  pendingNames.current.set(candidate.id,{name,promise});
  return promise;
 }
 function commitWorkName(candidate){if(publishSharedWork&&candidate?.name.trim())syncWorkName(candidate).catch(()=>{});}
 useEffect(()=>{
 if(!editorReady)return;
  const remote=new Map(sharedItems.map(item=>[item.id,item.name]));
  const rows=latest.current.runs;
  if(rows.some(r=>r.sharedName&&r.sharedName===r.name&&remote.has(r.id)&&remote.get(r.id)!==r.sharedName)){
   patch('runs',rs=>rs.map(r=>r.sharedName&&r.sharedName===r.name&&remote.has(r.id)?{...r,name:remote.get(r.id),sharedName:remote.get(r.id)}:r));
  }
 },[sharedItems,editorReady]);
 function materialCandidates(includeFailed=false){
  const data=latest.current;
  const coveredScopes=[...new Set(data.quotes.filter(q=>q.mode!=='Reference')
   .flatMap(q=>String(q.scope||'').split(',').map(t=>t.trim().toLowerCase()).filter(Boolean)))];
  return data.runs.flatMap(r=>{
   const linked=sharedItems.find(item=>item.id===r.id);
   if(!(linked?.draft||(!linked&&confirmedDrafts.current.has(r.id)))||!(r.lines.length||r.sharedMaterialSignature))return [];
   const betaRun={lines:r.lines,feet:r.feet,count:r.count,coveredScopes};
   let signature,error;
   try{signature=JSON.stringify(betaMaterialDraftLines(betaRun));}
   catch(e){signature='invalid:'+JSON.stringify(betaRun);error=e;}
   return signature!==r.sharedMaterialSignature&&(includeFailed||materialFailures.current.get(r.id)!==signature)
    ?[{id:r.id,betaRun,signature,error}]:[];
  });
 }
 async function flushMaterials(explicit=false){
  if(!publishSharedWork||!writer.current)return true;
  if(materialSweep.current){const done=await materialSweep.current;return explicit&&done?flushMaterials(true):done;}
  const changes=materialCandidates(explicit);
  if(!changes.length)return true;
  materialQueued.current=false;
  const operation=(async()=>{
   let ok=true,errors=[];
   for(const change of changes){
    if(!writer.current)return false;
    try{
     if(change.error)throw change.error;
     await publishSharedWork({id:change.id,betaRun:change.betaRun});
     materialFailures.current.delete(change.id);
     patch('runs',rows=>rows.map(r=>r.id===change.id?{...r,sharedMaterialSignature:change.signature}:r));
    }catch(error){
     ok=false;materialFailures.current.set(change.id,change.signature);
     errors.push(error?.message||'Could not sync assembly materials to Estimate.');
    }
   }
   setMaterialStatus({ok,text:ok?'Materials synced to Estimate work drafts, not included in pricing.':[...new Set(errors)].join(' ')});
   return ok;
  })();
  materialSweep.current=operation;
  try{return await operation;}finally{if(materialSweep.current===operation)materialSweep.current=null;}
 }
 useEffect(()=>{
  if(!editorReady||!publishSharedWork||!materialCandidates().length){materialQueued.current=false;return;}
  materialQueued.current=true;
  const timer=setTimeout(()=>{materialQueued.current=false;void flushMaterials();},350);
  return()=>{clearTimeout(timer);materialQueued.current=false;};
 },[data.runs,data.quotes,sharedItems,editorReady,publishSharedWork,materialStatus]);
 function pickBetaItem(itemId,{emit=true}={}){
  queuedExternal.current=null;registeredSelection.current=null;setSelectionHint(false);
  setActive(itemId);setDrawing(false);setRecipeIssue('');setSharedStatus('');
  if(emit&&sharedItems.some(item=>item.id===itemId))onSelectSharedItem?.(itemId);
 }
 function followExternalSelection(){
  const target=queuedExternal.current;
  if(!target||!editorReady)return;
  if(target===active){queuedExternal.current=null;setSelectionHint(false);return;}
  if(!sharedItems.some(item=>item.id===target))return;
  const focus=window.document.activeElement;
  const editing=focus?.matches?.('input:not([type="button"]):not([type="checkbox"]), textarea, select')&&focus.closest('[data-estimator-surface="assemblies"]');
  if(drawing||assemblyOpen||editing||newName.trim()||groupName.trim()||(timerCorrection&&timerNote.trim())){
   setSelectionHint(true);return;
  }
  pickBetaItem(target,{emit:false});
 }
 followLatest.current=followExternalSelection;
 useEffect(()=>{
  const token=selectedSharedItemToken??selectedSharedItemId;
  if(token!==lastExternal.current){
   lastExternal.current=token;queuedExternal.current=selectedSharedItemId||null;
   if(!selectedSharedItemId)setSelectionHint(false);
  }
  followExternalSelection();
 },[selectedSharedItemId,selectedSharedItemToken,sharedItems,editorReady,drawing,assemblyOpen,newName,groupName,timerCorrection,timerNote]);
 useEffect(()=>{
  const itemId=registeredSelection.current;
  if(!itemId)return;
  if(active!==itemId){registeredSelection.current=null;return;}
  if(sharedItems.some(item=>item.id===itemId)){
   registeredSelection.current=null;onSelectSharedItem?.(itemId);
  }
 },[active,sharedItems,data.runs,onSelectSharedItem]);
 function openSharedItem(item){
  if(!latest.current.runs.some(r=>r.id===item.id)){
   const kind=savedAssemblyCount(drawingCounts,item.id)!==null||liveAssemblyCount(liveDrawingCount,item.id)!==null?'device':'custom';
   const r={...newRun(item.id,kind),name:item.name,sharedName:item.name};
   patch('runs',rows=>[...rows,r]);
  }
  pickBetaItem(item.id);
 }
 function startCountedAssembly(item,count){
  patch('runs',rows=>rows.some(r=>r.id===item.id)
   ?rows.map(r=>r.id===item.id?withCarriedDrawingCount(r,count):r)
   :[...rows,withCarriedDrawingCount({...newRun(item.id,'device'),name:item.name,sharedName:item.name},count)]);
  pickBetaItem(item.id);
 }

 const patchLine=(lineId,f)=>patchRun(r=>({...r,lines:r.lines.map(l=>l.id===lineId?{...l,...f}:l)}));
 const add=(kind,box)=>{const r=newRun(id(),kind);const title=kindOptions.find(x=>x[0]===kind)?.[1]||'Work item';let n=1;while(data.runs.some(x=>x.name===title+' '+n))n++;r.name=title+' '+n;r.startBoxId=box?.id||'';patch('runs',x=>[...x,r]);pickBetaItem(r.id);setTab('Work Items');};
 const materialLine=(m,f={},kind=run?.kind)=>builderCatalogueLine(m,kind,id(),f);
 const attachMaterial=m=>patchRun(r=>({...r,lines:[...r.lines,materialLine(m,{},r.kind==='custom'&&counting?'device':r.kind)]}));
 const addStarterParts=materials=>patchRun(r=>{
  const used=new Set([...estimateMaterials,...r.lines].map(line=>line.catalogueId).filter(Boolean));
  return {...r,lines:[...r.lines,...materials.filter(m=>!used.has(m.id)).map(m=>materialLine(m,{},r.kind))]};
 });
 const elapsed=Math.max(0,Math.floor((data.timer.ms+(data.timer.started==null?0:now-data.timer.started))/1000));
 const time=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(x=>String(x).padStart(2,'0')).join(':');
 const withEndpoints=r=>({...r,start:data.boxes.find(b=>b.id===r.startBoxId)?.name||r.start,end:data.boxes.find(b=>b.id===r.endBoxId)?.name||r.end});
 const totals=data.runs.map(withEndpoints).map(r=>({run:r,review:runReview(r)}));
 const localKey=r=>kindOptions.find(x=>x[0]===r.kind)?.[1]||'Work item';
 const route=run&&routeOptions.some(([k])=>k===run.kind);
 const savedDrawingCount=savedAssemblyCount(drawingCounts,active);
 const unsavedDrawingCount=liveAssemblyCount(liveDrawingCount,active);
 const savedCountPending=assemblyCountPending(liveDrawingCount,active,savedDrawingCount);
 const applyCountBlocked=unsavedDrawingCount!==null||savedCountPending;
 const counting=run&&(['device','light'].includes(run.kind)||(run.kind==='custom'&&(savedDrawingCount!==null||unsavedDrawingCount!==null||savedCountPending||!!run.countSource)));
 const groupOptions=[['','No group'],...data.groups.map(g=>[g.id,groupLabel(g.id,data.groups)])];
 const arrange=fn=>{setUndo({groups:data.groups,runs:data.runs.map(r=>({id:r.id,groupId:r.groupId||''}))});setData(fn);};
 const addGroup=()=>{if(!groupName.trim())return;const g={id:id(),name:groupName.trim(),parentId:'',collapsed:false};arrange(d=>({...d,groups:[...d.groups,g],runs:d.runs.map(r=>chosen.includes(r.id)?{...r,groupId:g.id}:r)}));setGroupName('');setChosen([]);};
 const restore=()=>{setData(d=>({...d,groups:undo.groups,runs:d.runs.map(r=>({...r,groupId:undo.runs.find(x=>x.id===r.id)?.groupId||''}))}));setUndo(null);};
 function workCard(r){
  return <li key={r.id}><label><input type="checkbox" checked={chosen.includes(r.id)} onChange={e=>setChosen(xs=>e.target.checked?[...xs,r.id]:xs.filter(x=>x!==r.id))}/> Select {r.name}</label>
   <button type="button" aria-pressed={active===r.id} onClick={()=>pickBetaItem(r.id)}>{r.name||localKey(r)}</button></li>;
 }
 function tree(parent=''){
  return data.groups.filter(g=>(g.parentId||'')===parent).map(g=><details key={g.id} open={!g.collapsed} className="eb-group" onToggle={e=>{const collapsed=!e.currentTarget.open;if(collapsed!==g.collapsed)patch('groups',gs=>gs.map(x=>x.id===g.id?{...x,collapsed}:x));}}><summary>{g.name}</summary>
   {select('Move group under',g.parentId,parentId=>arrange(d=>({...d,groups:d.groups.map(x=>x.id===g.id?{...x,parentId}:x)})),groupOptions.filter(([v])=>canMoveGroup(g.id,v,data.groups)))}
   <ul className="eb-items">{data.runs.filter(r=>r.groupId===g.id).map(workCard)}</ul>
   {tree(g.id)}
  </details>);
 }
 const current=run?runReview(withEndpoints(run)):null;
 async function showDrawing(force=false){
  if(drawing&&force!==true){setDrawing(false);return;}
  setDrawing(true);
  if(!listDrawings)return;
  setDrawingNote('Checking saved drawings…');
  try{const rows=await listDrawings();setDrawingSources(rows);setDrawingNote(rows.length?'':'No saved drawing package on this estimate. You can open the approved PDF from your computer.');}
  catch(e){setDrawingNote(e.message||'Saved drawings are unavailable. You can still open a local PDF.');}
 }
 const carrying=new Set(data.quotes.filter(q=>q.mode!=='Reference').flatMap(q=>String(q.scope||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)));
 const scopeCovered=l=>!!l.scope&&carrying.has(l.scope.trim().toLowerCase());
 const rawMaterial=totals.reduce((n,x)=>n+x.review.rows.reduce((s,l)=>s+(scopeCovered(l)?0:l.material??0),0),0);
 const gap=totals.reduce((n,x)=>n+x.review.open.length+x.review.rows.filter(l=>l.laborHours==null||!scopeCovered(l)&&l.material==null).length,0);
 function download(){
  const payload={project,exported:new Date().toISOString(),estimatingSeconds:elapsed,projectOnly:true,runs:totals,boxes:data.boxes,groups:data.groups,quotes:data.quotes,quoteReview:qResult,knownMaterial:rawMaterial,unresolvedCount:gap};
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=window.document.createElement('a');a.href=url;a.download='electrical-beta-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
 function downloadRequest(){
  const csv=csvRequests({runs:totals.map(r=>r.run)});
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=window.document.createElement('a');a.href=url;a.download='electrical-beta-quote-request.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
 function printReview(){
  const target=window.open('','_blank');if(!target){setCopyError('Allow a pop-up to print the assembly review.');return;}
  target.opener=null;
  const d=target.document;d.title=project+' · Assemblies review';
  const style=d.createElement('style');style.textContent='body{font:14px system-ui,sans-serif;margin:32px;color:#15263a} section{break-inside:avoid;border-top:1px solid #b5c2ce;margin:12px 0} h1,h2,h3{margin:12px 0 6px}@media print{body{margin:0}button{display:none}}';d.head.append(style);
  const add=(tag,value,to=d.body)=>{const el=d.createElement(tag);el.textContent=value;to.append(el);return el;};
  add('h1',project+' · Assemblies review');
  add('p','Internal assembly draft. This is not a proposal. Incomplete values are not zero.');
  add('p','Known material outside quotes: '+money(rawMaterial)+' | Carried quotes: '+money(qResult.carried)+' | Active estimating time: '+time);
  add('h2','Unresolved and exclusions');
  qResult.errors.forEach(e=>add('p',e));
  add('p',gap+' run or line issue(s). Verify shared boxes and accessories before release.');
  add('h2','Work and quantity sources');
  const sequence={home:0,conduit:1,cable:2,device:3,light:4,equipment:5,custom:6};
  for(const {run:r,review:v} of [...totals].sort((a,b)=>(sequence[a.run.kind]??7)-(sequence[b.run.kind]??7))){
   const target=add('section','');
   add('h3',r.name||'Untitled work item',target);
   add('p',[groupLabel(r.groupId,data.groups),r.start||r.end?[r.start,r.end].filter(Boolean).join(' to '):'',r.feet?r.feet+' feet ('+r.lengthSource+')':'',r.measurement?r.measurement.file+' page '+r.measurement.page:'',r.notes].filter(Boolean).join(' | '),target);
   if(v.open.length)add('p','Unresolved: '+v.open.join(', '),target);
   const ul=add('ul','',target);
   for(const l of v.rows)add('li',[l.name,(l.quantity??'Unresolved')+' '+l.unit,scopeCovered(l)?'Material covered by '+l.scope:money(l.material), (l.laborHours??'Unresolved')+' labor hours',l.source,l.notes].filter(Boolean).join(' | '),ul);
  }
  add('h2','Shared boxes');
  for(const b of data.boxes)add('p',b.name+' | Slack: '+(b.slack?'yes':'no')+' | Splices: '+(b.splices?'yes':'no')+' | '+(b.notes||''));
  add('h2','Vendor quotes');
  for(const q of data.quotes)add('p',[q.vendor,q.ref,q.mode,q.amount?money(Number(q.amount)):'Unpriced',q.qty&&q.mode==='Unit'?'Quoted qty '+q.qty:'',q.scope,q.fileName,q.notes].filter(Boolean).join(' | '));
  const button=add('button','Print or save PDF');button.addEventListener('click',()=>target.print());
 }
 const assemblySource=assemblyDocument?.blankWorkDrafts?.find(d=>d.item.id===active)?.item
  ||assemblyDocument?.entries?.flatMap(e=>e.items||[]).find(item=>item.id===active);
 const nativeAssemblyMaterials=new Map((assemblySource?.lines||[])
  .filter(line=>line.blankResourceKind!=='labor'&&!Object.hasOwn(assemblySource.betaMaterialSync||{},line.id))
  .map(line=>[line.id,line]));
 const canEditNativeMaterial=editorReady&&!!publishSharedWork&&shared?.draft;
 const editNativeMaterial=async(resource)=>{
  if(!writer.current||activeSelection.current!==active||!canEditNativeMaterial)throw Error('Select an editable work draft first.');
  return publishSharedWork({id:active,assemblyMaterial:resource});
 };
 const coveredAssemblyScopes=data.quotes.filter(q=>q.mode!=='Reference').flatMap(q=>String(q.scope||'').split(','));
 let assemblyItem=assemblySource??(shared?{...shared,qty:1,lines:shared.materials||[],blankQuotes:[]}:null);
 let assemblySourceError='';
 if(run)try{assemblyItem=betaWorkForAssembly(run,assemblyItem,coveredAssemblyScopes);}
 catch(e){assemblySourceError=e.message;assemblyItem=null;}
 async function useAsNewAssembly(assembly){
  if(!onUseAssemblyAsNew)throw Error('Creating shared work drafts is unavailable.');
  const itemId=await onUseAssemblyAsNew(assembly);
  if(typeof itemId!=='string'||!itemId)throw Error('The new work draft could not be confirmed. Check Estimate before trying again.');
  patch('runs',rows=>rows.some(r=>r.id===itemId)?rows:[...rows,{...newRun(itemId,'custom'),name:assembly.name.trim().slice(0,160),sharedName:assembly.name.trim().slice(0,160)}]);
  pickBetaItem(itemId);setTab('Work Items');registeredSelection.current=itemId;
  setAssemblyStatus('Created a new shared work draft from '+assembly.name+'. Nothing was included in Estimate totals.');
  return true;
 }
 function useAssembly(assembly){
  if(!writer.current)throw Error('Select a work draft in Assemblies first.');
  if(run&&activeSelection.current!==run.id)throw Error('Select a work draft in Assemblies first.');
  if(shared&&!shared.draft)throw Error('Open a new work draft before adding assembly resources.');
  const destination=assemblySource||{},base=assemblyDocument||{};
  const rates=(item)=>[item.laborRateOverride??base.rate,item.blankSlateHardRate??base.blankSlateHardRate??base.rate,item.materialMarkupOverride??base.materialMarkup??0].map(Number);
  if(rates(destination).some((rate,index)=>!Object.is(rate,rates(assembly)[index])))
   throw Error('This assembly uses a different labor rate or material markup. Use it as a new work draft to preserve those settings.');
  const resources=betaAssemblyResources(assembly);
  if(!run){
   const next={...newRun(shared?.id??id(),'custom'),name:shared?.name||String(assembly.name||'Assembly').slice(0,160),lines:resources};
   patch('runs',rows=>[...rows,next]);pickBetaItem(next.id);
   setAssemblyStatus('Created an assembly draft from '+assembly.name+'. Nothing was included in estimate totals.');
   return true;
  }
  patch('runs',rows=>rows.map(target=>target.id===run.id?{...target,lines:[...target.lines,...resources]}:target));
  setAssemblyStatus('Added '+resources.length+' resources from '+assembly.name+' to this draft. Nothing was included in estimate totals.');
  return true;
 }
 const assemblyActions=(loadAssemblies||recipeClient)&&<DrawingAssemblyActions key={'assembly:'+active} item={assemblyItem} document={assemblyDocument} loadAssemblies={loadAssemblies}
  recipeClient={recipeClient} recipeDivision={recipeDivision} onUse={useAssembly} canApply={(!shared||shared.draft)&&(!onUseAssemblyAsNew||!!run||!!shared)}
  useLabel={run||shared?'Add resources to work draft':'Use as a new assembly draft'} onUseAsNew={onUseAssemblyAsNew?useAsNewAssembly:undefined} onDialogChange={setAssemblyOpen}/>;
 function suggestEmt(){
  const result=basicEmtSuggestion(catalogue,run.emtSize,run.emtStyle);
  const selected=result.entries.filter(entry=>![...estimateMaterials,...run.lines].some(line=>line.catalogueId===entry.material.id));
  if(selected.length)patchRun(r=>({...r,lines:[...r.lines,...selected.map(x=>materialLine(x.material,{qty:x.qty,basis:x.basis,notes:x.note||''}))]}));
  setRecipeIssue(result.issues.join(' ')||(selected.length?'Starter lines added. Confirm counts and add conductors, supports and accessories.':'Those starter lines are already on this draft.'));
 }
 async function saveCopy(){
  if(!createDraft||inFlight.current||qResult.errors.length)return;
  inFlight.current=true;setSavingCopy(true);setCopyError('');
  try{setCopy(await createDraft({...data,runs:totals.map(r=>r.run)}));}
  catch(e){setCopyError(e.message||'Could not make a staging copy. Your assembly data is still here.');}
  finally{inFlight.current=false;setSavingCopy(false);}
 }
 async function attachQuote(q,file){
  if(!file)return;
  if(file.size>15*1024*1024){setQuoteFileError('Choose a quote file up to 15 MiB.');return;}
  setQuoteFileError('');
  attachmentWrites.current++;
  try{await betaFile('put',storageKey+':quote:'+q.id,file);patch('quotes',qs=>qs.map(x=>x.id===q.id?{...x,fileName:file.name}:x));}
  catch(e){setQuoteFileError(e.message||'Could not save the quote attachment in this browser.');}
  finally{attachmentWrites.current--;}
 }
 async function getQuoteFile(q){
  try{const file=await betaFile('get',storageKey+':quote:'+q.id);if(!file)throw Error('Quote attachment is unavailable in this browser.');
   const url=URL.createObjectURL(file),a=window.document.createElement('a');a.href=url;a.download=q.fileName;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }catch(e){setQuoteFileError(e.message||'Could not open the quote attachment.');}
 }
 function resetRehearsal(){
  if(!window.confirm('Clear the assembly drafts stored in this browser? This does not change saved estimates or work drafts.'))return;
  for(const q of data.quotes){if(q.fileName)betaFile('delete',storageKey+':quote:'+q.id).catch(()=>{});}
  setData(newWorkspace());pickBetaItem('');setTab('Work Items');setCopy(null);setDrawing(false);setUndo(null);setChosen([]);setLastRemoved(null);
 }
 useImperativeHandle(workspaceRef,()=>({
  refreshBlocker(){
   if(pendingNames.current.size||attachmentWrites.current||inFlight.current||counterAbort.current||materialSweep.current||materialQueued.current)return 'Wait for Assemblies to finish its current operation.';
   if(draftWriteFailed.current)return 'The assembly draft is still in memory. Save it or export the review before refreshing.';
   if(assemblyOpen||newName.trim()||groupName.trim()||(timerCorrection&&timerNote.trim()))return 'Finish or clear the open Assemblies form first.';
   return betaDrawingRef.current?.refreshBlocker?.()||'';
  },
  async saveWorkspace(){
   if(!writer.current)throw Error('This Assemblies window is waiting for the other window to release editing.');
   if(assemblyOpen)throw Error('Finish or close the assembly dialog before saving.');
   if(attachmentWrites.current||inFlight.current)throw Error('Wait for the attachment or estimate copy to finish in Assemblies.');
   let failedName=false;
   const names=await Promise.allSettled([...pendingNames.current.values()].map(entry=>entry.promise));
   failedName=names.some(result=>result.status==='rejected');
   if(!writer.current)throw Error('The Assemblies window closed before the draft could save.');
   try{
    localStorage.setItem(storageKey,JSON.stringify(latest.current));
    draftWriteFailed.current=false;
    window.dispatchEvent(new CustomEvent(betaChanged,{detail:storageKey}));setErr('');
   }catch{
    draftWriteFailed.current=true;
    throw Error('The assembly draft is still in memory. Export the review before closing.');
   }
   if(failedName)throw Error('The assembly draft saved in this browser, but a work-item name did not sync.');
   if(!await flushMaterials(true))throw Error('The assembly draft saved in this browser, but some materials did not sync. Check Assemblies for details.');
   return 'Rehearsal draft saved in this browser. Not applied to the estimate.';
  }
 }));
 if(!editorReady)return <section className="eb-shell">{!detached&&<h2>Assemblies</h2>}{renderWorkspaceTools?renderWorkspaceTools({}):workspaceTools}
  <p role="status">{lockError||(!syncLocks&&detached)?'This browser could not open a synchronized editor. Use Assemblies in the estimate tab instead.':'Waiting for the other Assemblies editor to close. The estimate tab can stay open; close only its Assemblies panel.'}</p>
  <button type="button" onClick={onClose}>Back to estimate</button></section>;

 return <div className="eb-shell" aria-label="Assemblies workspace" data-estimator-surface="assemblies" onBlurCapture={()=>setTimeout(()=>followLatest.current?.(),0)}>
   {renderWorkspaceTools?renderWorkspaceTools({
    assemblies:assemblyActions,
    tools:<div className="eb-row" role="group" aria-label="Electrical builders">{kindOptions.map(([kind,label])=><button key={kind} type="button" onClick={()=>{add(kind);setTab('Work Items');}}>Build {label}</button>)}{onCountDrawing&&<button type="button" onClick={countDrawing} disabled={counterBusy}><RibbonGlyph id="count"/>Count</button>}</div>,
    onUseMaterial:run&&(!shared||shared.draft)?material=>{
     if(!writer.current||activeSelection.current!==run.id)throw Error('Select the work draft again before adding materials.');
     attachMaterial(material);setTab('Work Items');
    }:undefined,
    itemLabel:run?.name
   }):workspaceTools}
   <header className="eb-header"><div>{!detached&&<h2>Assemblies</h2>}<p>Assembly work stays in drafts until you explicitly include it from Estimate. Saving an assembly copy is a separate Library action.</p></div>
    <div><strong>Estimating time {time}</strong> <button type="button" onClick={()=>{const n=Date.now();setNow(n);patch('timer',t=>stepTimer(t,t.started==null,n));}}>{data.timer.started!=null?'Pause':elapsed?'Resume':'Start'}</button> <button type="button" disabled={data.timer.started!=null} onClick={()=>{setNewMinutes(String(Math.round(elapsed/60)));setTimerNote('');setTimerCorrection(v=>!v);}}>Correct time</button> <button type="button" onClick={onClose}>Back to estimate</button></div></header>
   {timerCorrection&&<div className="eb-row">
    {input('Total estimating minutes',newMinutes,setNewMinutes,{type:'number',min:0,step:'any'})}{input('Correction note',timerNote,setTimerNote)}
    <button type="button" disabled={!timerNote.trim()||newMinutes===''||!Number.isFinite(Number(newMinutes))||Number(newMinutes)<0||data.timer.started!=null} onClick={()=>{patch('timer',t=>({...t,ms:Number(newMinutes)*60000,corrections:[...(t.corrections||[]),{before:t.ms,after:Number(newMinutes)*60000,note:timerNote.trim(),at:new Date().toISOString()}]}));setTimerCorrection(false);}}>Save time correction</button>
   </div>}
   {err&&<p role="alert">{err}</p>}
   <nav className="eb-nav" aria-label="Assemblies tabs">{['Work Items','Vendor Quotes','Review'].map(t=><button type="button" aria-pressed={tab===t} key={t} onClick={()=>setTab(t)}>{t}</button>)}{tab==='Review'&&<button type="button" onClick={resetRehearsal}>Reset this browser rehearsal</button>}</nav>
   {counterStatus&&<p role="status">{counterStatus}</p>}
   {sharedStatus&&<p role="status">{sharedStatus}</p>}
   {materialStatus&&<p role={materialStatus.ok?'status':'alert'}>{materialStatus.text}</p>}
   {selectionHint&&<p role="status">Another screen selected a work item. Finish your current edit or close the drawing to follow that selection.</p>}
   {tab==='Work Items'&&<div className="eb-grid">
    <aside><h3>Work items</h3><div className="eb-row">{kindOptions.map(([k,label])=><button type="button" key={k} onClick={()=>add(k)}>+ {label}</button>)}</div>
    <button type="button" onClick={()=>{add('conduit');showDrawing(true);}}>Draw a run first</button>
    {tree()}
    {sharedItems.some(i=>!data.runs.some(r=>r.id===i.id))&&<details open><summary>Work items from Estimate &amp; Drawings</summary>
     <ul className="eb-items">{sharedItems.filter(i=>!data.runs.some(r=>r.id===i.id)).map(i=><li key={i.id}><button type="button" aria-pressed={active===i.id} onClick={()=>openSharedItem(i)}>{i.name}</button><small>{i.draft?' Draft':' Included'}</small></li>)}</ul>
    </details>}
    <ul className="eb-items">{data.runs.filter(r=>!r.groupId||!data.groups.some(g=>g.id===r.groupId)).map(workCard)}</ul>
    {input('New group name',groupName,setGroupName)} <button type="button" disabled={!groupName.trim()} onClick={addGroup}>{chosen.length?'Group selected':'Add group'}</button> <button type="button" disabled={!undo} onClick={restore}>Undo organization change</button>
    {lastRemoved&&<button type="button" onClick={()=>{patch('runs',rs=>[...rs,lastRemoved]);pickBetaItem(lastRemoved.id);setLastRemoved(null);}}>Restore removed work item</button>}
    <h3>Shared junction boxes</h3><button type="button" onClick={()=>patch('boxes',x=>[...x,{id:id(),name:'Junction Box '+(x.length+1),notes:'',slack:true,splices:false}])}>+ Junction box</button>
    {data.boxes.map(b=><div className="eb-box" key={b.id}>
      {input('Box name',b.name,name=>patch('boxes',xs=>xs.map(x=>x.id===b.id?{...x,name}:x)))}
      {input('Box scope notes',b.notes,notes=>patch('boxes',xs=>xs.map(x=>x.id===b.id?{...x,notes}:x)))}
      <label><input type="checkbox" checked={b.slack} onChange={e=>patch('boxes',xs=>xs.map(x=>x.id===b.id?{...x,slack:e.target.checked}:x))}/> Allow wire slack</label>
      <label><input type="checkbox" checked={b.splices} onChange={e=>patch('boxes',xs=>xs.map(x=>x.id===b.id?{...x,splices:e.target.checked}:x))}/> Include splices</label>
      <button type="button" onClick={()=>add('conduit',b)}>+ Branch from this box</button>
    </div>)}</aside>
    <section><h3>{run?localKey(run):shared?shared.name:'Create a run to start'}</h3>
    {!run&&shared&&<><p>Selected in Estimate or Drawings.</p>
     {estimateMaterials.length>0&&<ul>{estimateMaterials.map(l=><li key={l.id}>{l.name} · {l.qty===''?'Quantity unresolved':l.qty+' '+l.unit}</li>)}</ul>}
     <button type="button" onClick={()=>openSharedItem(shared)}>Start assembly details</button>
     {(savedDrawingCount!==null||unsavedDrawingCount!==null||savedCountPending)&&<div className="eb-box" role="group" aria-label="Drawing count for this work item">
      {unsavedDrawingCount!==null&&<p>Unsaved drawing count: <strong>{unsavedDrawingCount} EA</strong>. Save drawing marks before applying.</p>}
      {savedCountPending&&unsavedDrawingCount===null&&<p>The latest count from the open drawing package isn’t available as a saved count yet.</p>}
      {savedDrawingCount!==null&&<><p>Saved drawing count: <strong>{savedDrawingCount.quantity} EA</strong>{savedDrawingCount.date&&' · package '+savedDrawingCount.date}</p>
       <button type="button" disabled={applyCountBlocked} onClick={()=>startCountedAssembly(shared,savedDrawingCount)}>Apply to carried count</button></>}
     </div>}
    </>}
    {!renderWorkspaceTools&&assemblyActions}
    {assemblyStatus&&<p role="status">{assemblyStatus}</p>}
    {assemblySourceError&&<p role="alert">{assemblySourceError}</p>}
    {run&&<>
    <div className="eb-row">
     {input('Work-item name',run.name,name=>runFields({name}),{maxLength:160,readOnly:!!shared&&!shared.draft,
      onBlur:()=>commitWorkName(run),onKeyDown:event=>{if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();}}})}
     {publishSharedWork&&(!shared||shared.draft)&&<button type="button" onClick={()=>commitWorkName(run)} disabled={!run.name.trim()||shared?.name===run.name}>Save name &amp; sync</button>}
     {shared&&<small>Linked to Estimate and Drawings{shared.draft?' (draft)':''}</small>}

     {route&&select('Run type',run.kind,kind=>runFields({kind}),routeOptions)}
     {select('Move to group',run.groupId,groupId=>arrange(d=>({...d,runs:d.runs.map(r=>r.id===active?{...r,groupId}:r)})),groupOptions)}
     {select('Link related item',run.relatedId,relatedId=>runFields({relatedId}),[['','None'],...data.runs.filter(r=>r.id!==active).map(r=>[r.id,r.name])])}
     {route&&<>{input('Start point',run.start,start=>runFields({start}),{disabled:!!run.startBoxId})}
     {select('Start at box',run.startBoxId,startBoxId=>runFields({startBoxId}),[['','Manual start'],...data.boxes.map(b=>[b.id,b.name])])}
     {input('End point',run.end,end=>runFields({end}),{disabled:!!run.endBoxId})}
     {select('End at box',run.endBoxId,endBoxId=>runFields({endBoxId}),[['','Manual end'],...data.boxes.map(b=>[b.id,b.name])])}
     {input('Carried length (ft)',run.feet,feet=>runFields({feet,lengthSource:'Manual',measurement:null}),{type:'number',min:0,step:'any'})}
     {input('Conduit or cable size',run.size,size=>runFields({size}))}</>}
     {input('Scope and notes',run.notes,notes=>runFields({notes}))}
    </div>
    {route&&<p>Length basis: {run.lengthSource}{run.measurement?' · '+run.measurement.file+' · page '+run.measurement.page:''}</p>}
    {route&&run.kind!=='cable'&&<details className="eb-box"><summary>Start with common EMT</summary><div className="eb-row">
      {select('EMT trade size',run.emtSize,v=>runFields({emtSize:v}),[['','Choose'],['1/2','½ inch'],['3/4','¾ inch'],['1','1 inch']])}
      {select('Fitting style',run.emtStyle,v=>runFields({emtStyle:v}),[['','Choose'],['SET-SCREW','Set screw'],['COMPRESSION','Compression'],['RAINTIGHT-COMPRESSION','Rain-tight compression']])}
      <button type="button" onClick={suggestEmt}>Add starter materials</button>
    </div><p>Use these suggestions for an EMT run with two connector terminations. Review all fittings, fittings already in other assemblies, and conductor counts.</p>{recipeIssue&&<p role="status">{recipeIssue}</p>}</details>}
    <div className="eb-row">{route&&<button type="button" onClick={showDrawing}>{drawing?'Hide drawing':'Measure on drawing'}</button>}
     <button type="button" onClick={()=>{setLastRemoved(run);patch('runs',rs=>rs.filter(r=>r.id!==active));setChosen(xs=>xs.filter(x=>x!==active));pickBetaItem('');}}>Remove assembly work item</button></div>
    {counting&&<div className="eb-box" role="group" aria-label="Device or fixture counts">
     <div className="eb-row">
      {input('Carried device or fixture count',run.count,count=>runFields({count,countSheets:[],countSource:null}),{type:'number',min:0,step:1})}
      {onCountDrawing&&<button type="button" onClick={countDrawing} disabled={counterBusy}>Count</button>}
      {savedDrawingCount!==null&&<button type="button" disabled={applyCountBlocked||(run.countSource?.packageId===savedDrawingCount.packageId&&Number(run.count)===savedDrawingCount.quantity)}
       onClick={()=>patchRun(currentRun=>withCarriedDrawingCount(currentRun,savedDrawingCount))}>
       {run.count!==''&&run.count!=null&&Number(run.count)!==savedDrawingCount.quantity?'Replace carried count':'Apply to carried count'}
      </button>}
     </div>
     {unsavedDrawingCount!==null&&<p>Unsaved drawing count: <strong>{unsavedDrawingCount} EA</strong>. Save drawing marks before applying.</p>}
     {savedCountPending&&unsavedDrawingCount===null&&<p>The latest count from the open drawing package isn’t available as a saved count yet.</p>}
     <p>{savedDrawingCount!==null?<>Saved drawing count: <strong>{savedDrawingCount.quantity} EA</strong>{savedDrawingCount.date&&' · package '+savedDrawingCount.date}</>:<>No saved drawing count for this work item. Count in Drawings, then save the drawing marks.</>}</p>
     {run.countSource&&<small>Carried from {run.countSource.date?'drawing package '+run.countSource.date:'a saved drawing package'}. Later drawing edits won’t replace it automatically.</small>}
     {run.countSheets?.length>0&&<small>Previous drawing counts: {run.countSheets.map(s=>s.file+' page '+s.page+': '+s.points.length).join(' · ')}</small>}
     <small>Applying a count sets this assembly’s quantity basis. It doesn’t change the drawing marks or included estimate totals.</small>
    </div>}
    {drawing&&<>{drawingNote&&<p role="status">{drawingNote}</p>}<ElectricalBetaDrawing key={run.id} workspaceRef={betaDrawingRef} onCarry={runFields} drawingSources={drawingSources} loadDrawing={loadDrawing}/></>}
    {counting&&run.kind==='custom'&&<div className="eb-row">{select('Catalog builder type','',kind=>{if(kind)runFields({kind});},[['','Choose a type to build from the catalog'],['device','Device Assembly'],['light','Lighting & Fixture']])}</div>}
    {['device','light'].includes(run.kind)&&<BuilderCatalogueStarter key={run.id+':'+run.kind} kind={run.kind} catalogue={catalogue} lines={[...estimateMaterials,...run.lines]} onAdd={addStarterParts}/>}
    <h3>Add material</h3>
    <div className="eb-row">{input('Search catalog',query,setQuery)}<button type="button" aria-pressed={std} onClick={()=>setStd(true)}>Standard</button><button type="button" aria-pressed={!std} onClick={()=>setStd(false)}>Full</button></div>
    <p>{std?'Standard starter set: existing records matched to the catalog rules. Unmatched items remain available in Full.':'Full catalog. Limit 60 results per search.'}</p>
    {materials.length?<ul className="eb-catalog">{materials.map(m=><li key={m.id}><button type="button" onClick={()=>attachMaterial(m)}>+ {m.name}</button> <small>{m.material_code||'Project-only material'} · {m.unit} · {money(m.price)} · {m.hours==null||m.hours===''?'Labor unresolved':m.hours+' hr/unit'}</small></li>)}</ul>:<p>No matching records.</p>}
    <div className="eb-row">{input('New project-only material',newName,setNewName)}<button type="button" disabled={!newName.trim()} onClick={()=>{const m={id:id(),betaLocal:true,name:newName.trim(),unit:'EA'};patch('materials',x=>[...x,m]);attachMaterial(m);setNewName('');}}>Create and add</button></div>
    <div className="eb-table"><table><thead><tr>{['Material','Qty factor','Basis','Unit','Unit cost','Hours/unit','Quote scope tag','Extended','Action'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>
      {current.rows.map(l=><tr key={l.id}><td>{input('Material name',l.name,name=>patchLine(l.id,{name}))}<small>{l.materialCode||'Project-only'} · {l.source}{l.laborValueSource?' · Labor: '+l.laborValueSource:''}</small></td>
       <td>{input('Quantity factor',l.qty,qty=>patchLine(l.id,{qty}),{type:'number',min:0,step:'any'})}</td>
       <td>{select('Quantity basis',l.basis,basis=>patchLine(l.id,{basis}),[['Fixed','Fixed qty'],['LF','Per run ft'],...(counting?[['Count','Per carried device']]:[])])}</td>
       <td>{input('Vendor / labor unit',l.unit,unit=>patchLine(l.id,{unit,...(l.catalogueId&&unit!==l.unit?{catalogueId:null,materialCode:undefined,price:'',hours:'',source:'Unit changed; re-enter pricing and labor',priceSource:undefined,priceSourceUpdatedAt:undefined,laborSourceUpdatedAt:undefined,laborValueSource:undefined}:{})}))}</td>
       <td>{input('Unit price',l.price,price=>patchLine(l.id,{price,source:'Project override',priceSource:'estimate_override',priceSourceUpdatedAt:undefined,priceOverride:true}),{type:'number',min:0,step:'any'})}</td>
       <td>{input('Hours per unit',l.hours,hours=>patchLine(l.id,{hours,laborOverride:true,laborSourceUpdatedAt:undefined,laborValueSource:undefined}),{type:'number',min:0,step:'any'})}</td>
       <td>{input('Scope tag',l.scope,scope=>patchLine(l.id,{scope}))}</td><td>{scopeCovered(l)?'Covered by quote':money(l.material)}</td>
       <td><button type="button" onClick={()=>patchRun(r=>({...r,lines:r.lines.filter(x=>x.id!==l.id)}))}>Remove</button></td></tr>)}
      {estimateMaterials.map(l=>canEditNativeMaterial&&nativeAssemblyMaterials.has(l.id)
       ?<SharedAssemblyMaterialRow key={l.id} line={nativeAssemblyMaterials.get(l.id)} onCommit={editNativeMaterial}/>
       :<tr key={l.id}><td><strong>{l.name}</strong><small>From Estimate</small></td>
       <td>{l.qty===''?'Unresolved':l.qty}</td><td>Estimate quantity</td><td>{l.unit}</td>
       <td>{l.priceNotApplicable?'N/A':money(l.price===''?null:l.price)}</td><td>{l.hoursNotApplicable?'N/A':l.hours===''||l.hours==null?'Unresolved':l.hours}</td>
       <td>—</td><td>See Estimate</td><td>Edit in Estimate</td></tr>)}
    </tbody></table></div>
    {estimateMaterials.length>0&&<p>{canEditNativeMaterial?'Use Save row to sync edits on shared draft materials.':'These materials are read-only here.'} Their pricing is shown in Estimate and isn’t counted again in the assembly builder subtotal.</p>}
    {current.open.length>0&&<p>Still open: {current.open.join(', ')}.</p>}{current.unlabored>0&&<p>{current.unlabored} material line(s) without a usable labor basis.</p>}
    </>}</section></div>}
   {tab==='Vendor Quotes'&&<section><h3>Vendor quote intake</h3><p>Use stable comma-separated scope tags (for example, gear-a or fixture-l1). A material line with the same tag keeps its quantity and labor, but its material price is replaced by the carried quote. Reference-only quotes do not add any cost.</p>
    {quoteFileError&&<p role="alert">{quoteFileError}</p>}
    <div className="eb-row"><button type="button" onClick={()=>patch('quotes',qs=>[...qs,{id:id(),vendor:'',ref:'',mode:'Package',amount:'',scope:'',qty:'1',notes:''}])}>+ Add Quote</button>
    <button type="button" disabled={!totals.some(x=>x.review.rows.some(l=>l.scope?.trim()))} onClick={downloadRequest}>Export requested scope to CSV</button></div>
    {data.quotes.map(q=>{const edit=f=>patch('quotes',qs=>qs.map(x=>x.id===q.id?{...x,...f}:x));return <div className="eb-box eb-row" key={q.id}>
      {input('Vendor',q.vendor,vendor=>edit({vendor}))}{input('Quote reference',q.ref,ref=>edit({ref}))}{select('Price treatment',q.mode,mode=>edit({mode}),[['Package','Package / line total'],['Unit','Unit price'],['Reference','Reference only']])}
      {input('Quoted amount',q.amount,amount=>edit({amount}),{type:'number',min:0,step:'any'})}
      {q.mode==='Unit'&&input('Quoted quantity',q.qty,qty=>edit({qty}),{type:'number',min:0,step:'any'})}
      {input('Scope tag(s)',q.scope,scope=>edit({scope}))}{input('Quote notes',q.notes,notes=>edit({notes}))}
      <label>Attach vendor quote<input type="file" accept=".pdf,.xls,.xlsx,.csv,application/pdf" onChange={e=>attachQuote(q,e.currentTarget.files?.[0])}/></label>
      {q.fileName&&<button type="button" onClick={()=>getQuoteFile(q)}>Download {q.fileName}</button>}
      <button type="button" onClick={()=>{patch('quotes',qs=>qs.filter(x=>x.id!==q.id));if(q.fileName)betaFile('delete',storageKey+':quote:'+q.id).catch(()=>{});}}>Remove quote</button></div>;})}
    <p>Carried quotes: {money(qResult.carried)}</p>{qResult.errors.map((e,i)=><p key={i} role="alert">{e}</p>)}
   </section>}
   {tab==='Review'&&<section><h3>Internal assembly review</h3>
    <p>Known material outside quotes: {money(rawMaterial)}. Carried quotes: {money(qResult.carried)}. {gap} run or line issue(s). {data.boxes.length} shared box record(s); review box materials separately.</p>
    <p>This is a review of the assembly draft, not a final proposal or a selling total.</p>
    {qResult.errors.map((e,i)=><p key={i} role="alert">{e}</p>)}
    <div className="eb-row"><button type="button" onClick={download}>Export review JSON</button>
     <button type="button" onClick={printReview}>Open print review</button>
     {createDraft&&<button type="button" disabled={savingCopy||!!copy||qResult.errors.length>0||(!data.runs.length&&!data.quotes.length&&!data.boxes.length)} onClick={saveCopy}>{savingCopy?'Saving…':'Create separate staging estimate draft'}</button>}
    </div>
    <p>The staging copy opens in the regular estimator. Copied work remains unpriced where inputs are missing, and excluded from totals until you include it.</p>
    {copyError&&<p role="alert">{copyError}</p>}
    {copy&&<div className="eb-box"><p role="status">Created {copy.name}. Your original estimate is unchanged.</p>{copy.open&&<button type="button" onClick={copy.open}>Open staging copy</button>}</div>}
    {totals.map(({run:r,review:v})=><article className="eb-box" key={r.id}><h4>{r.name}</h4><p>{r.start||'Open'} → {r.end||'Open'} · {r.feet||'Unmeasured'} ft · {r.lengthSource} {r.measurement?'· '+r.measurement.file+' page '+r.measurement.page:''} · {v.laborHours.toFixed(2)} known labor hours</p>
    {v.open.length>0&&<p>Missing: {v.open.join(', ')}.</p>}<ul>{v.rows.map(l=><li key={l.id}>{l.name} · {l.quantity??'Unresolved'} {l.unit} · {scopeCovered(l)?'Covered by quote':money(l.material)} · {l.laborHours??'Unresolved'} labor hours</li>)}</ul></article>)}
   </section>}
 </div>;
}
