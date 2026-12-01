import test from 'node:test';
import assert from 'node:assert/strict';
import {attachResourceRun,detachResourceRun,describeResourceRun,isFeetUnit} from './resourceRunQuantity.mjs';
import {blankItemPricing,blankResourceMeasure} from './blankSlate.mjs';
import {applyDrawingLength} from './drawingCoverage.mjs';
import {supplierRfqRows,supplierRfqCsv} from './supplierRfq.mjs';
import {prepareRecipe} from './defaultAssemblyRecipe.mjs';
import {includeWorkEdit,saveWorkDraft} from './blankWorkEditing.mjs';
import {explainLaborCalculation} from './laborCalculation.mjs';
import {internalEstimateAudit} from './internalEstimateAudit.mjs';
const pkg={id:'frozen-test'},run={id:'a-test-run',number:16,feet:130,location:'Electrical set / E111'};
const resource=(name,unit,qty,price,hours)=>({id:name,name,unit,qty,price,hours,stage:'Rough-in',fixed:false,blankResourceKind:'material'});
const build=()=>{
 const conduit=attachResourceRun(resource('Conduit','LF',1,2,.08),run,pkg);
 const wire=attachResourceRun(resource('Wire','FT',3,1,.01),run,pkg,'3');
 const fittings=resource('Fittings','EA',4,3,.25);
 const item={id:'garage',name:'Garage door connection',qty:1,lines:[conduit,wire,fittings]};
 const doc={blankSlateVersion:1,name:'Test',rate:95,blankSlateHardRate:50,materialMarkup:0,entries:[{id:'a',items:[item]}]};
 return {doc,item,conduit,wire,fittings};
};
test('mixed assembly stays one EA and only tied rows carry run footage',()=>{
 const {doc,item,conduit,wire,fittings}=build();
 assert.equal(item.qty,1);
 assert.deepEqual(item.lines.map(line=>blankResourceMeasure(line,item.qty).quantity),[130,390,4]);
 assert.deepEqual(item.lines.map(line=>blankResourceMeasure(line,2).quantity),[130,390,8]);
 assert.equal(blankResourceMeasure(conduit,1).hours,10.4); // Catalog 0.8 hr / 10 LF is already 0.08 hr / LF.
 assert.equal(blankItemPricing(item,doc).hours,15.3);
 assert.equal(blankItemPricing(item,doc).material,662);
 assert.match(explainLaborCalculation(wire,item)[0],/R16.*130 LF × 3 = 390 LF total/);
 assert.equal(fittings.drawingRunQuantity,undefined);
});
test('whole-work-item LF stays available and does not multiply a linked line again',()=>{
 const {doc,item}=build();
 const pure={...item,qty:1,workQuantityUnit:'LF',lines:[resource('Unlinked LF conduit','LF',1,2,.08),item.lines[1],{...item.lines[2],fixed:true}]};
 const updated=applyDrawingLength({...doc,entries:[{id:'a',items:[pure]}]},pure.id,130).entries[0].items[0];
 assert.equal(updated.qty,130);
 assert.deepEqual(updated.lines.map(line=>blankResourceMeasure(line,updated.qty).quantity),[130,390,4]);
});
test('RFQ sends correct material quantities and excludes internal drawing provenance; audit includes it',()=>{
 const {doc}=build();
 const rows=supplierRfqRows(doc);
 assert.deepEqual(rows.map(({quantity})=>quantity),['130','390','4']);
 assert.doesNotMatch(supplierRfqCsv(rows),/Electrical set|R16|a-test-run/);
 assert.match(JSON.stringify(internalEstimateAudit(doc,null)),/Drawing run R16.*130 LF/);
});
test('saved draft and included snapshots retain the link; duplicate and unlink are intentional',()=>{
 const {doc,item,wire}=build();
 const edit={entryId:'a',isNew:false,item};
 const draft=saveWorkDraft(doc,edit);
 const saved=JSON.parse(JSON.stringify(includeWorkEdit(draft,edit)));
 assert.equal(saved.entries[0].items[0].lines[1].drawingRunQuantity.runId,'a-test-run');
 assert.equal(saved.entries[0].items[0].lines[1].qty,'390');
 const detached=detachResourceRun(wire);
 assert.equal(detached.qty,'390');assert.equal(detached.fixed,true);assert.equal(detached.drawingRunQuantity,undefined);
 const recipe=prepareRecipe(item,doc,{acknowledgeSharedReview:true});
 assert.equal(recipe.lines[1].qty,3);assert.equal(recipe.lines[1].fixed,false);
 assert.doesNotMatch(JSON.stringify(recipe),/frozen-test|a-test-run|Electrical set/);
});
test('allows fractional lengths and aligned feet units; rejects by-each lines and invalid numbers',()=>{
 assert.ok(isFeetUnit('linear feet'));assert.ok(isFeetUnit('LF'));assert.ok(isFeetUnit('FT'));assert.ok(!isFeetUnit('10 FT stick'));
 const line=resource('Wire','LF',1,1,0);
 const linked=attachResourceRun(line,{...run,feet:23.631},pkg,'2.5');
 assert.equal(linked.qty,'59.0775');assert.equal(describeResourceRun(linked).includes('R16'),true);
 assert.equal(attachResourceRun(linked,{...run,feet:24},pkg,'2.5').qty,'60');
 assert.throws(()=>attachResourceRun({...line,unit:'EA'},run,pkg),/linear feet/);
 for(const value of ['0','-1','0.0001','Infinity',''])assert.throws(()=>attachResourceRun(line,run,pkg,value));
});
