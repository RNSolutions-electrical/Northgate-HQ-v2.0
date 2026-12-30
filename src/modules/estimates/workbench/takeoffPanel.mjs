import {applyDrawingCount,applyDrawingLength,isLinearWorkItem,workItemsForDrawing,isFreeDrawingAnnotation} from './drawingCoverage.mjs';
const takeoff=m=>m.kind==='marker'||m.kind==='linear';
export function filterSheetMarks(marks,file,page,item){
 return marks.filter(m=>m.file===file&&m.page===page&&(!item||m.item===item||m.item===''&&isFreeDrawingAnnotation(m.kind)));
}
export function changeTakeoffGroup(marks,ids,destination){
 const groups=new Set(ids);
 if(!destination)return marks.filter(m=>!takeoff(m)||!groups.has(m.item));
 return marks.map(m=>takeoff(m)&&groups.has(m.item)&&m.item!==destination?{...m,item:destination}:m);
}
export function takeoffUpdate(row,item,feet,hasDraft=false){
 if(!item||hasDraft)return null;
 const linear=isLinearWorkItem(item),quantity=linear?feet:row.count;
 if(!Number.isFinite(quantity)||quantity<=0||quantity===Number(item.qty))return null;
 return {id:row.id,unit:linear?'LF':'EA',quantity,previous:Number(item.qty)};
}
export function applyTakeoffQuantities(document,changes){
 const work=new Map(workItemsForDrawing(document).map(item=>[item.id,item])),seen=new Set();
 for(const {id,unit,previous} of changes){
  const item=work.get(id);
  if(!item||seen.has(id)||unit!==(isLinearWorkItem(item)?'LF':'EA')||Number(item.qty)!==previous||
    (document.blankWorkDrafts||[]).some(d=>!d.isNew&&d.item?.id===id))
   throw Error('A selected work item changed or has saved draft edits. Reopen it before applying takeoff totals.');
  seen.add(id);
 }
 return changes.reduce((current,{unit,id,quantity})=>unit==='LF'?applyDrawingLength(current,id,quantity):applyDrawingCount(current,id,quantity),document);
}
