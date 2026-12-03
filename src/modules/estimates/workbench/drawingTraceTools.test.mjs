import test from 'node:test';
import assert from 'node:assert/strict';
import {finishTracePoints,traceAnnotations,traceMeasurement,workItemCounterIds} from './drawingTraceTools.mjs';
test('work item selects only its device counters, across drawing files and sheets',()=>{
 const marks=[{id:'a',kind:'marker',item:'one',file:0,page:1},{id:'b',kind:'marker',item:'one',file:1,page:2},{id:'c',kind:'linear',item:'one'},{id:'d',kind:'marker',item:'two'}];
 assert.deepEqual(workItemCounterIds(marks,'one'),['a','b']);
 assert.deepEqual(workItemCounterIds(marks,''),[]);
});
test('a trace saves one run with both vertical distances included only when calibrated',()=>{
 const a=[{index:1,kind:'box'},{index:2,kind:'rise',feet:5},{index:3,kind:'drop',feet:7}];
 assert.equal(traceMeasurement({distance:20,unit:'ft',method:'calibrated'},a,4).distance,32);
 assert.equal(traceMeasurement({distance:20,unit:'m',method:'calibrated'},a,4).distance,23.6576);
 assert.equal(traceMeasurement({distance:20,unit:'ft',method:'manual'},a,4).distance,20);
 assert.deepEqual(traceAnnotations([...a,{index:4,kind:'box'},{index:0,kind:'rise',feet:-1},{index:2,kind:'box'}],4),a);
});
test('finish here appends one endpoint, without a duplicate or overflowing the existing limit',()=>{
 const pts=[[0,0],[.2,.3]];
 assert.equal(finishTracePoints(pts,[.2,.3]),pts);
 assert.deepEqual(finishTracePoints(pts,[.9,.9]),[...pts,[.9,.9]]);
 assert.throws(()=>finishTracePoints(Array.from({length:240},()=>[0,0]),[1,1]),/240/);
});
