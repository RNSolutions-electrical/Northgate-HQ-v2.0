import { createQrSvg } from '../../lib/qrCode.js';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requestUrl(path, origin, code) {
 if(!UUID.test(code||'')) return null;
 const url=new URL(path,origin);url.hash=code.toLowerCase();return url.href;
}
export const qrImage = url => 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(createQrSvg(url));
export function doorCache(storage,code) {
 if(!UUID.test(code||'')) return [];
 try {
  const result=JSON.parse(storage.getItem('hq.daybook.door.'+code)||'[]');
  return Array.isArray(result)?result.filter(x=>UUID.test(x?.id||'')&&UUID.test(x?.key||'')&&typeof x.title==='string'&&typeof x.beneficiary==='string').slice(0,25):[];
 }catch{return [];}
}
export function saveDoorCache(storage,code,items) {
 try {storage.setItem('hq.daybook.door.'+code,JSON.stringify(items.slice(0,25)));return true;}
 catch{return false;}
}
