import {drawingName} from './estimatePackage.mjs';
export const COVERAGE_COLORS=['#cd2739','#2164bd','#16855c','#ad6b00','#733fc7'];
const clip=value=>Math.round(Math.min(1,Math.max(0,value))*1000000)/1000000;
export function normalizedPoint(clientX,clientY,rect){
 return [clip((clientX-rect.left)/rect.width),clip((clientY-rect.top)/rect.height)];
}
export function pointerIntent(mode,distance,pointers,button){
 if(pointers>1||button!==0||mode==='pan')return 'pan';
 if(mode==='count')return distance<=6?'marker':'pan';
 return mode==='rectangle'?'rectangle':mode==='highlight'?'highlight':'pan';
}
export function navigationDelta(event){
 if(event.altKey||event.ctrlKey||event.metaKey||event.target?.closest?.('input,textarea,select,button,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'))return null;
 const d=event.shiftKey?105:42;
 return {w:[0,d],a:[d,0],s:[0,-d],d:[-d,0],arrowup:[0,d],arrowleft:[d,0],arrowdown:[0,-d],arrowright:[-d,0]}[event.key?.toLowerCase()]||null;
}
export function countsFor(marks,itemId,fileIndex,page){
 const all=marks.filter(m=>m.kind==='marker'&&m.item===itemId);
 return {total:all.length,page:all.filter(m=>m.file===fileIndex&&m.page===page).length};
}
export function applyDrawingCount(document,itemId,count){
 if(!Number.isSafeInteger(count)||count<=0)throw Error('Place at least one device marker before applying a drawing count.');
 if(document.entries.flatMap(e=>e.items).filter(i=>i.id===itemId).length!==1)throw Error('The selected work item no longer exists.');
 return {...document,entries:document.entries.map(e=>({...e,items:e.items.map(i=>i.id===itemId?{...i,qty:count}:i)}))};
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
