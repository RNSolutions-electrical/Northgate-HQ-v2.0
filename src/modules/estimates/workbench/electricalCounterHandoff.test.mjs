import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chooseCounterPackage,listenForCounter,requestCounter} from './electricalCounterHandoff.mjs';

test('one saved package with drawings may be opened; no default for multiple',()=>{
 const first={id:'one',files:[{sheets:[{}]}]},second={id:'two',files:[{sheets:[{}]}]};
 assert.equal(chooseCounterPackage([{id:'empty',files:[]},first]),first);
 assert.equal(chooseCounterPackage([first,second]),null);
 assert.equal(chooseCounterPackage([]),null);
});

test('same actor/estimate receiver accepts one handoff and sends a readiness acknowledgment',async()=>{
 const key='same-'+crypto.randomUUID(),notes=[];
 const stop=listenForCounter(key,request=>{
  request.reply('opening','Opening');
  request.reply('ready','Counter ready');
 });
 try{
  assert.deepEqual(await requestCounter(key,{onUpdate:value=>notes.push(value)}),{level:'ready',message:'Counter ready'});
  assert.deepEqual(notes,['Opening']);
 }finally{stop();}
});

test('tabs signed into another actor or estimate do not receive handoff',async()=>{
 const id=crypto.randomUUID();let activated=0;
 const stops=['a:e1','b:e2'].map(scope=>listenForCounter(scope+id,()=>{activated++;}));
 try{
  const result=await requestCounter('a:e2'+id);
  assert.equal(result.level,'fallback');assert.equal(activated,0);
  assert.match(result.message,/same estimate/);
 }finally{stops.forEach(stop=>stop());}
});

test('multiple matching original tabs require manual choice; neither gets activation',async()=>{
 const key='multi:'+crypto.randomUUID();let activated=0;
 const stops=[1,2].map(()=>listenForCounter(key,()=>{activated++;}));
 try{
  const reply=await requestCounter(key);
  assert.equal(reply.level,'fallback');assert.match(reply.message,/More than one/);assert.equal(activated,0);
 }finally{stops.forEach(stop=>stop());}
});

test('canceled Beta request does not activate the drawing',async()=>{
 const key=crypto.randomUUID(),controller=new AbortController();let activated=0;
 const stop=listenForCounter(key,()=>{activated++;});
 try{
  const pending=requestCounter(key,{signal:controller.signal});controller.abort();
  assert.equal((await pending).level,'canceled');assert.equal(activated,0);
 }finally{stop();}
});

test('Count uses standard drawing coverage without creating marks or applying estimate quantities',()=>{
 const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
 const beta=read('ElectricalBeta.jsx'),route=read('WorkbenchRoute.jsx'),pkg=read('EstimatePackageDialog.jsx'),drawing=read('EstimateDrawingCoverage.jsx');
 assert.match(beta,/onClick=\{countDrawing\} disabled=\{counterBusy\}>Count/);
 assert.doesNotMatch(beta,/countMode=\{counting\}/);
 assert.match(route,/if\(detachedBeta\|\|!counterBusKey\|\|\(inApp&&!deskReady\)\)return;\s*return listenForCounter/);
 assert.match(pkg,/<EstimateDrawingCoverage[^\n]+preferCount=\{preferCount\}/);
 const effect=drawing.slice(drawing.indexOf('const handledCounter='),drawing.indexOf('const counts='));
 assert.match(effect,/setMode\('count'\)/);
 assert.match(effect,/path.length\|\|\w+(?:\|\|\w+)*\|\|calibrating|path.length\|\|calibrating/);
 assert.doesNotMatch(effect,/setFile|setPage|setHistory|save\(|applyTotals|onCreateWorkItem\s*\(/);
});
