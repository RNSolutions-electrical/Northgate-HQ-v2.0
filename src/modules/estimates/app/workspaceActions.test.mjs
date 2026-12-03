import test from 'node:test';
import assert from 'node:assert/strict';
import {connectWorkspaceActions} from './workspaceActions.mjs';
const peer=(key,views)=>connectWorkspaceActions({key,getViews:()=>views,discoveryMs:35,timeoutMs:100});
const fixture=(role,log,overrides={})=>({
 async save(){log.push('save '+role);return 'Saved.';},
 refreshBlocker(){return '';},
 refresh(){log.push('refresh '+role);},
 ...overrides
});
test('Save affects only this screen; Save All from Counter saves each open view in order and isolates other estimates',async()=>{
 const key=crypto.randomUUID(),log=[];
 const estimate=peer(key,{Estimate:fixture('Estimate',log)}),beta=peer(key,{Beta:fixture('Beta',log)}),counter=peer(key,{Counter:fixture('Counter',log)}),other=peer(key+'other',{Estimate:fixture('Other',log)});
 try{
  assert.equal((await counter.run('Counter','save')).ok,true);
  assert.deepEqual(log,['save Counter']);log.length=0;
  assert.equal((await counter.run('Counter','save',true)).ok,true);
  assert.deepEqual(log,['save Estimate','save Beta','save Counter']);
 }finally{for(const p of [estimate,beta,counter,other])p.close();}
});
test('Save All reports partial failures and closed windows without falsely claiming success',async()=>{
 const key=crypto.randomUUID(),log=[];
 const estimate=peer(key,{Estimate:fixture('Estimate',log)}),beta=peer(key,{Beta:fixture('Beta',log,{save(){throw Error('Storage full.');}})});
 try{
  const result=await estimate.run('Estimate','save',true);
  assert.equal(result.ok,false);assert.match(result.message,/Storage full/);assert.match(result.message,/Not open: Counter/);
  assert.deepEqual(log,['save Estimate']);
 }finally{estimate.close();beta.close();}
});
test('Refresh All is blocked by one dirty view, Refresh touches only current clean window, clean Refresh All reloads each tab once',async()=>{
 const key=crypto.randomUUID(),log=[];
 let dirty=true;const left=peer(key,{Estimate:fixture('Estimate',log),Beta:fixture('Beta',log)}),right=peer(key,{Counter:fixture('Counter',log,{refreshBlocker:()=>dirty?'Save marks first.':''})});
 try{
  assert.equal((await left.run('Estimate','refresh',true)).ok,false);assert.deepEqual(log,[]);
  assert.equal((await left.run('Estimate','refresh')).ok,true);assert.deepEqual(log,['refresh Estimate']);log.length=0;
  dirty=false;
  assert.equal((await right.run('Counter','refresh',true)).ok,true);
  assert.deepEqual(log,['refresh Estimate','refresh Counter']);
 }finally{left.close();right.close();}
});
test('Refresh in a shared tab also checks its in-progress inline Beta',async()=>{
 const key=crypto.randomUUID(),log=[];
 const p=peer(key,{Estimate:fixture('Estimate',log),Beta:fixture('Beta',log,{refreshBlocker:()=> 'Finish Beta form.'})});
 try{
  const result=await p.run('Estimate','refresh');
  assert.equal(result.ok,false);assert.match(result.message,/Beta: Finish Beta form/);assert.deepEqual(log,[]);
 }finally{p.close();}
});
