import test from 'node:test';
import assert from 'node:assert/strict';
import {routeDistance,calibrateDistance,routeMeasurement,routeTotal,runStyle} from './linearTakeoff.mjs';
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
