import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDocument,blankEstimateSummary,blankWorkItem} from './blankSlate.mjs';
import {includeWorkEdit,removeWorkItem} from './blankWorkEditing.mjs';
import {editWorkItemDisplay as edit,workItemSections as sections} from './workItemDisplay.mjs';

function sample(){
 const document=blankDocument('Display grouping QA');
 const item=(id,name,qty)=>({...blankWorkItem(id),name,qty,lines:[{id:'res-'+id,name:'Example resource',qty:1,unit:'EA',price:5,hours:0}]});
 document.entries=[{id:'a',items:[item('r','Receptacles',4),item('l','Lighting',2)]},{id:'b',items:[{...item('w','Wire adder',120),workQuantityUnit:'LF'}]}];
 return document;
}
const signature=d=>sections(d).map(s=>[s.name,s.rows.map(r=>r.item.id)]);
const group=(d,groupId,name)=>edit(d,{type:'create',groupId,name});
const assign=(d,itemId,groupId)=>edit(d,{type:'assign',itemId,groupId});

test('legacy estimate starts in its original order, including rows across entries',()=>{
 assert.deepEqual(signature(sample()),[['Ungrouped',['r','l','w']]]);
});
test('group an EA assembly and LF adder once; renaming and ordering are display-only across a JSON round trip',()=>{
 const before=sample();
 const price=d=>blankEstimateSummary(d.entries.flatMap(e=>e.items),d);
 let next=group(before,'wire','Receptacles and wire');
 next=group(next,'other','Lighting');
 next=assign(assign(assign(next,'r','wire'),'w','wire'),'l','other');
 next=edit(next,{type:'moveItem',itemId:'w',direction:-1});
 next=edit(next,{type:'moveGroup',groupId:'other',direction:-1});
 next=edit(next,{type:'rename',groupId:'wire',name:'Device and run'});
 const saved=JSON.parse(JSON.stringify(next));
 assert.deepEqual(signature(saved),[['Lighting',['l']],['Device and run',['w','r']],['Ungrouped',[]]]);
 assert.deepEqual(saved.entries,before.entries);
 assert.deepEqual(price(saved),price(before));
 assert.equal(sections(saved)[1].rows[0].entry.id,'b');
});
test('ungroup a section without deleting work; newly included items append; removed items do not reappear',()=>{
 let d=group(sample(),'x','Test');
 d=assign(d,'r','x');
 d=edit(d,{type:'remove',groupId:'x'});
 d=edit(d,{type:'moveItem',itemId:'w',direction:-1});
 d=removeWorkItem(d,'a','r');
 d=includeWorkEdit(d,{isNew:true,entryId:'new-entry',item:{...d.entries[1].items[0],id:'new',name:'New work'}});
 assert.deepEqual(signature(d),[['Ungrouped',['w','l','new']]]);
});
test('invalid group, duplicate name, and boundary moves are no-ops',()=>{
 const d=group(sample(),'x','Test');
 assert.equal(group(d,'y','test'),d);
 assert.equal(assign(d,'missing','x'),d);
 assert.equal(assign(d,'w','missing'),d);
 assert.equal(edit(d,{type:'moveItem',itemId:'r',direction:-1}),d);
 assert.equal(edit(d,{type:'moveGroup',groupId:'x',direction:1}),d);
});
