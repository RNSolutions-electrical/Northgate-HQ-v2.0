import test from 'node:test';
import assert from 'node:assert/strict';
import {guidedQuestions,startGuidedEstimate} from './guidedEstimate.mjs';
import {guidedFlags,guidedReviewStatus} from './guidedReview.mjs';
const fixture=()=>({
 ...startGuidedEstimate({entries:[{section:'Floor 1',items:[{id:'rec',name:'Receptacles',qty:100,lines:[]}]}]}),
 guidedEstimate:{version:1,scope:[{label:'Floor 1',status:'included',wiring:'mc'}],answers:Object.fromEntries(guidedQuestions.map(q=>[q.id,{value:q.id==='q01'?'no':'yes'}]))}
});
const evt=(id,action,target,request_id='r1',value='',note='')=>({id,action,target,request_id,value,note});
test('manual and structured source flags block final readiness, not the draft',()=>{
 const doc=fixture();
 assert.equal(guidedFlags(doc)[0].id,'mc:floor 1');
 assert.match(guidedFlags(doc)[0].text,/100 receptacles/);
 const events=[evt(1,'clear','mc:floor 1'),evt(2,'clear','question:q01')];
 assert.equal(guidedReviewStatus(doc,events,'r1').ready,true);
 assert.equal(doc.guidedEstimate.answers.q01.value,'no');
 assert.equal(guidedReviewStatus(doc,events,'r2').ready,false);
 assert.equal(guidedReviewStatus(doc,events,'r2').history.length,2);
 doc.entries[0].items[0].lines.push({id:'mc',name:'12/2 MC cable',qty:15,internalReview:true});
 assert.deepEqual(guidedFlags(doc).map(f=>f.id),['resource:mc']);
});
test('unanswered, missing N/A reason, and answers made after clearance remain open',()=>{
 const doc=fixture();
 const events=[evt(1,'clear','mc:floor 1'),evt(2,'clear','question:q01'),evt(3,'answer','q01','r1','no')];
 assert.equal(guidedReviewStatus(doc,events,'r1').remainingQuestions.length,1);
 events.push(evt(4,'answer','q01','r1','na'));
 assert.equal(guidedReviewStatus(doc,events,'r1').remainingQuestions[0].state,'reason-required');
 events.push(evt(5,'answer','q01','r1','na','No lighting in scope'));
 assert.equal(guidedReviewStatus(doc,events,'r1').ready,true);
 doc.entries.push({section:'Roof',items:[{id:'disconnect',name:'Disconnect',qty:1}]});
 assert.equal(guidedReviewStatus(doc,events,'r1').ready,false);
 events.push(evt(6,'scope','roof','r1','included'));
 assert.equal(guidedReviewStatus(doc,events,'r1').ready,true);
});
