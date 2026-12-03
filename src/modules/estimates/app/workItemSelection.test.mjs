import test from 'node:test';
import assert from 'node:assert/strict';
import {readWorkItemSelection,selectionForRole,workItemSelectionKey} from './workItemSelection.mjs';
test('selected work has stable identity and repeated selections have separate event tokens',()=>{
 const item=crypto.randomUUID(),windowId=crypto.randomUUID();
 const a=readWorkItemSelection({id:item,windowId,token:crypto.randomUUID(),role:'Beta'});
 const b=readWorkItemSelection({...a,token:crypto.randomUUID()});
 assert.equal(a.id,b.id);assert.notEqual(a.token,b.token);
 assert.equal(readWorkItemSelection({...a,role:'Other'}),null);
 assert.equal(readWorkItemSelection({...a,id:'not-a-shared-id'}),null);
 assert.notEqual(workItemSelectionKey('actor:estimate1'),workItemSelectionKey('actor:estimate2'));
});
test('ignore your own originating screen but follow other screens, including alongside you in the same tab',()=>{
 const event={id:crypto.randomUUID(),windowId:crypto.randomUUID(),token:crypto.randomUUID(),role:'Estimate'};
 assert.equal(selectionForRole(event,'Estimate',event.windowId),null);
 assert.equal(selectionForRole(event,'Beta',event.windowId),event);
 assert.equal(selectionForRole(event,'Estimate',crypto.randomUUID()),event);
});
