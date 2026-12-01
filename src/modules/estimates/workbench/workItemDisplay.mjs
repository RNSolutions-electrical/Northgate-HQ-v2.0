// Estimate-local presentation only. Never reorder entries/items or merge work.
const field='workItemDisplay';
const unique=values=>[...new Set(values)];

function rowsFor(document){
 return (document.entries||[]).flatMap(entry=>(entry.items||[]).map(item=>({entry,item})));
}
function layoutFor(document,rows){
 const raw=document[field]||{}, ids=new Set(rows.map(r=>r.item.id)), groupIds=new Set();
 const groups=(Array.isArray(raw.groups)?raw.groups:[]).filter(g=>{
  if(!g||typeof g.id!=='string'||!g.id||typeof g.name!=='string'||!g.name.trim()||groupIds.has(g.id))return false;
  groupIds.add(g.id);return true;
 }).map(({id,name})=>({id,name}));
 const membership=new Map((Array.isArray(raw.membership)?raw.membership:[]).filter(m=>m&&ids.has(m.itemId)&&groupIds.has(m.groupId)).map(m=>[m.itemId,m.groupId]));
 const order=unique([...(Array.isArray(raw.order)?raw.order:[]).filter(id=>ids.has(id)),...ids]);
 return {groups,membership,order};
}
export function workItemSections(document){
 const rows=rowsFor(document), byId=new Map(rows.map(r=>[r.item.id,r]));
 const {groups,membership,order}=layoutFor(document,rows);
 const sections=[...groups.map(g=>({...g,rows:[]})),{id:'',name:'Ungrouped',rows:[]}];
 const byGroup=new Map(sections.map(s=>[s.id,s]));
 for(const itemId of order)byGroup.get(membership.get(itemId)||'').rows.push(byId.get(itemId));
 return sections;
}

export function editWorkItemDisplay(document,action){
 const {groups,membership,order}=layoutFor(document,rowsFor(document));
 const {type,groupId,itemId,direction}=action;
 const groupIndex=groups.findIndex(g=>g.id===groupId);
 const name=String(action.name??'').trim().slice(0,80);
 const existingName=name&&groups.some(g=>g.id!==groupId&&g.name.toLowerCase()===name.toLowerCase());
 function swap(array,index,other){[array[index],array[other]]=[array[other],array[index]];}
 if(type==='create'){
  if(!name||existingName||typeof groupId!=='string'||!groupId||groupIndex>=0)return document;
  groups.push({id:groupId,name});
 }else if(type==='rename'){
  if(!name||existingName||groupIndex<0||groups[groupIndex].name===name)return document;
  groups[groupIndex].name=name;
 }else if(type==='remove'){
  if(groupIndex<0)return document;
  groups.splice(groupIndex,1);
  for(const [id,group] of membership)if(group===groupId)membership.delete(id);
 }else if(type==='assign'){
  if(!order.includes(itemId)||(groupId!==''&&groupIndex<0)||(membership.get(itemId)||'')===groupId)return document;
  if(groupId)membership.set(itemId,groupId);
  else membership.delete(itemId);
 }else if(type==='moveGroup'){
  const next=groupIndex+direction;
  if(![-1,1].includes(direction)||groupIndex<0||next<0||next>=groups.length)return document;
  swap(groups,groupIndex,next);
 }else if(type==='moveItem'){
  const index=order.indexOf(itemId),group=membership.get(itemId), within=order.filter(id=>membership.get(id)===group);
  const nextItem=within[within.indexOf(itemId)+direction],next=order.indexOf(nextItem);
  if(![-1,1].includes(direction)||index<0||next<0)return document;
  swap(order,index,next);
 }else return document;
 return {...document,[field]:{groups,membership:[...membership].map(([itemId,groupId])=>({itemId,groupId})),order}};
}
