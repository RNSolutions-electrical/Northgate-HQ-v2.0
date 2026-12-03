const roles=new Set(['Estimate','Beta','Counter']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const workItemSelectionKey=key=>key?key+':active-work-item':null;
export function readWorkItemSelection(value){
 try{
  const row=typeof value==='string'?JSON.parse(value):value;
  return uuid.test(row?.id||'')&&uuid.test(row?.token||'')&&uuid.test(row?.windowId||'')&&roles.has(row?.role)?row:null;
 }catch{return null;}
}
export function selectionForRole(selection,role,windowId){
 return selection&&!(selection.role===role&&selection.windowId===windowId)?selection:null;
}
