import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate} from 'node:timers/promises';
import {betaChanged,betaRoute,betaStorageKey,claimBetaWriter,previewBeta,readBeta,watchBeta} from './electricalBetaSync.mjs';

test('pop-out and return preserve same estimate and division; storage is actor and record scoped',()=>{
 const route={pathname:'/estimates/record-a',search:'?division=Electrical&context=scope'};
 const href=betaRoute(route,true);
 assert.equal(href,'/estimates/record-a?division=Electrical&context=scope&electricalBeta=popout');
 assert.equal(betaRoute({...route,search:href.slice(href.indexOf('?'))},false),'/estimates/record-a?division=Electrical&context=scope');
 assert.notEqual(betaStorageKey('actor-a','record-a'),betaStorageKey('actor-b','record-a'));
 assert.notEqual(betaStorageKey('actor-a','record-a'),betaStorageKey('actor-a','record-b'));
 assert.equal(betaStorageKey(null,'record-a'),null);
});
const notify=(target,type,props)=>target.dispatchEvent(Object.assign(new Event(type),props));
test('original tab sees adds, edits and removals without writes or unrelated storage events',()=>{
 const target=new EventTarget(),key=betaStorageKey('actor','record');
 const data=new Map(), storage={getItem:key=>data.get(key)};
 const states=[];const stop=watchBeta(target,key,()=>states.push(previewBeta(readBeta(storage,key))));
 data.set(key,JSON.stringify({version:1,runs:[{id:'one',name:'Conduit run',feet:'12',lines:[{id:'pipe',name:'Conduit',qty:'2',basis:'LF',unit:'FT',price:'7'}],notes:'not passed to preview'}]}));
 notify(target,'storage',{key});
 data.set(key,JSON.stringify({version:1,runs:[{id:'one',name:'New run name',lines:[{name:'Blank line'},{name:'Screw',qty:'2',unit:'EA'}]}]}));
 notify(target,betaChanged,{detail:key});
 notify(target,'storage',{key:betaStorageKey('actor','other')});
 data.delete(key);notify(target,'storage',{key});
 assert.deepEqual(states,[[{id:'one',name:'Conduit run',lineCount:1,lines:[{id:'pipe',name:'Conduit',quantity:24,unit:'FT'}]}],[{id:'one',name:'New run name',lineCount:2,lines:[{id:undefined,name:'Blank line',quantity:null,unit:''},{id:undefined,name:'Screw',quantity:2,unit:'EA'}]}],[]]);
 stop();notify(target,'storage',{key});assert.equal(states.length,3);
});
test('one browser writer, latest draft on handoff, queued request can be canceled',async()=>{
 // Use the actual Web Locks implementation when available; no private app data.
 const locks=globalThis.navigator?.locks;
 if(!locks)return;
 const key='test-electrical-beta:'+crypto.randomUUID();
 let last=0;
 const events=[];
 const end1=claimBetaWriter(locks,key,()=>{last=1;events.push('first');});
 await setImmediate();
 const endCanceled=claimBetaWriter(locks,key,()=>events.push('canceled'));
 const end2=claimBetaWriter(locks,key,()=>events.push('second saw '+last));
 endCanceled();
 await setImmediate();
 assert.deepEqual(events,['first']);
 end1();await setImmediate();
 assert.deepEqual(events,['first','second saw 1']);
 end2();
});
test('staging gate and route order keep the normal editor mounted only in the original tab',()=>{
 const source=readFileSync(new URL('./WorkbenchRoute.jsx',import.meta.url),'utf8');
 assert.match(source,/if\(detachedBeta&&isBetaEnabled\([\s\S]+?<\/section>;[\s\S]+?<ElectricalBetaPreview[\s\S]+?<EditorFrame fitViewport/);
 assert.match(source,/target="_blank" rel="noopener noreferrer"/);
 assert.match(source,/p_estimate_id:null,p_division:'Electrical'/);
});
