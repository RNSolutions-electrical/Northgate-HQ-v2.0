import test from 'node:test';
import assert from 'node:assert/strict';
import {toggleCounterSelection,updateSelectedCounters,counterSequence,workItemsForDrawing,createDrawingWorkDraft,editCounter,nearestCounter,changeMarkHistory,counterStyle,restyleSheetCounters,COUNTER_SIZES,normalizedPoint,drawingCountCsv,pointerIntent,navigationDelta,countsFor,applyDrawingCount,originalFromArchive} from './drawingCoverage.mjs';
import {zipFiles} from './estimatePackage.mjs';

test('a tap counts once, never a drag, pinch or non-count gesture',()=>{
 assert.equal(pointerIntent('count',4,1,0),'marker');
 for(const sample of [[7,1,0],[0,2,0],[0,1,1]])assert.equal(pointerIntent('count',...sample),'pan');
 assert.equal(pointerIntent('highlight',30,1,0),'highlight');
 assert.equal(pointerIntent('rectangle',60,1,0),'rectangle');
 assert.deepEqual(normalizedPoint(300,280,{left:100,top:80,width:800,height:400}),[.25,.5]);
 assert.deepEqual(normalizedPoint(150,140,{left:0,top:0,width:600,height:280}),[.25,.5]);
});
test('WASD pans only when not typing or running a modified shortcut',()=>{
 assert.deepEqual(navigationDelta({key:'D'}),[-42,0]);
 assert.deepEqual(navigationDelta({key:'W',shiftKey:true}),[0,105]);
 assert.equal(navigationDelta({key:'a',ctrlKey:true}),null);
 assert.equal(navigationDelta({key:'w',target:{closest:()=>({})}}),null);
});
test('only device markers count per sheet or across sheets and applying changes only the selected item',()=>{
 const marks=[{item:'a',file:0,page:2,kind:'marker'},{item:'a',file:1,page:1,kind:'marker'},
  {item:'a',file:0,page:2,kind:'rectangle'},{item:'b',file:0,page:2,kind:'marker'}];
 assert.deepEqual(countsFor(marks,'a',0,2),{page:1,total:2});
 const raw={entries:[{items:[{id:'a',qty:7},{id:'b',qty:8}]}]},next=applyDrawingCount(raw,'a',2);
 assert.equal(next.entries[0].items[0].qty,2);assert.equal(raw.entries[0].items[0].qty,7);
 assert.deepEqual(next.entries[0].items[1],raw.entries[0].items[1]);
 assert.throws(()=>applyDrawingCount(raw,'invalid',1));assert.throws(()=>applyDrawingCount(raw,'a',0));
});
test('viewer reads the exact original rather than the stamped derivative',async()=>{
 const bytes=Uint8Array.of(9,3,7),archive=await zipFiles([{name:'Stamped drawings/01 - Plan.pdf',bytes:Uint8Array.of(6)},{name:'Original drawings/01 - Plan.pdf',bytes}]).arrayBuffer();
 assert.deepEqual(originalFromArchive(archive,0,'Plan.pdf'),bytes);
 assert.throws(()=>originalFromArchive(archive,1,'Plan.pdf'),/unavailable/);
});

test('internal count summary groups by sheet and separates measured and carried quantities',()=>{
 const marks=[{item:'r1',kind:'marker',file:0,page:1},{item:'r1',kind:'marker',file:0,page:2},{item:'r1',kind:'rectangle',file:0,page:1}];
 const csv=drawingCountCsv({marks,work:[{id:'r1',name:'=Receptacles',qty:9}],files:[{name:'Plan.pdf',sheets:[{number:'E001'},{number:'E002'}]}],packageDate:'2026-11-30',estimateVersion:2,basisSave:7});
 assert.match(csv,/"'\=Receptacles","Plan.pdf","E001","","1","1","2","9"/);
 assert.match(csv,/"'\=Receptacles","Plan.pdf","E002","","2","1","2","9"/);
});


test('counter appearance defaults for old marks and rejects unfamiliar presentation values',()=>{
 assert.deepEqual(counterStyle({}),{markerShape:'Circle',markerSize:'Medium'});
 assert.deepEqual(counterStyle({markerShape:'other',markerSize:'__proto__'}),{markerShape:'Circle',markerSize:'Medium'});
 assert.deepEqual(counterStyle({markerShape:'Diamond',markerSize:'Extra large'}),{markerShape:'Diamond',markerSize:'Extra large'});
 assert.deepEqual(Object.values(COUNTER_SIZES),[4,6,8,12,16]);
});

test('restyling changes only the chosen item’s counters on this sheet, without changing count or position',()=>{
 const mark={id:'1',kind:'marker',item:'a',file:0,page:2,points:[[.1,.2]],color:'#cd2739'};
 const marks=[mark,{...mark,id:'2',item:'b'},{...mark,id:'3',page:3},{...mark,id:'4',file:1},{...mark,id:'5',kind:'rectangle'}];
 const next=restyleSheetCounters(marks,'a',0,2,{markerShape:'Triangle',markerSize:'Small'});
 assert.deepEqual(next[0],{...mark,markerShape:'Triangle',markerSize:'Small'});
 assert.ok(next.slice(1).every((m,i)=>m===marks[i+1]));
 assert.deepEqual(countsFor(next,'a',0,2),countsFor(marks,'a',0,2));
 assert.equal(mark.markerShape,undefined);
});


test('sequence is per work item across sheets and unaffected by non-counter marks',()=>{
 const marks=[{id:'a1',item:'a',page:3,kind:'marker'},{id:'r',item:'a',kind:'rectangle'},{id:'b1',item:'b',kind:'marker'},{id:'a2',item:'a',page:1,kind:'marker'}];
 assert.deepEqual([...counterSequence(marks)],[['a1',1],['b1',1],['a2',2]]);
});

test('selecting and editing an existing counter preserves its coordinates and total',()=>{
 const mark={id:'one',item:'a',file:0,page:1,kind:'marker',points:[[.5,.25]],color:'#cd2739'};
 const rect={width:800,height:400,left:20,top:10};
 assert.equal(nearestCounter([mark],420,110,rect,counterSequence([mark])),'one');
 assert.equal(nearestCounter([mark],425,106,rect,counterSequence([mark])),'one');
 assert.equal(nearestCounter([mark],520,120,rect,counterSequence([mark])),undefined);
 const revised=editCounter([mark],'one',{markerShape:'Square',markerSize:'Large'},'#2164bd');
 assert.equal(revised[0].color,'#2164bd');
 assert.strictEqual(revised[0].points,mark.points);
 assert.deepEqual(countsFor(revised,'a',0,1),countsFor([mark],'a',0,1));
});

test('undo and redo restore state, while a new action clears redo',()=>{
 const initial=[],first=['first'],second=['first','second'];
 let h={past:[],marks:initial,future:[]};
 h=changeMarkHistory(h,'change',first);
 h=changeMarkHistory(h,'change',second);
 h=changeMarkHistory(h,'undo');assert.strictEqual(h.marks,first);
 h=changeMarkHistory(h,'undo');assert.strictEqual(h.marks,initial);
 h=changeMarkHistory(h,'redo');assert.strictEqual(h.marks,first);
 h=changeMarkHistory(h,'change',['third']);assert.deepEqual(h.future,[]);
});

test('a quick drawing item uses the work draft workflow and is not included or priced',()=>{
 const original={blankSlateVersion:1,entries:[{id:'e',items:[{id:'x',name:'Existing',qty:7}]}],rate:95,materialMarkup:25};
 const draft=createDrawingWorkDraft(original,'  Break-room receptacles  ','new');
 assert.deepEqual(draft.entries,original.entries);
 assert.equal(original.blankWorkDrafts,undefined);
 assert.equal(draft.blankWorkDrafts[0].item.name,'Break-room receptacles');
 assert.equal(draft.blankWorkDrafts[0].item.laborRateOverride,95);
 assert.equal(workItemsForDrawing(draft).at(-1).drawingDraft,true);
 const applied=applyDrawingCount(draft,'new',14);
 assert.equal(applied.blankWorkDrafts[0].item.qty,14);
 assert.equal(draft.blankWorkDrafts[0].item.qty,1);
 assert.throws(()=>createDrawingWorkDraft(original,'  ','new'));
});

test('multi-select toggles explicit counters and preserves selection on a blank additive click',()=>{
 assert.deepEqual(toggleCounterSelection(['a'],'b',true),['a','b']);
 assert.deepEqual(toggleCounterSelection(['a','b'],'a',true),['b']);
 assert.deepEqual(toggleCounterSelection(['a'],'',true),['a']);
 assert.deepEqual(toggleCounterSelection(['a'],'b',false),['b']);
 assert.deepEqual(toggleCounterSelection(['a'],'',false),[]);
});

test('bulk move and style only edit the selected counters without changing locations or totals carried',()=>{
 const a={id:'1',kind:'marker',file:0,page:2,item:'a',color:'#cd2739',points:[[.25,.75]]};
 const b={...a,id:'2',color:'#2164bd',points:[[.3,.65]],markerShape:'Square'};
 const other={...a,id:'3'},box={...a,id:'4',kind:'rectangle'};
 const next=updateSelectedCounters([a,b,other,box],['1','2','4'],{item:'b',markerSize:'Large'});
 assert.deepEqual(next.map(m=>m.item),['b','b','a','a']);
 assert.deepEqual(next.map(m=>m.color),[a.color,b.color,other.color,box.color]);
 assert.equal(next[1].markerShape,'Square');
 assert.strictEqual(next[0].points,a.points);
 assert.strictEqual(next[2],other);
 assert.strictEqual(next[3],box);
 assert.deepEqual(countsFor(next,'b',0,2),{total:2,page:2});
});

test('drawing panning accepts toolbar focus but preserves typing, form navigation, and IME',()=>{
 assert.deepEqual(navigationDelta({key:'d',target:{closest:(s)=>s.includes('button')?{}:null}}),[-42,0]);
 assert.equal(navigationDelta({key:'w',target:{closest:(s)=>s.includes('select')?{}:null}}),null);
 assert.equal(navigationDelta({key:'d',isComposing:true}),null);
});

test('linear takeoff applies only to LF work quantities and scales per-foot material once',async()=>{
 const {applyDrawingLength}=await import('./drawingCoverage.mjs');
 const {blankResourceMeasure}=await import('./blankSlate.mjs');
 const conduit={id:'conduit',qty:130,workQuantityUnit:'LF',lines:[{qty:1,hours:.05},{qty:3,hours:0},{qty:2,hours:0,fixed:true}]};
 const outlets={id:'outlets',qty:4,lines:[{qty:1,hours:.5,unit:'LF'}]};
 const document={entries:[{items:[conduit,outlets]}],blankWorkDrafts:[{isNew:true,item:{id:'draft',qty:1,workQuantityUnit:'LF'}}]};
 assert.throws(()=>applyDrawingLength(document,'outlets',120),/unit to LF/);
 assert.throws(()=>applyDrawingCount(document,'conduit',4),/linear takeoff/);
 assert.throws(()=>applyDrawingLength(document,'conduit',0),/valid run/);
 const changed=applyDrawingLength(document,'conduit',120.25);
 const item=changed.entries[0].items[0];
 assert.equal(conduit.qty,130);
 assert.equal(item.qty,120.25);
 assert.equal(changed.entries[0].items[1].qty,4);
 assert.deepEqual(item.lines.map(line=>blankResourceMeasure(line,item.qty).quantity),[120.25,360.75,2]);
 assert.equal(applyDrawingLength(document,'draft',50.5).blankWorkDrafts[0].item.qty,50.5);
 const withEdit={...document,blankWorkDrafts:[...document.blankWorkDrafts,{isNew:false,item:conduit}]};
 assert.throws(()=>applyDrawingLength(withEdit,'conduit',120),/Resume the draft/);
});
