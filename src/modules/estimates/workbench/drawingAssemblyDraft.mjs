import {createDrawingWorkDraft} from './drawingCoverage.mjs';

const settings=['laborRateOverride','blankSlateHardRate','materialMarkupOverride'];
const settingsOf=(item,doc)=>[item.laborRateOverride??doc.rate,item.blankSlateHardRate??doc.blankSlateHardRate??doc.rate,item.materialMarkupOverride??doc.materialMarkup??0].map(Number);

// Editing a drawing-linked draft must not change included estimate work or its quantities.
export function applyDrawingAssembly(document,{targetId,newId,assembly}){
 if(document.blankSlateVersion!==1||!assembly?.name?.trim()||!Array.isArray(assembly.lines))throw Error('Choose an assembly for a Default estimate draft.');
 const quotes=assembly.blankQuotes||[],lines=assembly.lines;
 const ids=[...lines,...quotes].map(value=>value.id);
 if(!ids.length||ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('This assembly has no usable resources or contains duplicate IDs.');
 const id=targetId||newId;
 if(!id||document.entries.some(e=>e.items.some(i=>i.id===id)))throw Error('Included work can only be changed in Estimate. Choose a new work draft.');
 let current=(document.blankWorkDrafts||[]).find(d=>d.isNew&&d.item?.id===id);
 if(targetId&&!current)throw Error('The selected work draft was removed. Pick another work item.');
 const created=!current;
 if(created){
  document=createDrawingWorkDraft(document,assembly.name.trim().slice(0,160),id);
  current=document.blankWorkDrafts.find(d=>d.isNew&&d.item?.id===id);
 }
 const item=current.item,destLines=item.lines||[],destQuotes=item.blankQuotes||[];
 const existingIds=new Set([...destLines,...destQuotes].map(value=>value.id));
 const overlap=ids.filter(key=>existingIds.has(key)).length;
 if(overlap===ids.length)return document; // Same reviewed copy, retried after the save.
 if(overlap)throw Error('Some resources from this copy are already on the draft. Review it in Estimate before applying again.');
 const empty=destLines.length===0&&destQuotes.length===0;
 if(!empty&&settingsOf(item,document).some((v,i)=>v!==settingsOf(assembly,document)[i]))
  throw Error('This draft and assembly use different labor rates or material markup. Use the assembly as a separate draft to preserve both pricing bases.');
 if(!empty&&[...quotes,...destQuotes].some(q=>q.mode==='replace'))
  throw Error('A replacement quote could remove existing pricing. Use this assembly as a separate draft and review its quote.');
 const copied={...item,lines:[...destLines,...structuredClone(lines)],blankQuotes:[...destQuotes,...structuredClone(quotes)]};
 if(empty){
  for(const key of settings)if(assembly[key]!=null)copied[key]=assembly[key];
  if(assembly.recipeProvenance)copied.recipeProvenance=structuredClone(assembly.recipeProvenance);
  if(created)copied.qty=assembly.qty??copied.qty;
 }
 return {...document,blankWorkDrafts:document.blankWorkDrafts.map(d=>d===current?{...d,item:copied}:d)};
}
