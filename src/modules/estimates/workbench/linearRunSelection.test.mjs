import test from 'node:test';
import assert from 'node:assert/strict';
import {numberRuns,runChoices,linearQuantityByWorkItem,nearestRun,runMidpoint,translateRun,routeDistance} from './linearTakeoff.mjs';
const rect={left:100,top:80,width:600,height:300};
const run=(id,item,distance,extra={})=>({id,item,distance,kind:'linear',file:0,page:1,points:[[.1,.1],[.4,.1],[.4,.5]],measurement:{distance,unit:'ft',method:'manual'},...extra});
test('legacy runs are numbered across sheets and source items; saving, reassignment, and deletion preserve surviving numbers',()=>{
 const rows=numberRuns([run('a','conduit',30),{id:'x',kind:'marker'},run('b','conduit',50,{page:2}),run('c','power',20)]);
 assert.deepEqual(rows.map(m=>m.runNumber),[1,undefined,2,3]);
 const saved=JSON.parse(JSON.stringify(rows.slice(1).map(m=>m.id==='b'?{...m,item:'other'}:m)));
 assert.deepEqual(numberRuns(saved).map(m=>m.runNumber),[undefined,2,3]);
});
test('choose a run independent of target assembly without using source total',()=>{
 const marks=[run('a','conduit',30),run('b','conduit',15.24,{page:2,measurement:{distance:15.24,unit:'m',method:'manual'}})];
 const rows=runChoices(marks,[{name:'Electrical.pdf',sheets:[{number:'E101'},{number:'E102'}]}]);
 assert.deepEqual(rows.map(({id,item,number,feet,location})=>({id,item,number,feet,location})),[
  {id:'a',item:'conduit',number:1,feet:30,location:'Electrical.pdf / E101'},
  {id:'b',item:'conduit',number:2,feet:50,location:'Electrical.pdf / E102'}
 ]);
 assert.equal(linearQuantityByWorkItem(marks).conduit,80);
});
test('hit testing follows all line segments, works at zoom, and does not select distant clicks',()=>{
 const rows=[run('a','power',25)];
 assert.equal(nearestRun(rows,340,195,rect),'a');
 assert.equal(nearestRun(rows,340,440,{...rect,width:1200,height:800}),null);
 assert.equal(nearestRun(rows,580,440,{...rect,width:1200,height:800}),'a');
 assert.equal(nearestRun(rows,149,200,rect),null);
 assert.deepEqual(runMidpoint([[0,0],[.6,0],[.6,.8]],100,50),[.5,0]);
});
test('moving a run preserves its geometry and keeps every point on the sheet',()=>{
 const {points}=run('a','power',30);
 const translated=translateRun(points,[.95,.95]);
 assert.equal(Math.max(...translated.map(p=>p[0])),1);
 assert.equal(Math.max(...translated.map(p=>p[1])),1);
 assert.ok(Math.abs(routeDistance(points,rect)-routeDistance(translated,rect))<1e-8);
});
