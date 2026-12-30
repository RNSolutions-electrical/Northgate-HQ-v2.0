import test from 'node:test';
import assert from 'node:assert/strict';
import {changeTakeoffGroup,filterSheetMarks,takeoffUpdate,applyTakeoffQuantities} from './takeoffPanel.mjs';
import {changeMarkHistory} from './drawingCoverage.mjs';

const marks=[
 {id:'a1',item:'a',file:0,page:1,kind:'marker'},
 {id:'a2',item:'a',file:1,page:2,kind:'marker'},
 {id:'b1',item:'b',file:0,page:1,kind:'linear',runNumber:3,measurement:{unit:'ft',distance:20}},
 {id:'box',item:'a',file:0,page:1,kind:'rectangle'},
 {id:'high',item:'b',file:0,page:1,kind:'highlight'}
];
const item=(id,qty=1,unit)=>({id,qty,workQuantityUnit:unit,lines:[]});
const document=()=>({entries:[{id:'e',items:[item('a'),item('b',1,'LF')]}],blankWorkDrafts:[{isNew:true,item:item('c')}]});
test('isolating a takeoff row changes only drawing visibility, not the totals source',()=>{
 assert.deepEqual(filterSheetMarks(marks,0,1,'a').map(m=>m.id),['a1','box']);
 assert.deepEqual(filterSheetMarks(marks,0,1).map(m=>m.id),['a1','b1','box','high']);
 assert.deepEqual(filterSheetMarks(marks,1,2,'b'),[]);
 assert.equal(marks.length,5);
});
test('selected rows delete only counters and runs across sheets, with a one-step undo',()=>{
 const next=changeTakeoffGroup(marks,['a','b']);
 assert.deepEqual(next.map(m=>m.id),['box','high']);
 const history=changeMarkHistory({past:[],marks,future:[]},'change',next);
 assert.equal(changeMarkHistory(history,'undo').marks,marks);
});
test('Link reassigns takeoff marks only and keeps individual run identity and footage',()=>{
 const next=changeTakeoffGroup(marks,['b'],'a');
 assert.deepEqual(next[2],{...marks[2],item:'a'});assert.equal(next[4],marks[4]);
 assert.equal(marks[2].item,'b');
});
test('bulk apply replaces compatible quantities in included and draft work without changing the source',()=>{
 const doc=document(),[a,b]=doc.entries[0].items,c=doc.blankWorkDrafts[0].item;
 const updates=[takeoffUpdate({id:'a',count:2},a,999),takeoffUpdate({id:'b',count:25},b,20),takeoffUpdate({id:'c',count:3},c)];
 const result=applyTakeoffQuantities(doc,updates);
 assert.deepEqual(result.entries[0].items.map(w=>w.qty),[2,20]);assert.equal(result.blankWorkDrafts[0].item.qty,3);
 assert.deepEqual(doc.entries[0].items.map(w=>w.qty),[1,1]);assert.equal(doc.blankWorkDrafts[0].item.qty,1);
 assert.equal(takeoffUpdate({id:'a',count:0},a,200),null);
 assert.equal(takeoffUpdate({id:'a',count:1},a,200),null);
 assert.equal(takeoffUpdate({id:'b',count:2},b,20,true),null);
});
test('one stale or incompatible row rejects the whole estimate save',()=>{
 const doc=document();
 const updates=[{id:'a',previous:1,quantity:2,unit:'EA'},{id:'b',previous:2,quantity:20,unit:'LF'}];
 assert.throws(()=>applyTakeoffQuantities(doc,updates),/changed/);
 assert.throws(()=>applyTakeoffQuantities(doc,[{...updates[1],previous:1,unit:'EA'}]),/changed/);
 assert.deepEqual(doc.entries[0].items.map(w=>w.qty),[1,1]);
});

test('unassigned drawing annotations remain visible when filtering a work item',()=>{
 const marks=[{id:'free',item:'',kind:'highlight',file:0,page:1},{id:'box',item:'',kind:'rectangle',file:0,page:1},{id:'other',item:'b',kind:'highlight',file:0,page:1},{id:'count',item:'a',kind:'marker',file:0,page:1},{id:'otherpage',item:'',kind:'highlight',file:0,page:2}];
 assert.deepEqual(filterSheetMarks(marks,0,1,'a').map(m=>m.id),['free','box','count']);
});
