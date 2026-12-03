import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeSharedDrafts,saveSharedWorkName,sharedWorkChannel,sharedWorkList} from './sharedWorkItems.mjs';
import {blankDocument,blankEstimateSummary} from './blankSlate.mjs';
import {listenForCounter,requestCounter} from './electricalCounterHandoff.mjs';
const base=()=>blankDocument('Electrical sync check');
const create=(doc,name,id=crypto.randomUUID())=>saveSharedWorkName(doc,{id,name});
test('each entry point shares a durable identity; repeated same-id saves and renames do not duplicate or price',()=>{
 const before=base(),id=crypto.randomUUID(),draft=create(before,'  Office receptacles  ',id);
 assert.deepEqual(sharedWorkList(draft),[{id,name:'Office receptacles',draft:true}]);
 assert.equal(saveSharedWorkName(draft,{id,name:'Office receptacles'}),draft);
 assert.equal(sharedWorkList(saveSharedWorkName(draft,{id,name:'West office receptacles',previousName:'Office receptacles'}))[0].id,id);
 assert.throws(()=>saveSharedWorkName(draft,{id,name:'Outdated edit',previousName:'Different name'}),/renamed/);
 assert.throws(()=>saveSharedWorkName(before,{id,name:'Stale work item',previousName:'Office receptacles'}),/removed/);
 assert.deepEqual(blankEstimateSummary(draft.entries.flatMap(e=>e.items),draft),blankEstimateSummary([],before));
});
test('safe remote draft addition preserves open changes; remote changes to priced work do not advance revision',()=>{
 const before=base(),id=crypto.randomUUID(),draft=create(before,'Office receptacles',id),local={...before,customer:'Unsaved input'};
 assert.equal(mergeSharedDrafts(before,local,draft,'open-other').customer,'Unsaved input');
 assert.equal(mergeSharedDrafts(before,local,draft,'open-other').blankWorkDrafts[0].item.id,id);
 assert.equal(mergeSharedDrafts(before,local,{...draft,rate:before.rate+20}),null);
 assert.equal(mergeSharedDrafts(before,local,draft,id),null);
 assert.equal(mergeSharedDrafts(draft,draft,before),null);
 assert.notEqual(sharedWorkChannel('alex:1'),sharedWorkChannel('alex:2'));
});
test('Count hands off the selected shared item ID to the matching Counter',async()=>{
 const key=crypto.randomUUID(),id=crypto.randomUUID();
 let seen;
 const stop=listenForCounter(key,req=>{seen=req.workItemId;req.reply('ready','ready');});
 try{assert.equal((await requestCounter(key,{workItemId:id})).level,'ready');assert.equal(seen,id);}finally{stop();}
});
