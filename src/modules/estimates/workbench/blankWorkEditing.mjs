import {blankItemPricing,blankWorkItem} from './blankSlate.mjs';
export function beginWorkEdit(entry,item,document,newId){
 return {entryId:entry?.id??newId,isNew:!entry,item:structuredClone(item??{...blankWorkItem(newId),laborRateOverride:document.rate,blankSlateHardRate:document.blankSlateHardRate,materialMarkupOverride:document.materialMarkup})};
}
export function includeWorkEdit(document,edit){
 if(!edit.item.name.trim())throw new Error('Enter a work description before including this item.');
 if(Number(edit.item.qty)<=0)throw new Error('Work quantity must be greater than zero.');
 if(!edit.item.lines.length&&!(edit.item.blankQuotes||[]).some(q=>q.mode!=='reference'))throw new Error('Add at least one material, labor resource, or included quote.');
 blankItemPricing(edit.item,document);
 const next=structuredClone(document);next.blankWorkDrafts=(next.blankWorkDrafts||[]).filter(d=>d.item.id!==edit.item.id);
 if(edit.isNew){next.entries.push({id:edit.entryId,number:next.entries.length+1,name:'',section:'',location:'',status:'Not started',items:[structuredClone(edit.item)]});}
 else{const entry=next.entries.find(e=>e.id===edit.entryId),index=entry?.items.findIndex(i=>i.id===edit.item.id);if(!entry||index<0)throw new Error('This work item is no longer available. Close and reopen the editor.');entry.items[index]=structuredClone(edit.item);}
 return next;
}
export function removeWorkItem(document,entryId,itemId){
 const next=structuredClone(document);next.blankWorkDrafts=(next.blankWorkDrafts||[]).filter(d=>d.item.id!==itemId);next.entries=next.entries.map(e=>e.id===entryId?{...e,items:e.items.filter(i=>i.id!==itemId)}:e).filter(e=>e.items.length);return next;
}

export function saveWorkDraft(document,edit){const next=structuredClone(document);next.blankWorkDrafts=[...(next.blankWorkDrafts||[]).filter(d=>d.item.id!==edit.item.id),structuredClone(edit)];return next;}

// Adopt the saved draft's identity rather than rewriting marks across drawing packages.
export function replaceNewWorkDraft(document,draftId,replacement,openDraft){
 const entries=document.entries||[],drafts=document.blankWorkDrafts||[];
 const matches=drafts.filter(d=>d.item?.id===draftId);
 if(matches.length!==1||matches[0].isNew!==true||entries.some(e=>e.items.some(i=>i.id===draftId)))
  throw Error('This saved draft is no longer available to replace.');
 if(!replacement?.isNew||replacement.item?.id===draftId||drafts.some(d=>d.item?.id===replacement.item?.id)||entries.some(e=>e.items.some(i=>i.id===replacement.item?.id)))
  throw Error('Start with a new, unsaved work item to replace a draft.');
 if(!replacement.item.name?.trim()||!((replacement.item.lines||[]).length||(replacement.item.blankQuotes||[]).some(q=>q.mode!=='reference')))
  throw Error('Give the replacement a description and add a resource or included quote first.');
 const {entryId}=matches[0],target=replacement.item;
 if(openDraft&&(openDraft.item?.id!==draftId||openDraft.entryId!==entryId||openDraft.isNew!==true))
  throw Error('The open work item does not match this saved draft.');
 const source=openDraft?.item||matches[0].item;
 if(!entryId||entries.some(e=>e.id===entryId))throw Error('This draft’s estimate slot is no longer available.');
 const sameUnit=(source.workQuantityUnit==='LF')===(target.workQuantityUnit==='LF');
 const notes=[...new Set([source.notes,target.notes].filter(note=>note?.trim()))].join('\n\n');
 const item={...structuredClone(target),id:source.id,number:source.number??target.number,
  name:source.name?.trim()?source.name:target.name,
  qty:sameUnit?source.qty:target.qty,notes,
  internalReview:source.internalReview===true||target.internalReview===true||(source.lines||[]).some(line=>line.internalReview===true),
  blankQuotes:structuredClone(target.blankQuotes||[])};
 // An omitted unit on the incoming recipe means EA, not the draft's old LF basis.
 if(target.workQuantityUnit!=='LF')delete item.workQuantityUnit;
 if(source.betaMaterialSync)item.betaMaterialSync=structuredClone(source.betaMaterialSync);
 if(!target.recipeProvenance)delete item.recipeProvenance;
 return {entryId,isNew:true,item};
}
