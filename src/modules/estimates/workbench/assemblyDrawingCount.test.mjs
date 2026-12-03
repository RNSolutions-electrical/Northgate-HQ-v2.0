import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {assemblyCountPending,liveAssemblyCount,savedAssemblyCount,withCarriedDrawingCount} from './assemblyDrawingCount.mjs';
import {runReview} from './electricalBeta.mjs';

const summary={id:'staging-estimate',package:{id:'latest-saved-package',package_date:'2026-12-03'},counts:{'room-a':8,'room-b':3},lengths:{'conduit-a':42}};
test('Assemblies previews only the saved whole-package EA count of the linked item',()=>{
 assert.deepEqual(savedAssemblyCount(summary,'room-a'),{quantity:8,packageId:'latest-saved-package',date:'2026-12-03'});
 assert.equal(savedAssemblyCount(summary,'conduit-a'),null);
 assert.equal(savedAssemblyCount({ ...summary, counts:{'room-a':0}},'room-a'),null);
 assert.equal(savedAssemblyCount({ ...summary, counts:{'room-a':1.5}},'room-a'),null);
 assert.equal(savedAssemblyCount({ ...summary, package:null},'room-a'),null);
 assert.equal(savedAssemblyCount({quantity:12,sheet:'E1',dirty:true},'room-a'),null);
});
test('Unsaved drawing previews are linked by ID and may show zero without a saved basis',()=>{
 assert.equal(liveAssemblyCount({itemId:'room-a',quantity:0,dirty:true},'room-a'),0);
 assert.equal(liveAssemblyCount({itemId:'room-b',quantity:10,dirty:true},'room-a'),null);
 assert.equal(liveAssemblyCount({itemId:'room-a',quantity:10,dirty:false},'room-a'),null);
 assert.equal(liveAssemblyCount({itemId:'room-a',quantity:null,dirty:true},'room-a'),null);
});
test('Apply is blocked while a saved count is waiting for its latest package or version',()=>{
 const saved=savedAssemblyCount(summary,'room-a');
 const live={itemId:'room-a',packageId:'latest-saved-package',quantity:8,dirty:false};
 assert.equal(assemblyCountPending(live,'room-a',saved),false);
 assert.equal(assemblyCountPending({...live,quantity:0},'room-a',saved),true);
 assert.equal(assemblyCountPending({...live,packageId:'different-package'},'room-a',saved),true);
 assert.equal(assemblyCountPending({...live,itemId:'room-b'},'room-a',saved),false);
});
test('Preview does not change a manual carry; explicit Apply resets stale per-sheet evidence',()=>{
 const draft={name:'Receptacles',kind:'device',count:'5',countSheets:[{file:'old.pdf',page:1,points:[{}]}],lines:[{qty:2,basis:'Count',unit:'EA',price:3,hours:.2}]};
 const preview=savedAssemblyCount(summary,'room-a');
 assert.equal(draft.count,'5');
 assert.equal(runReview(draft).rows[0].quantity,10);
 const applied=withCarriedDrawingCount(draft,preview);
 assert.equal(draft.count,'5');
 assert.deepEqual(applied.countSheets,[]);
 assert.deepEqual(applied.countSource,{packageId:'latest-saved-package',date:'2026-12-03'});
 assert.equal(runReview(applied).rows[0].quantity,16);
});
test('Count is available in the Tools ribbon and the device/fixture count area',()=>{
 const source=readFileSync(new URL('./ElectricalBeta.jsx',import.meta.url),'utf8');
 assert.match(source,/tools:<div[^\n]+onClick=\{countDrawing\}[^\n]+<RibbonGlyph id="count"\/>Count/);
 assert.match(source,/aria-label="Device or fixture counts"[\s\S]+?onClick=\{countDrawing\} disabled=\{counterBusy\}>Count/);
 assert.match(source,/Carried device or fixture count[\s\S]+?onClick=\{\(\)=>patchRun\(currentRun=>withCarriedDrawingCount\(currentRun,savedDrawingCount\)\)\}/);
});
