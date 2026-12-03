import {createDrawingWorkDraft,workItemsForDrawing} from './drawingCoverage.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const sharedWorkChannel=key=>key+':saved-work-items';
export const sharedWorkList=document=>workItemsForDrawing(document).filter(i=>i.name?.trim()).map(i=>({id:i.id,name:i.name,draft:!!i.drawingDraft}));
export function saveSharedWorkName(document,{id,name,previousName}){
 if(!uuid.test(id||''))throw Error('Invalid work item identity.');
 name=name?.trim();
 if(!name||name.length>160)throw Error('Enter a work item description of 1–160 characters.');
 const existing=sharedWorkList(document).find(i=>i.id===id);
 if(!existing){
  if(previousName!=null)throw Error('This work item was removed in the estimate. Start a new item to sync again.');
  return createDrawingWorkDraft(document,name,id);
 }
 if(existing.name===name)return document;
 if(!existing.draft)throw Error('Rename this included work item in the estimate.');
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
