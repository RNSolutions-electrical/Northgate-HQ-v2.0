import assert from 'node:assert/strict';
import test from 'node:test';
import jsQR from 'jsqr';
import {createQrModules} from '../../lib/qrCode.js';
import {requestUrl,doorCache,saveDoorCache} from './daybookDoor.mjs';
const code='39a58556-6af1-44aa-bf86-e744f774c510';
test('door QR decodes to the anonymous form and contains no account identity',()=>{
 const url=requestUrl('/northgate/daybook/request','https://rnsolutions.net',code);
 const cells=createQrModules(url),scale=5,border=4,n=(cells.length+2*border)*scale;
 const img=new Uint8ClampedArray(n*n*4).fill(255);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  if(cells[Math.floor(y/scale)-border]?.[Math.floor(x/scale)-border]){
   const p=(y*n+x)*4;img[p]=img[p+1]=img[p+2]=0;
  }
 }
 assert.equal(jsQR(img,n,n).data,url);
 assert.equal(new URL(url).pathname,'/northgate/daybook/request');
 assert.equal(new URL(url).search,'');
 assert.equal(requestUrl('/daybook/request','https://staging.rnsolutions.net','bad'),null);
});
test('same-browser edit references are scoped to their own door code',()=>{
 const values=new Map(),storage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)};
 const item={id:code,key:'37a58556-6af1-44aa-bf86-e744f774c510',title:'My request',beneficiary:''};
 assert.equal(saveDoorCache(storage,code,[item]),true);
 assert.deepEqual(doorCache(storage,code),[item]);
 assert.deepEqual(doorCache(storage,item.key),[]);
});
