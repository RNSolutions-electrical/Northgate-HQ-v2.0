import test from 'node:test';
import assert from 'node:assert/strict';
import {applyDrawingAssembly} from './drawingAssemblyDraft.mjs';
import {createDrawingWorkDraft} from './drawingCoverage.mjs';
const document=()=>({name:'Job',entries:[{id:'group',items:[{id:'included',name:'Included'}]}],blankWorkDrafts:[],blankSlateVersion:1,rate:90,blankSlateHardRate:50,materialMarkup:12});
const assembly=()=>({name:'Receptacle assembly',qty:2,lines:[{id:'copy-one',name:'Receptacle',price:5,qty:1}],blankQuotes:[{id:'copy-two',mode:'reference'}],recipeProvenance:{id:'recipe'}});
test('apply creates an unpriced draft, keeps the included estimate intact and is idempotent',()=>{
 const source=document(),request={newId:'new',assembly:assembly()};
 const next=applyDrawingAssembly(source,request),item=next.blankWorkDrafts[0].item;
 assert.deepEqual(next.entries,source.entries);assert.equal(item.id,'new');assert.equal(item.qty,2);
 assert.equal(item.recipeProvenance.id,'recipe');
 assert.equal(applyDrawingAssembly(next,request),next);
});
test('a counted draft gets resources without replacing the work item, name or carried quantity',()=>{
 const start=createDrawingWorkDraft(document(),'A-5 receptacles','counted'),current=start.blankWorkDrafts[0].item;
 current.qty=8;
 const next=applyDrawingAssembly(start,{targetId:'counted',assembly:assembly()});
 assert.equal(next.blankWorkDrafts[0].item.qty,8);
 assert.equal(next.blankWorkDrafts[0].item.name,'A-5 receptacles');
 assert.equal(next.blankWorkDrafts[0].item.lines.length,1);
 assert.throws(()=>applyDrawingAssembly(next,{targetId:'included',assembly:assembly()}),/Included/);
 assert.throws(()=>applyDrawingAssembly(next,{targetId:'removed',assembly:assembly()}),/removed/);
});
test('existing resources are never silently repriced or covered by a replacement quote',()=>{
 const start=createDrawingWorkDraft(document(),'A-5 receptacles','counted'),current=start.blankWorkDrafts[0].item;
 current.lines=[{id:'prior',name:'Pipe',price:1}];
 assert.throws(()=>applyDrawingAssembly(start,{targetId:'counted',assembly:{...assembly(),laborRateOverride:145}}),/different/);
 assert.throws(()=>applyDrawingAssembly(start,{targetId:'counted',assembly:{...assembly(),blankQuotes:[{id:'q',mode:'replace'}]}}),/replacement/);
 const next=applyDrawingAssembly(start,{targetId:'counted',assembly:assembly()});
 assert.deepEqual(next.blankWorkDrafts[0].item.lines.map(line=>line.id),['prior','copy-one']);
});
