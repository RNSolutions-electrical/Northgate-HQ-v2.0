import test from 'node:test';
import assert from 'node:assert/strict';
import {betaMaterialDraftLines,saveSharedWorkMaterials,mergeSharedDrafts,saveSharedWorkName,sharedWorkChannel,sharedWorkList} from './sharedWorkItems.mjs';
import {blankDocument,blankEstimateSummary} from './blankSlate.mjs';
import {listenForCounter,requestCounter} from './electricalCounterHandoff.mjs';
const base=()=>blankDocument('Electrical sync check');
const create=(doc,name,id=crypto.randomUUID())=>saveSharedWorkName(doc,{id,name});
test('each entry point shares a durable identity; repeated same-id saves and renames do not duplicate or price',()=>{
 const before=base(),id=crypto.randomUUID(),draft=create(before,'  Office receptacles  ',id);
 assert.deepEqual(sharedWorkList(draft),[{id,name:'Office receptacles',draft:true,materials:[]}]);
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

test('Beta material quantities use their real basis without turning missing measurements or quote-covered cost into zero',()=>{
 const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
 const common={name:'Wire',qty:'2',unit:'FT',price:'1.25',hours:'0'};
 const lines=betaMaterialDraftLines({lines:[
  {...common,id:ids[0],basis:'LF'},{...common,id:ids[1],basis:'Count',scope:'gear'},
  {...common,id:ids[2],basis:'Fixed',price:''}
 ],feet:'',count:3,coveredScopes:['GEAR']});
 assert.deepEqual(lines.map(l=>[l.id,l.qty,l.price,l.hours]),[[ids[0],'',1.25,0],[ids[1],6,null,0],[ids[2],2,null,0]]);
 assert.match(lines[1].notes,/Confirm coverage/);
});
test('Beta and Estimate materials share stable IDs and Beta never duplicates or overwrites native lines',()=>{
 const doc=base(),id=crypto.randomUUID(),empty=create(doc,'Office devices',id);
 const native={id:crypto.randomUUID(),name:'Estimate conduit',qty:3,unit:'FT',price:2,hours:0};
 empty.blankWorkDrafts[0].item.lines=[native];
 const beta={id:crypto.randomUUID(),name:'Beta connectors',qty:2,basis:'Fixed',unit:'EA',price:1,hours:0.1};
 const command={id,betaRun:{lines:[beta]}};
 const result=saveSharedWorkMaterials(empty,command);
 assert.deepEqual(result.blankWorkDrafts[0].item.lines.map(l=>l.id),[native.id,beta.id]);
 assert.deepEqual(result.blankWorkDrafts[0].item.lines[0],native);
 assert.deepEqual(sharedWorkList(result)[0].materials.map(l=>l.id),[native.id,beta.id]);
 assert.equal(saveSharedWorkMaterials(result,command),result);
 assert.deepEqual(blankEstimateSummary([],result),blankEstimateSummary([],doc));
 const nativeChanged=structuredClone(result);
 nativeChanged.blankWorkDrafts[0].item.lines[1].price=5;
 assert.equal(saveSharedWorkMaterials(nativeChanged,command),nativeChanged);
 assert.throws(()=>saveSharedWorkMaterials(nativeChanged,{id,betaRun:{lines:[{...beta,price:3}]}}),/Estimate-side edit/);
 assert.throws(()=>saveSharedWorkMaterials(nativeChanged,{id,betaRun:{lines:[]}}),/Estimate-side edit/);
 assert.deepEqual(saveSharedWorkMaterials(result,{id,betaRun:{lines:[]}}).blankWorkDrafts[0].item.lines,[native]);
 const deleted=structuredClone(result);deleted.blankWorkDrafts[0].item.lines.pop();
 assert.equal(saveSharedWorkMaterials(deleted,command),deleted);
 assert.throws(()=>saveSharedWorkMaterials(deleted,{id,betaRun:{lines:[{...beta,qty:3}]}}),/Estimate-side edit/);
 assert.throws(()=>saveSharedWorkMaterials({...result,entries:[{items:[{id}]}]},command),/not a new estimate draft/);
});

test('remote material additions can enter an open estimate draft without overwriting its unsaved native lines',async()=>{
 const {rebaseOpenDraftMaterials}=await import('./sharedWorkItems.mjs');
 const id=crypto.randomUUID(),rowId=crypto.randomUUID(),nativeId=crypto.randomUUID();
 const start=saveSharedWorkName(base(),{id,name:'Open draft'});
 const material={id:rowId,name:'Beta connector',qty:1,price:1,hours:0.1};
 const fresh=saveSharedWorkMaterials(start,{id,betaRun:{lines:[material]}});
 const open=structuredClone(start.blankWorkDrafts[0]);open.item.lines.push({id:nativeId,name:'Unsaved estimate material'});
 const rebased=rebaseOpenDraftMaterials(start,fresh,open);
 assert.deepEqual(rebased.item.lines.map(line=>line.id),[nativeId,rowId]);
 const later=saveSharedWorkMaterials(fresh,{id,betaRun:{lines:[{...material,qty:2}]}});
 rebased.item.lines.find(line=>line.id===rowId).price=3;
 assert.equal(rebaseOpenDraftMaterials(fresh,later,rebased),null);
});
