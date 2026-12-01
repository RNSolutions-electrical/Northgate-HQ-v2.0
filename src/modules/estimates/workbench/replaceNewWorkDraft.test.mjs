import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceNewWorkDraft} from './blankWorkEditing.mjs';
import {saveWorkToEstimate} from './blankWorkSave.mjs';
import {blankDocument} from './blankSlate.mjs';
import {countsFor,workItemsForDrawing} from './drawingCoverage.mjs';

function fixture(){
 const draft={isNew:true,entryId:'draft-entry',item:{id:'takeoff-id',name:'Garage receptacles',qty:6,notes:'Verify GFCI',lines:[],number:4}};
 const replacement={isNew:true,entryId:'new-entry',item:{id:'new-id',name:'20 A duplex assembly',qty:1,notes:'Include labels',recipeProvenance:{id:'recipe-id'},lines:[{id:'new-resource',name:'20 A duplex',qty:1,unit:'EA',price:10,hours:.5}]}};
 const existing={id:'existing',name:'Other work',qty:1,lines:[{id:'existing-r',name:'Switch',qty:1,price:3,hours:.25}]};
 const doc={...blankDocument('Test'),rate:95,blankSlateHardRate:45,materialMarkup:20,entries:[{id:'existing-entry',items:[existing]}],blankWorkDrafts:[draft]};
 const marks=[{kind:'marker',item:'takeoff-id',file:0,page:0},{kind:'marker',item:'takeoff-id',file:0,page:1}];
 return {doc,draft,replacement,marks,existing};
}
test('replacement reuses takeoff identity, keeps project notes and leaves draft untouched until save',async()=>{
 const {doc,draft,replacement,marks,existing}=fixture(),before=structuredClone({doc,replacement});
 const edit=replaceNewWorkDraft(doc,draft.item.id,replacement);
 assert.deepEqual({doc,replacement},before);
 assert.deepEqual([edit.entryId,edit.item.id,edit.item.qty,edit.item.name,edit.item.number,edit.item.notes],['draft-entry','takeoff-id',6,'Garage receptacles',4,'Verify GFCI\n\nInclude labels']);
 assert.equal(edit.item.lines[0].id,'new-resource');
 assert.deepEqual(edit.item.recipeProvenance,{id:'recipe-id'});
 const saved=await saveWorkToEstimate(doc,edit,async (data,libraryWrites)=>{assert.deepEqual(libraryWrites,[]);return {document:data};});
 assert.deepEqual(saved.entries[0].items,[existing]);
 assert.equal(saved.entries.length,2);
 assert.equal(saved.blankWorkDrafts.length,0);
 const work=workItemsForDrawing(saved).find(i=>i.id===draft.item.id);
 assert.ok(work);
 assert.deepEqual(countsFor(marks,work.id,0,0),{total:2,page:1});
});
test('uses buffered draft details and lets the assembly retain its units and quantity when units differ',()=>{
 const {doc,draft,replacement}=fixture();
 const live=structuredClone(draft);
 Object.assign(live.item,{name:'Roof conduit',workQuantityUnit:'LF',qty:60,notes:'Fresh note',lines:[{internalReview:true}]});
 const edit=replaceNewWorkDraft(doc,draft.item.id,replacement,live);
 assert.equal(edit.item.workQuantityUnit,undefined);
 assert.equal(edit.item.qty,1);
 assert.equal(edit.item.name,'Roof conduit');
 assert.equal(edit.item.notes,'Fresh note\n\nInclude labels');
 assert.equal(edit.item.internalReview,true);
 assert.deepEqual(edit.item.lines,replacement.item.lines);
});
test('does not replace an edit of included work, a missing draft, or a saved replacement',()=>{
 const {doc,draft,replacement}=fixture();
 assert.throws(()=>replaceNewWorkDraft(doc,'missing',replacement),/no longer available/);
 assert.throws(()=>replaceNewWorkDraft(doc,draft.item.id,{...replacement,isNew:false}),/new, unsaved/);
 assert.throws(()=>replaceNewWorkDraft(doc,draft.item.id,replacement,{...draft,entryId:'other'}),/does not match/);
 assert.throws(()=>replaceNewWorkDraft({...doc,blankWorkDrafts:[draft,replacement]},draft.item.id,replacement),/new, unsaved/);
});
test('failed save and incomplete pricing do not consume the original draft or add included cost',async()=>{
 const {doc,draft,replacement}=fixture(),before=structuredClone(doc);
 const edit=replaceNewWorkDraft(doc,draft.item.id,replacement);
 await assert.rejects(saveWorkToEstimate(doc,edit,async()=>{throw Error('stale revision');}),/stale revision/);
 assert.deepEqual(doc,before);
 edit.item.lines[0].price='';
 const saved=await saveWorkToEstimate(doc,edit,async data=>({document:data}));
 assert.equal(saved.entries.length,1);
 assert.equal(saved.blankWorkDrafts.length,1);
 assert.equal(saved.blankWorkDrafts[0].item.id,draft.item.id);
 assert.deepEqual(doc,before);
});
