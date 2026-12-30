import {beginWorkEdit,saveWorkDraft} from './blankWorkEditing.mjs';
import {drawingName} from './estimatePackage.mjs';
export const COVERAGE_COLORS=['#cd2739','#2164bd','#16855c','#ad6b00','#733fc7'];
export const COUNTER_SHAPES=['Circle','Square','Diamond','Triangle','X'];
export const COUNTER_SIZES={ 'Extra small':4, Small:6, Medium:8, Large:12, 'Extra large':16 };
export function counterStyle(mark={}){
 return {
  markerShape:COUNTER_SHAPES.includes(mark.markerShape)?mark.markerShape:'Circle',
  markerSize:Object.hasOwn(COUNTER_SIZES,mark.markerSize)?mark.markerSize:'Medium'
 };
}
export function restyleSheetCounters(marks,item,file,page,style){
 const next=counterStyle(style);
 return marks.map(m=>{
  if(m.kind!=='marker'||m.item!==item||m.file!==file||m.page!==page)return m;
  const previous=counterStyle(m);
  return previous.markerShape===next.markerShape&&previous.markerSize===next.markerSize?m:{...m,...next};
 });
}
const clip=value=>Math.round(Math.min(1,Math.max(0,value))*1000000)/1000000;
// Sequence is insertion order per work item, across the frozen drawing set.
export function counterSequence(marks){
 const byItem=new Map(),byId=new Map();
 for(const m of marks)if(m.kind==='marker'){
  const n=(byItem.get(m.item)||0)+1;
  byItem.set(m.item,n);byId.set(m.id,n);
 }
 return byId;
}
export function workItemsForDrawing(document){
 const included=document.entries.flatMap(e=>e.items);
 const ids=new Set(included.map(i=>i.id));
 return [...included,...(document.blankWorkDrafts||[]).filter(d=>d.isNew===true&&d.item?.id&&!ids.has(d.item.id)).map(d=>({...d.item,drawingDraft:true}))];
}
export function createDrawingWorkDraft(document,name,id){
 const description=name.trim();
 if(!description||description.length>160)throw Error('Enter a work item description of 1–160 characters.');
 const edit=beginWorkEdit(null,null,document,id);
 edit.item.name=description;
 return saveWorkDraft(document,edit);
}
export function toggleCounterSelection(ids,id,additive){
 if(!id)return additive?ids:[];
 if(!additive)return [id];
 return ids.includes(id)?ids.filter(key=>key!==id):[...ids,id];
}
export function updateSelectedCounters(marks,ids,changes){
 const selected=new Set(ids);
 return marks.map(m=>{
  if(m.kind!=='marker'||!selected.has(m.id))return m;
  const prior=counterStyle(m),newFields={};
  if(COUNTER_SHAPES.includes(changes.markerShape)&&prior.markerShape!==changes.markerShape)newFields.markerShape=changes.markerShape;
  if(Object.hasOwn(COUNTER_SIZES,changes.markerSize)&&prior.markerSize!==changes.markerSize)newFields.markerSize=changes.markerSize;
  if(COVERAGE_COLORS.includes(changes.color)&&m.color!==changes.color)newFields.color=changes.color;
  if(changes.item&&m.item!==changes.item)newFields.item=changes.item;
  return Object.keys(newFields).length?{...m,...newFields}:m;
 });
}
export function editCounter(marks,id,style,color){return updateSelectedCounters(marks,[id],{...style,color});}
export function nearestCounter(marks,x,y,rect,sequence){
 const short=Math.min(rect.width,rect.height);
 return marks.filter(m=>m.kind==='marker').map(m=>{
  const r=COUNTER_SIZES[counterStyle(m).markerSize]/1000*short;
  const dx=x-(rect.left+m.points[0][0]*rect.width),dy=y-(rect.top+m.points[0][1]*rect.height);
  const size=Math.max(11,r*1.18);
  const onNumber=sequence?.has(m.id)&&dx>=r+1&&dx<=r+3+String(sequence.get(m.id)).length*size*.85&&dy>=-r*.65-size&&dy<=-r*.65+3;
  const distance=Math.hypot(dx,dy);
  return {id:m.id,distance:onNumber?Math.min(distance,10):distance,radius:Math.max(10,r+4)};
 }).filter(m=>m.distance<=m.radius).sort((a,b)=>a.distance-b.distance)[0]?.id;
}
export function changeMarkHistory(history,type,next){
 const {past,marks,future}=history;
 if(type==='undo')return past.length?{past:past.slice(0,-1),marks:past.at(-1),future:[marks,...future]}:history;
 if(type==='redo')return future.length?{past:[...past,marks],marks:future[0],future:future.slice(1)}:history;
 return {past:[...past.slice(-59),marks],marks:next,future:[]};
}
export function normalizedPoint(clientX,clientY,rect){
 return [clip((clientX-rect.left)/rect.width),clip((clientY-rect.top)/rect.height)];
}
// Free annotations may be drawn without a quantity-bearing work item.
export const isFreeDrawingAnnotation=kind=>kind==='highlight'||kind==='rectangle';
export function canDrawMark(kind,{mutable,item,linearItem=false}){
 return !!mutable&&(isFreeDrawingAnnotation(kind)||!!item&&(kind==='linear'||kind==='count'&&!linearItem));
}
export function pointerIntent(mode,distance,pointers,button){
 if(pointers>1||button!==0||mode==='pan')return 'pan';
 if(mode==='count')return distance<=6?'marker':'pan';
 return mode==='rectangle'?'rectangle':mode==='highlight'?'highlight':'pan';
}
export function navigationDelta(event){
 if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'))return null;
 const d=event.shiftKey?105:42;
 return {w:[0,d],a:[d,0],s:[0,-d],d:[-d,0],arrowup:[0,d],arrowleft:[d,0],arrowdown:[0,-d],arrowright:[-d,0]}[event.key?.toLowerCase()]||null;
}
export function countsFor(marks,itemId,fileIndex,page){
 const all=marks.filter(m=>m.kind==='marker'&&m.item===itemId);
 return {total:all.length,page:all.filter(m=>m.file===fileIndex&&m.page===page).length};
}
export const isLinearWorkItem=item=>item?.workQuantityUnit==='LF';
export function applyDrawingCount(document,itemId,count){
 if(!Number.isSafeInteger(count)||count<=0)throw Error('Place at least one device marker before applying a drawing count.');
 if(isLinearWorkItem(workItemsForDrawing(document).find(w=>w.id===itemId)))throw Error('Use linear takeoff for a work item measured in LF.');
 return replaceDrawingQuantity(document,itemId,count);
}
export function applyDrawingLength(document,itemId,length){
 const item=workItemsForDrawing(document).find(w=>w.id===itemId);
 if(!isLinearWorkItem(item))throw Error('Set the work item quantity unit to LF before applying a drawing length.');
 if(!Number.isFinite(length)||length<=0||length>1e9)throw Error('Measure a valid run before applying a drawing length.');
 if((document.blankWorkDrafts||[]).some(d=>!d.isNew&&d.item?.id===itemId))throw Error('This work item has saved draft edits. Resume the draft and apply the measured length there.');
 return replaceDrawingQuantity(document,itemId,length);
}
function replaceDrawingQuantity(document,itemId,count){
 const included=document.entries.flatMap(e=>e.items).filter(i=>i.id===itemId);
 if(included.length===1)return {...document,entries:document.entries.map(e=>({...e,items:e.items.map(i=>i.id===itemId?{...i,qty:count}:i)}))};
 const drafts=document.blankWorkDrafts||[];
 if(included.length===0&&drafts.filter(d=>d.isNew===true&&d.item?.id===itemId).length===1)
  return {...document,blankWorkDrafts:drafts.map(d=>d.isNew===true&&d.item?.id===itemId?{...d,item:{...d.item,qty:count}}:d)};
 throw Error('The selected work item no longer exists.');
}
export function originalFromArchive(buffer,index,name){
 const expected='Original drawings/'+String(index+1).padStart(2,'0')+' - '+drawingName(name);
 const view=new DataView(buffer),bytes=new Uint8Array(buffer),dec=new TextDecoder();
 for(let at=0;at+30<=bytes.length&&view.getUint32(at,true)===0x04034b50;){
  const size=view.getUint32(at+18,true),len=view.getUint16(at+26,true),offset=at+30+len+view.getUint16(at+28,true);
  if(view.getUint16(at+8,true)!==0||offset+size>bytes.length||offset<=at)throw Error('The original drawing archive is invalid.');
  if(dec.decode(bytes.subarray(at+30,at+30+len))===expected)return bytes.slice(offset,offset+size);
  at=offset+size;
 }
 throw Error('The archived original drawing is unavailable.');
}
export function drawingCountCsv({marks,work,files,packageDate,estimateVersion,basisSave}){
 const csv=value=>{
  let s=String(value??'');
  if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 const rows=[['Work item','Drawing file','Sheet number','Sheet title','PDF page','Sheet count','Drawing count','Carried quantity','Package date','Estimate version','Basis saved state']];
 for(const item of work){
  const total=marks.filter(m=>m.item===item.id&&m.kind==='marker').length;
  if(!total)continue;
  files.forEach((f,file)=>f.sheets.forEach((s,i)=>{
   const n=countsFor(marks,item.id,file,i+1).page;
   if(n)rows.push([item.name,f.name,s.number,s.title,i+1,n,total,item.qty,packageDate,estimateVersion,basisSave]);
  }));
 }
 return '\ufeff'+rows.map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n';
}
