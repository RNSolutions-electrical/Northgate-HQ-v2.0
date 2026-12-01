import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDocument,blankSumPricing,selectCatalogueResource} from './blankSlate.mjs';
import {beginWorkEdit,includeWorkEdit} from './blankWorkEditing.mjs';
import {saveWorkToEstimate} from './blankWorkSave.mjs';
import {exportDraftProposalPdf} from './proposalPdf.mjs';
import {includeEstimateReports} from './estimatePackage.mjs';
import {resourceReadiness,setResourceNotApplicable,requireDraftPricingComplete} from './workDraftReadiness.mjs';

const newWork=(doc,id='work')=>{
 const edit=beginWorkEdit(null,null,doc,id);
 edit.item.name='Branch rough-in';
 edit.item.lines.push({id:'resource',name:'Box',qty:1,unit:'EA',price:'',hours:'',blankResourceKind:'material'});
 return edit;
};
const save=async(d,updates)=>{assert.deepEqual(updates,[]);return {document:JSON.parse(JSON.stringify(d))};};

test('missing values are persisted, reopen as blanks, and never change included pricing',async()=>{
 const doc=blankDocument('Test'),edit=newWork(doc);
 assert.deepEqual(resourceReadiness(edit.item.lines[0]).map(i=>i.label),['Missing material cost','Missing labor']);
 const draft=await saveWorkToEstimate(doc,edit,save);
 assert.equal(draft.entries.length,0);
 assert.equal(draft.blankWorkDrafts[0].item.lines[0].price,'');
 assert.equal(draft.blankWorkDrafts[0].item.lines[0].hours,'');
 assert.equal(blankSumPricing([],draft).price,0);
 assert.throws(()=>requireDraftPricingComplete(draft),/complete or discard/i);
 await assert.rejects(exportDraftProposalPdf(draft),/complete or discard/i);
 assert.equal(includeEstimateReports(draft),false);

 doc.rate=90;edit.item.laborRateOverride=90;
 edit.item.lines[0].price=12;
 edit.item.lines[0].hours=1;
 const included=includeWorkEdit(doc,edit);
 const later={...newWork(included),entryId:'work',isNew:false};
 later.item.lines[0].hours=.4;
 const pending=await saveWorkToEstimate(included,later,save);
 assert.equal(blankSumPricing(pending.entries[0].items,pending).price,102);
 assert.equal(includeEstimateReports(pending),false);
 later.item.lines[0].price=9;
 const saved=await saveWorkToEstimate(pending,later,save);
 assert.equal(saved.blankWorkDrafts.length,0);
 assert.equal(blankSumPricing(saved.entries[0].items,saved).price,45);
 requireDraftPricingComplete(saved);
 assert.equal(includeEstimateReports(saved),true);
});

test('N/A is intentional, reversible and cannot erase a nonzero value',async()=>{
 const doc=blankDocument('Test'),edit=newWork(doc),line=edit.item.lines[0];
 line.price=12;
 assert.throws(()=>setResourceNotApplicable(line,'price',true),/clear the entered value/i);
 setResourceNotApplicable(line,'hours',true);
 assert.equal(line.hours,0);
 assert.deepEqual(resourceReadiness(line).map(i=>i.label),['Labor N/A']);
 assert.equal((await saveWorkToEstimate(doc,edit,save)).entries[0].items[0].lines[0].hoursNotApplicable,true);
 setResourceNotApplicable(line,'hours',false);
 assert.equal(line.hours,'');
 setResourceNotApplicable(line,'hours',true);
 assert.equal(selectCatalogueResource(line,{id:'mat',name:'New',unit:'EA',price:6,hours:.2}).hoursNotApplicable,undefined);
 const retained=await saveWorkToEstimate(doc,edit,save,null,{keepDraft:true});
 assert.equal(retained.entries.length,0);
 assert.equal(retained.blankWorkDrafts.length,1);
});

test('replacement quotes do not require values for excluded materials or labor',async()=>{
 const doc=blankDocument('Test'),edit=newWork(doc);
 edit.item.blankQuotes=[{id:'q',name:'Complete vendor quote',cost:100,markup:0,mode:'replace'}];
 const saved=await saveWorkToEstimate(doc,edit,save,async()=>({rpc:async()=>({data:3})}));
 assert.equal(saved.entries.length,1);
 requireDraftPricingComplete(saved);
});
