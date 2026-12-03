function open(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('hq-electrical-beta-files-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('files');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
export async function betaFile(operation,key,file){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('files',operation==='get'?'readonly':'readwrite');
  const store=tx.objectStore('files'),q=operation==='get'?store.get(key):operation==='put'?store.put(file,key):store.delete(key);
  tx.oncomplete=()=>resolve(q.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Attachment storage was closed.'));
 });}finally{db.close();}
}
