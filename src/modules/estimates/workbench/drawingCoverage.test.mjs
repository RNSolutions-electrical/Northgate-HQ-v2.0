import test from 'node:test';
import assert from 'node:assert/strict';
import {counterStyle,restyleSheetCounters,COUNTER_SIZES,normalizedPoint,drawingCountCsv,pointerIntent,navigationDelta,countsFor,applyDrawingCount,originalFromArchive} from './drawingCoverage.mjs';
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
