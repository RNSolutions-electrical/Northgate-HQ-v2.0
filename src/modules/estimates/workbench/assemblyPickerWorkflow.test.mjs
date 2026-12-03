import test from 'node:test';
import assert from 'node:assert/strict';
import {groupAssemblyPickerRows,pickerCategories} from './assemblyCategories.mjs';
import {regularAssemblyForDrawing} from './drawingAssemblies.mjs';
import {applyDrawingAssembly} from './drawingAssemblyDraft.mjs';
import {saveSharedAssemblyMaterial,rebaseOpenDraftMaterials} from './sharedWorkItems.mjs';

test('picker groups once in workflow order; search narrows across both assembly sources',()=>{
 const examples=[
  {name:'Unlabeled x3'},
  {name:'GFCI WR duplex',categories:['Commercial'],lines:[{name:'Weatherproof cover'}]},
  {name:'GFCI special with explicit group',categories:['Miscellaneous']},
  {name:'Lighting Fixture A',copy:true},
  {name:'Dimmer switch',copy:true},
  {name:'Unit A mechanical',categories:['HVAC']},
  {name:'225 A Panel'},
  {name:'Bonding jumper'},
  {name:'Equipment disconnect'},
  {name:'Fire Alarm module'},
 ];
 const groups=groupAssemblyPickerRows(examples);
 assert.deepEqual(groups.map(group=>group.title),pickerCategories);
 assert.equal(groups.flatMap(g=>g.rows).length,examples.length);
 assert.deepEqual(groupAssemblyPickerRows(examples,'lighting fixture').flatMap(g=>g.rows).map(r=>r.name),['Lighting Fixture A']);
 assert.deepEqual(groupAssemblyPickerRows(examples,'wr weatherproof').flatMap(g=>g.rows).map(r=>r.name),['GFCI WR duplex']);
 assert.equal(groupAssemblyPickerRows(examples,'grounding & bonding')[0].title,'Grounding & Bonding');
 assert.deepEqual(groupAssemblyPickerRows(examples,'bad query'),[]);
});

test('use a saved assembly then edit the copied material without touching source, pricing basis, quote or included totals',()=>{
 const source={id:'source',name:'Duplex outlet',qty:3,lines:[
  {id:'old',name:'Outlet',price:8,hours:.3,qty:1,unit:'EA',fixed:false,stage:'Trim',materialAdjustment:{type:'percent',value:7,direction:'discount'}},
  {id:'old2',name:'Plate',price:3,hours:.1,qty:2,unit:'EA',fixed:true},
 ],blankQuotes:[{id:'q',name:'Vendor list',mode:'reference'}],libraryLaborRateOverride:100};
 const before=structuredClone(source);
 let n=0;
 const copied=regularAssemblyForDrawing(source,()=>String(++n));
 const doc={blankSlateVersion:1,entries:[{items:[{id:'live'}]}],rate:90,materialMarkup:5,blankWorkDrafts:[]};
 const applied=applyDrawingAssembly(doc,{newId:'draft',assembly:copied});
 const edit=applied.blankWorkDrafts[0],line=edit.item.lines[0];
 const change={id:'draft',resourceId:line.id,original:line,patch:{qty:'2',price:'9.50',hours:'0.4'}};
 const updated=saveSharedAssemblyMaterial(applied,change);
 const item=updated.blankWorkDrafts[0].item;
 assert.deepEqual(source,before);
 assert.deepEqual(updated.entries,doc.entries);
 assert.deepEqual(item.blankQuotes,copied.blankQuotes);
 assert.equal(item.laborRateOverride,100);
 assert.equal(item.qty,3);
 assert.equal(item.lines.length,2);
 assert.deepEqual(item.lines[0],{...line,qty:2,price:9.5,hours:.4,priceOverride:true,laborOverride:true,overrideSource:'estimate_only'});
 assert.deepEqual(item.lines[1],edit.item.lines[1]);
 assert.throws(()=>saveSharedAssemblyMaterial(updated,change),/changed in Estimate/);
 assert.throws(()=>saveSharedAssemblyMaterial(applied,{...change,patch:{qty:'-2'}}),/nonnegative/);
 const rebased=rebaseOpenDraftMaterials(applied,updated,{...edit,item:{...edit.item,notes:'Keep this local edit'}});
 assert.deepEqual(rebased.item.lines,item.lines);
 assert.equal(rebased.item.notes,'Keep this local edit');
 assert.equal(rebaseOpenDraftMaterials(applied,updated,{...edit,item:{...edit.item,lines:[{...line,name:'Different edit'},item.lines[1]]}}),null);
 const removed=saveSharedAssemblyMaterial(updated,{...change,original:item.lines[0],remove:true});
 assert.deepEqual(removed.blankWorkDrafts[0].item.lines,[item.lines[1]]);
});
