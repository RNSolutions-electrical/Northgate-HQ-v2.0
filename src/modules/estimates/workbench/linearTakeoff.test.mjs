import test from 'node:test';
import assert from 'node:assert/strict';
import {routeDistance,calibrateDistance,routeMeasurement,routeTotal,runStyle,takeoffTotals} from './linearTakeoff.mjs';
const dims={width:1000,height:500},cal=[[0,0],[.1,0]],path=[[0,0],[.1,0],[.1,.4]];
test('per-sheet calibration totals ordered route segments and accounts for aspect ratio',()=>{
 const scale=calibrateDistance(cal,dims,'10','ft');
 assert.equal(routeDistance(path,dims),300);
 assert.deepEqual(routeMeasurement({points:path,dims,scale}),{distance:30,unit:'ft',method:'calibrated',perPoint:.1});
 assert.throws(()=>calibrateDistance([[0,0],[0,0]],dims,10,'ft'),/distinct/);
});
test('override and mixed units remain separate from device counts; invalid values are rejected',()=>{
 assert.deepEqual(routeMeasurement({points:path,dims,manual:'7.25',unit:'m'}),{distance:7.25,unit:'m',method:'manual'});
 assert.throws(()=>routeMeasurement({points:path,dims}),/set a sheet scale/i);
 assert.throws(()=>routeMeasurement({points:path,dims,manual:'-1',unit:'ft'}),/positive/);
 const marks=[{kind:'linear',measurement:{unit:'m',distance:3.048}},{kind:'linear',measurement:{unit:'ft',distance:9}},{kind:'marker'}];
 assert.ok(Math.abs(routeTotal(marks,'ft')-19)<1e-8);
});
test('appearance independently controls pattern and weight, with safe defaults',()=>{
 assert.equal(runStyle({linePattern:'dashed',lineWeight:'heavy'}).width,7);
 assert.match(runStyle({linePattern:'dotted',lineWeight:'thin'}).dash,/^0.1 /);
 assert.deepEqual(runStyle({linePattern:'bad'}),runStyle({}));
});

test('sidebar separates devices and length by work item and totals this sheet vs the set',()=>{
 const m=(item,kind,file,page,measurement)=>({item,kind,file,page,measurement});
 const marks=[m('r','marker',0,1),m('r','marker',1,1),m('p','linear',0,1,{distance:10,unit:'ft'}),m('p','linear',0,2,{distance:5,unit:'ft'}),m('p','highlight',0,1)];
 assert.deepEqual(takeoffTotals(marks,[{id:'r',name:'Receptacles'},{id:'p',name:'Pipe'}],0,1),[
  {id:'p',title:'Pipe',sheetCount:0,count:0,sheetLength:10,length:15,runs:2},
  {id:'r',title:'Receptacles',sheetCount:1,count:2,sheetLength:0,length:0,runs:0}
 ]);
});

test('estimate footage sums across the drawing set by work item, converts meters and ignores devices', async()=>{
 const {linearQuantityByWorkItem}=await import('./linearTakeoff.mjs');
 const rows=[
  {kind:'linear',item:'conduit',file:0,page:1,measurement:{distance:90.25,unit:'ft'}},
  {kind:'linear',item:'conduit',file:1,page:2,measurement:{distance:9.0678,unit:'m'}},
  {kind:'marker',item:'conduit',file:0,page:1},
  {kind:'linear',item:'pipe',file:0,page:1,measurement:{distance:4.25,unit:'ft'}},
  {kind:'linear',item:'bad',file:0,page:1,measurement:{distance:-1,unit:'ft'}},
 ];
 assert.deepEqual({...linearQuantityByWorkItem(rows)},{conduit:120,pipe:4.25});
 rows[0].measurement.distance=95.753;
 assert.equal(linearQuantityByWorkItem(rows).conduit,125.503);
});
