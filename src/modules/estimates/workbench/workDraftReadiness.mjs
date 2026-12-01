const fields={price:'Material cost',hours:'Labor'};
const missing=v=>v==null||String(v).trim()==='';
export function resourceReadiness(line){
 return Object.entries(fields).flatMap(([key,label])=>line[key+'NotApplicable']===true&&Number(line[key])===0&&!missing(line[key])
  ?[{key,label:label+' N/A',kind:'na'}]:missing(line[key])?[{key,label:'Missing '+label.toLowerCase(),kind:'missing'}]:[]);
}
export function setResourceNotApplicable(line,key,enabled){
 if(!Object.hasOwn(fields,key))throw Error('Unknown resource field.');
 if(enabled){
  if(!missing(line[key])&&Number(line[key])!==0)throw Error('Clear the entered value before marking it not applicable.');
  line[key]=0;line[key+'NotApplicable']=true;
  if(key==='price'){line.priceOverride=true;line.overrideSource='estimate_only';}
  else line.laborOverride=true;
 }else if(line[key+'NotApplicable']===true){
  line[key]='';delete line[key+'NotApplicable'];
 }
}
export function missingWorkValues(item){
 const replacement=(item.blankQuotes||[]).some(q=>q.mode==='replace');
 return (replacement?[]:(item.lines||[]).flatMap(resourceReadiness).filter(issue=>issue.kind==='missing'))
  .concat((item.blankQuotes||[]).filter(q=>q.mode!=='reference'&&missing(q.cost)).map(()=>({key:'quote',label:'Missing quote cost',kind:'missing'})));
}
export function unfinishedPricingDrafts(document){
 if(document?.blankSlateVersion!==1)return [];
 return (document.blankWorkDrafts||[]).filter(d=>d.item&&missingWorkValues(d.item).length);
}
export function requireDraftPricingComplete(document){
 if(unfinishedPricingDrafts(document).length)throw Error('Complete or discard work drafts with missing pricing or labor before finalizing the estimate.');
}
