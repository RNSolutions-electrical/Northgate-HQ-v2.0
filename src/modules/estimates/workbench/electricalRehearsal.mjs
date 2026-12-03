import {beginWorkEdit,saveWorkDraft} from './blankWorkEditing.mjs';
import {builderCatalogueProvenance} from './sharedWorkItems.mjs';
import {groupLabel,quoteReview,runReview} from './electricalBeta.mjs';
const clean=v=>typeof v==='string'?v.trim():'';
export function buildRehearsalDraft(document,workspace,uuid){
 if(document?.blankSlateVersion!==1||document.entries.length||document.blankWorkDrafts?.length)throw Error('A beta rehearsal must start with a new empty Default estimate.');
 const {runs=[],boxes=[],quotes=[],groups=[]}=workspace;
 const q=quoteReview(quotes);
 if(q.errors.length)throw Error(q.errors.join(' '));
 const cover=new Map(quotes.filter(x=>x.mode!=='Reference').flatMap(x=>String(x.scope||'').split(',').filter(y=>y.trim()).map(y=>[y.trim().toLowerCase(),x])));
 let next=document;
 for(const r of runs){
  const edit=beginWorkEdit(null,null,next,uuid());
  edit.item.name=clean(r.name).slice(0,160)||'Unnamed beta work';
  const source=r.measurement?'Drawing: '+r.measurement.file+' page '+r.measurement.page:(r.feet?'Manual length':'No length carried');
  const g=groupLabel(r.groupId,groups);
  const countBasis=r.countSheets?.length?'Count: '+r.count+' ('+r.countSheets.map(s=>s.file+' page '+s.page+': '+s.points.length).join('; ')+')':r.count!=null&&r.count!==''?'Manual count: '+r.count:'';
  edit.item.notes=[g?'Organization: '+g:'',r.start||r.end?[r.start,r.end].filter(Boolean).join(' to '):'',r.feet?source+' ('+r.feet+' ft)':null,countBasis,r.notes].filter(Boolean).join('\n');
  const review=runReview(r);
  edit.item.internalReview=review.open.length>0||review.unpriced>0||review.unlabored>0;
  edit.item.lines=review.rows.map(l=>{
   const covered=cover.get(clean(l.scope).toLowerCase());
   return {id:uuid(),catalogueId:l.catalogueId||'',name:clean(l.name).slice(0,160)||'Unnamed resource',qty:l.quantity??'',unit:l.unit||'EA',price:covered?0:l.price===''?null:l.price,hours:l.hours===''?null:l.hours,
    blankResourceKind:'material',stage:'Rough-in',fixed:true,...builderCatalogueProvenance(l),
    notes:[l.notes,l.materialCode?'Source code: '+l.materialCode:'',covered?'Material covered by separate quote '+[covered.vendor,covered.ref].filter(Boolean).join(' ')+'. Labor retained.':''].filter(Boolean).join('\n')};
  });
  next=saveWorkDraft(next,edit);
 }
 for(const b of boxes){
  const edit=beginWorkEdit(null,null,next,uuid());
  edit.item.name=clean(b.name).slice(0,160)||'Shared junction box';
  edit.item.notes=['One physical box. Confirm box and cover materials here.','Wire slack: '+(b.slack?'allowed':'not carried')+'. Splices: '+(b.splices?'requested':'not included')+'.',b.notes].filter(Boolean).join('\n');
  edit.item.internalReview=true;
  next=saveWorkDraft(next,edit);
 }
 for(const x of quotes){
  const edit=beginWorkEdit(null,null,next,uuid());
  edit.item.name=('Vendor quote: '+[x.vendor,x.ref].filter(Boolean).join(' ')).slice(0,160);
  edit.item.notes=['Quote scope: '+clean(x.scope),x.fileName?'Source quote (kept in beta browser): '+x.fileName:'',x.notes].filter(Boolean).join('\n');
  const cost=x.mode==='Unit'?Number(x.amount)*Number(x.qty):x.amount;
  edit.item.blankQuotes=[{id:uuid(),name:edit.item.name,cost:typeof cost==='number'?cost.toFixed(2):cost??'',mode:x.mode==='Reference'?'reference':'add',markup:next.materialMarkup??0}];
  edit.item.internalReview=true;
  next=saveWorkDraft(next,edit);
 }
 return next;
}
