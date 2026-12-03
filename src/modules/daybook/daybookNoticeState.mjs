const validId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const doorNoticeCheckMs=15000;
export const doorNoticeStorageKey=actor=>'hq:daybook-door-notices:v1:'+encodeURIComponent(actor);
export function readDoorNoticeSettings(storage,key){
 try{
  const input=JSON.parse(storage.getItem(key)||'null');
  if(input?.enabled!==true)return {enabled:false,cursor:null};
  const c=input.cursor;
  return {enabled:true,cursor:c&&Number.isFinite(c.at)&&Array.isArray(c.ids)?{at:c.at,ids:c.ids.filter(id=>typeof id==='string'&&validId.test(id))}:null};
 }catch{return {enabled:false,cursor:null};}
}
export function nextDoorNotices(rows,cursor=null){
 if(!Array.isArray(rows))return null;
 const requests=new Map();
 for(const row of rows){
  if(typeof row?.id!=='string'||!validId.test(row.id)||typeof row.createdAt!=='string')return null;
  const at=Date.parse(row.createdAt);
  if(!Number.isFinite(at))return null;
  requests.set(row.id,at);
 }
 const newest=[...requests.values()].reduce((max,at)=>Math.max(max,at),cursor?.at??0);
 const allAtNewest=[...requests].filter(([,at])=>at===newest).map(([id])=>id);
 const previousIds=new Set(cursor?.ids??[]);
 const currentIds=[...new Set([...(cursor?.at===newest?previousIds:[]),...allAtNewest])];
 const count=cursor?[...requests].filter(([id,at])=>at>cursor.at||(at===cursor.at&&!previousIds.has(id))).length:0;
 return {count,cursor:{at:newest,ids:currentIds}};
}
