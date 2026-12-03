import {betaMaterialDraftLines} from './sharedWorkItems.mjs';

const adjustmentKeys=['materialAdjustment','laborAdjustment','materialDiscount','laborDiscount'];
const number=v=>v===null||v===undefined||v===''||typeof v==='boolean'||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v);
const freshId=()=>crypto.randomUUID();

// Apply one saved assembly at its default assembly quantity. The destination work
// item's name, carried quantity, drawing links, quote scope and rates are unchanged.
export function appendAssemblyResources(assembly,makeId=freshId){
 if(assembly?.blankQuotes?.length)throw Error('This assembly contains quote lines. Open the Estimate work editor to apply it with its quotes.');
 const quantity=number(assembly?.qty??1);
 if(!quantity||!Array.isArray(assembly?.lines)||!assembly.lines.length)throw Error('Choose an assembly with resources and a positive default quantity.');
 return assembly.lines.map(line=>{
  const units=number(line.qty);
  const qty=units==null?null:units*(line.fixed===true?1:quantity);
  if(qty===null||!Number.isFinite(qty)||qty>1e9)throw Error('A saved resource has an unresolved or unsupported quantity. Review it in the Assembly Library first.');
  return {id:makeId(),name:line.name,notes:line.notes||'',unit:line.unit||'EA',qty,
   price:line.price??null,hours:line.hours??null,stage:line.stage||'Rough-in',fixed:true,
   ...(line.catalogueId?{catalogueId:line.catalogueId}:{}),
   ...(line.blankResourceKind?{blankResourceKind:line.blankResourceKind}:{}),
   ...(line.priceNotApplicable?{priceNotApplicable:true}:{}),...(line.hoursNotApplicable?{hoursNotApplicable:true}:{}),
   priceSource:line.priceSource||assembly.recipeProvenance?.source||'assembly_snapshot',
   ...Object.fromEntries(adjustmentKeys.filter(key=>line[key]!=null).map(key=>[key,structuredClone(line[key])]))};
 });
}

export function betaAssemblyResources(assembly,makeId=freshId){
 return appendAssemblyResources(assembly,makeId).map(line=>{
  if(line.blankResourceKind==='labor'||line.priceNotApplicable||line.hoursNotApplicable||adjustmentKeys.some(key=>line[key]!=null))
   throw Error('This assembly contains labor-only resources, non-applicable pricing, or adjustments that Beta cannot carry faithfully. Apply it from Estimate or Drawing Coverage instead.');
  // These limits match the existing Estimate draft synchronization adapter.
  if(!line.name?.trim()||line.name.length>160||line.unit.length>30||line.notes.length>10000)
   throw Error('A resource exceeds Beta’s description, unit, or note length limit. Apply this assembly in the Estimate work editor instead.');
  return {id:line.id,catalogueId:line.catalogueId||null,name:line.name,notes:line.notes,unit:line.unit,
   qty:line.qty,basis:'Fixed',price:line.price??'',hours:line.hours??'',
   source:'Assembly snapshot: '+assembly.name,scope:''};
 });
}

export function betaWorkForAssembly(run,source,coveredScopes=[]){
 if(!run)return source;
 // Keep non-Beta resources and quote lines from the Estimate draft, but prefer
 // the current Beta representation of resources that Beta owns.
 const local=betaMaterialDraftLines({...run,coveredScopes}),localIds=new Set(local.map(line=>line.id));
 const other=(source?.lines||[]).filter(line=>!localIds.has(line.id)&&!(line.id in (source.betaMaterialSync||{})));
 const qty=number(source?.qty);
 return {...source,id:run.id,name:run.name,qty:qty>0?qty:1,
  lines:[...other,...local],
  blankQuotes:source?.blankQuotes||[]};
}

export function regularAssemblyForDrawing(record,makeId=freshId){
 const lines=(record.lines||[]).map(({id,componentId,libraryLineId,...line})=>({...structuredClone(line),id:makeId()}));
 const blankQuotes=(record.blankQuotes||[]).map(quote=>({...structuredClone(quote),id:makeId()}));
 return {id:makeId(),name:record.name,qty:record.qty??1,lines,blankQuotes,
  ...(record.libraryLaborRateOverride!=null?{laborRateOverride:record.libraryLaborRateOverride}:{}),
  recipeProvenance:{id:record.id,source:'regular_assembly_snapshot'}};
}
