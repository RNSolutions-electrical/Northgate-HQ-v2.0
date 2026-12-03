import {createDrawingWorkDraft,workItemsForDrawing} from './drawingCoverage.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const sharedWorkChannel=key=>key+':saved-work-items';
export const sharedWorkList=document=>workItemsForDrawing(document).filter(i=>i.name?.trim()).map(i=>({
 id:i.id,name:i.name,draft:!!i.drawingDraft,
 materials:(i.lines||[]).filter(line=>line?.id&&line.blankResourceKind!=='labor').map(line=>({
  id:line.id,catalogueId:line.catalogueId||'',name:line.name||'Unnamed resource',qty:line.qty??'',unit:line.unit||'EA',price:line.price??null,hours:line.hours??null,
  priceNotApplicable:line.priceNotApplicable===true,hoursNotApplicable:line.hoursNotApplicable===true
 }))
}));
export function saveSharedWorkName(document,{id,name,previousName}){
 if(!uuid.test(id||''))throw Error('Invalid work item identity.');
 name=name?.trim();
 if(!name||name.length>160)throw Error('Enter a work item description of 1–160 characters.');
 const existing=workItemsForDrawing(document).find(i=>i.id===id&&i.name?.trim());
 if(!existing){
  if(previousName!=null)throw Error('This work item was removed in the estimate. Start a new item to sync again.');
  return createDrawingWorkDraft(document,name,id);
 }
 if(existing.name===name)return document;
 if(!existing.drawingDraft)throw Error('Rename this included work item in the estimate.');
 if(existing.name!==previousName)throw Error('This work item was renamed elsewhere. Check the current estimate name before trying again.');
 return {...document,blankWorkDrafts:document.blankWorkDrafts.map(d=>d.item.id===id?{...d,item:{...d.item,name}}:d)};
}
const json=(x)=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const basis=({blankWorkDrafts,library,libraryDefaultRateCurrent,approvedAt,...document})=>document;
// While editing, only adopt independent saved drafts. Never advance the expected
// revision past a remote change to included work, pricing, or a draft we are editing.
export function mergeSharedDrafts(baseline,local,remote,openItemId){
 if(json(basis(baseline))!==json(basis(remote)))return null;
 const previous=baseline.blankWorkDrafts||[], next=remote.blankWorkDrafts||[];
 const localDrafts=local.blankWorkDrafts||[];
 const previousById=new Map(previous.map(d=>[d.item.id,d]));
 if(previous.some(d=>!next.some(n=>n.item.id===d.item.id)))return null;
 for(const n of next){
  const id=n.item.id,before=previousById.get(id);
  if(json(before)===json(n))continue;
  if(!n.isNew||id===openItemId||json(localDrafts.find(d=>d.item.id===id))!==json(before))return null;
 }
 const changed=next.filter(n=>json(previousById.get(n.item.id))!==json(n));
 const changeIds=new Set(changed.map(n=>n.item.id));
 return {...local,blankWorkDrafts:[...localDrafts.filter(d=>!changeIds.has(d.item.id)),...changed]};
}

const amount=value=>value==null||String(value).trim()===''||typeof value==='boolean'||!Number.isFinite(Number(value))||Number(value)<0?null:Number(value);
const trimmed=(value,limit)=>typeof value==='string'?value.trim().slice(0,limit):'';
export function builderCatalogueProvenance(line){
 const snapshot=Object.fromEntries(['priceSource','priceSourceUpdatedAt','laborSourceUpdatedAt','laborValueSource']
  .map(key=>[key,trimmed(line[key],100)]).filter(([,value])=>!!value));
 if(line.priceOverride===true)snapshot.priceOverride=true;
 if(line.laborOverride===true)snapshot.laborOverride=true;
 return snapshot;
}
export function betaMaterialDraftLines({lines,feet,count,coveredScopes=[]}){
 if(!Array.isArray(lines)||lines.length>500)throw Error('Use at most 500 Beta materials per work item.');
 const coverage=new Set(coveredScopes.map(token=>trimmed(token,300).toLowerCase()).filter(Boolean));
 const seen=new Set();
 return lines.map(line=>{
  if(!uuid.test(line.id||'')||seen.has(line.id))throw Error('Invalid or duplicate Beta material identity.');
  seen.add(line.id);
  const factor=amount(line.qty), basis=line.basis==='LF'?amount(feet):line.basis==='Count'?amount(count):1;
  const qty=factor==null||basis==null||!Number.isFinite(factor*basis)?'':factor*basis;
  const covered=coverage.has(trimmed(line.scope,300).toLowerCase());
  const notes=[trimmed(line.notes,10000),line.materialCode?'Source code: '+trimmed(line.materialCode,200):'',covered?'Beta marks this material as covered by a separate quote. Confirm coverage in Estimate before pricing.':''].filter(Boolean).join('\n').slice(0,10000);
  return {id:line.id,catalogueId:uuid.test(line.catalogueId||'')?line.catalogueId:'',name:trimmed(line.name,160)||'Unnamed resource',qty,unit:trimmed(line.unit,30)||'EA',
   price:covered?null:amount(line.price),hours:amount(line.hours),blankResourceKind:'material',stage:'Rough-in',fixed:true,notes,...builderCatalogueProvenance(line)};
 });
}
export function saveSharedWorkMaterials(document,{id,betaRun}){
 if(!uuid.test(id||''))throw Error('Invalid work item identity.');
 const draft=document.blankWorkDrafts?.find(d=>d.isNew===true&&d.item?.id===id);
 if(!draft||document.entries.some(entry=>entry.items.some(item=>item.id===id)))throw Error('This item is not a new estimate draft. Beta materials remain in Beta.');
 const item=draft.item,current=item.lines||[];
 const prior=item.betaMaterialSync||{};
 const incoming=new Map(betaMaterialDraftLines(betaRun).map(line=>[line.id,line]));
 const snapshots={...prior};
 const byId=new Map(current.map(line=>[line.id,line]));
 for(const lineId of new Set([...Object.keys(prior),...incoming.keys()])){
  const line=incoming.get(lineId),signature=line===undefined?undefined:json(line),previous=prior[lineId];
  if(signature===previous)continue;
  const existing=byId.get(lineId);
  if((previous===undefined&&existing!==undefined)||(previous!==undefined&&json(existing)!==previous)){
   throw Error('An Estimate-side edit or removal conflicts with a Beta material change. Your Estimate and Beta edits were both kept.');
  }
  if(line){byId.set(lineId,line);snapshots[lineId]=signature;}
  else{byId.delete(lineId);delete snapshots[lineId];}
 }
 const nextLines=[...byId.values()];
 if(json(nextLines)===json(current)&&json(snapshots)===json(prior))return document;
 return {...document,blankWorkDrafts:document.blankWorkDrafts.map(d=>d===draft?{...d,item:{...item,lines:nextLines,betaMaterialSync:snapshots}}:d)};
}

// When an estimate draft is open, incoming material changes can be rebased only
// if they do not touch any line that the estimate editor has changed locally.
export function rebaseOpenDraftMaterials(baseline,remote,edit){
 const id=edit?.item?.id;
 const before=baseline.blankWorkDrafts?.find(d=>d.item?.id===id),after=remote.blankWorkDrafts?.find(d=>d.item?.id===id);
 if(!before?.isNew||!after?.isNew||before.entryId!==after.entryId)return null;
 const {lines:oldLines=[],betaMaterialSync:oldSync,...oldFields}=before.item;
 const {lines:newLines=[],betaMaterialSync:newSync,...newFields}=after.item;
 if(json(oldFields)!==json(newFields)||(json(oldSync)===json(newSync)&&json(oldLines)===json(newLines)))return null;
 const oldMap=new Map(oldLines.map(line=>[line.id,line])),newMap=new Map(newLines.map(line=>[line.id,line]));
 const local=new Map((edit.item.lines||[]).map(line=>[line.id,line]));
 for(const lineId of new Set([...oldMap.keys(),...newMap.keys()])){
  const old=oldMap.get(lineId),next=newMap.get(lineId),ours=local.get(lineId);
  if(json(old)===json(next))continue;
  if(json(old)!==json(ours)&&json(ours)!==json(next))return null;
  if(next)local.set(lineId,structuredClone(next));else local.delete(lineId);
 }
 return {...edit,item:{...edit.item,lines:[...local.values()],betaMaterialSync:structuredClone(newSync)}};
}

// Native copy edits are revision-checked by the existing shared workbench write
// path. Keep fixed quantities, price snapshots, adjustments and quotes intact.
export function saveSharedAssemblyMaterial(document,{id,resourceId,original,patch={},remove=false}){
 const draft=document.blankWorkDrafts?.find(d=>d.isNew===true&&d.item?.id===id);
 if(!draft||document.entries.some(entry=>entry.items.some(item=>item.id===id)))throw Error('This work draft is no longer editable in Assemblies.');
 const item=draft.item;
 const line=(item.lines||[]).find(value=>value.id===resourceId);
 if(!line||line.blankResourceKind==='labor'||Object.hasOwn(item.betaMaterialSync||{},resourceId))
  throw Error('This material changed in another window. Refresh and try again.');
 if(json(original)!==json(line))throw Error('This row changed in Estimate. Reset the row to see its current values before editing again.');
 let updated={...line};
 if(!remove){
  for(const [key,value] of Object.entries(patch)){
   if(line.drawingRunQuantity&&['name','unit','qty','fixed'].includes(key))throw Error('Change the linked drawing quantity in Estimate.');
   if(key==='name'||key==='unit'){
    const limit=key==='name'?1000:100;
    if(typeof value!=='string'||!value.trim()||value.trim().length>limit)throw Error('Enter a valid material description and unit.');
    updated[key]=value.trim();
   }else if(key==='fixed'&&typeof value==='boolean')updated.fixed=value;
   else if(['qty','price','hours'].includes(key)){
    const parsed=amount(value);
    if(value!==''&&parsed===null)throw Error('Enter a nonnegative number or leave an unresolved value blank.');
    updated[key]=value===''?(key==='qty'?'':null):parsed;
    delete updated[key+'NotApplicable'];
    if(key==='price'){updated.priceOverride=true;updated.overrideSource='estimate_only';}
    if(key==='hours')updated.laborOverride=true;
   }else throw Error('Unsupported material edit.');
  }
  if(updated.unit!==line.unit&&line.catalogueId){
   for(const key of ['catalogueId','catalogueUpdatedAt','priceSourceUpdatedAt','laborSourceUpdatedAt','laborValueSource','priceNotApplicable','hoursNotApplicable'])delete updated[key];
   if(!Object.hasOwn(patch,'price'))updated.price=null;
   if(!Object.hasOwn(patch,'hours'))updated.hours=null;
   updated.priceSource='estimate_override';
  }
  if(json(updated)===json(line))return document;
 }
 const lines=remove?item.lines.filter(row=>row!==line):item.lines.map(row=>row===line?updated:row);
 return {...document,blankWorkDrafts:document.blankWorkDrafts.map(row=>row===draft?{...row,item:{...item,lines}}:row)};
}
