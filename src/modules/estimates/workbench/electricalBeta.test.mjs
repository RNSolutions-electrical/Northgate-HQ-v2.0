import test from 'node:test';
import assert from 'node:assert/strict';
import {basicEmtSuggestion,canMoveGroup,carrySheetCount,csvRequests,groupLabel,isBetaEnabled,newRun,newWorkspace,pilotStandard,polylineFeet,quoteReview,runReview,searchMaterials,stepTimer} from './electricalBeta.mjs';
import {buildRehearsalDraft} from './electricalRehearsal.mjs';
import {blankDocument,blankEstimateSummary} from './blankSlate.mjs';
test('beta isolated to staging and flag off takes precedence',()=>{
 assert.equal(isBetaEnabled('production','on'),false);
 assert.equal(isBetaEnabled('staging','off'),false);
 assert.equal(isBetaEnabled('staging',undefined),true);
 assert.deepEqual(newWorkspace().runs,[]);
});
test('R5 style turns are measured as one route and missing calibration is rejected',()=>{
 const points=[{x:0,y:0},{x:4,y:0},{x:4,y:3}];
 assert.equal(polylineFeet(points,points.slice(0,2),20),35);
 assert.equal(polylineFeet(points,[points[0],points[0]],20),null);
});
test('LF quantities scale only LF rows. Unknown and valid zero remain distinct.',()=>{
 const run={...newRun('H1'),name:'Home Run 1',start:'Panel A',end:'Junction Box 1',feet:'50',lines:[
  {qty:'3',basis:'LF',price:'0.44',hours:'0.002'},
  {qty:'2',basis:'Fixed',price:'1.5',hours:'0'},
  {qty:'1',basis:'Fixed',price:'',hours:''}]};
 const r=runReview(run);assert.deepEqual(r.rows.map(x=>x.quantity),[150,2,1]);assert.deepEqual(r.rows.map(x=>x.material),[66,3,null]);
 assert.deepEqual(r.rows.map(x=>x.laborHours),[.3,0,null]);assert.equal(r.unpriced,1);assert.equal(r.unlabored,1);
 assert.equal(runReview({...run,feet:''}).rows[0].material,null);
});
test('quote intake permits unit and carried package quotes but blocks overlapping charge',()=>{
 const quotes=[{id:1,mode:'Package',scope:'fixture L1, fixture L2',amount:'750'},
 {id:2,mode:'Reference',scope:'Fixture L1',amount:'111'},
 {id:3,mode:'Unit',scope:'panel A',amount:'46',qty:'2'}];
 assert.deepEqual(quoteReview(quotes),{errors:[],carried:842});
 const duplicate=quoteReview([...quotes,{id:4,mode:'Unit',scope:' FIXTURE L1 ',amount:50,qty:2}]);
 assert.equal(duplicate.carried,null);assert.deepEqual(duplicate.errors,['Duplicate price coverage: fixture l1.']);
});
test('catalog classifications include agreed source codes without replacing staging records',()=>{
 for(const code of ['COND-PVC-SCHEDULE-40-050','FIT-EMT-RAINTIGHT-COMPRESSION-CONNECTOR-100','COND-LFNMC-250','BODY-RMCIMC-THREADED-LR-200','CBL-COMMERCIAL-CABLE-10-3-MC-CABLE-ALUMINUM-ARMOR','FUSE-CLASS-J-10A','GRD-INTERSYSTEM-BONDING-BRIDGE-NA'])assert.ok(pilotStandard({material_code:code}),code);
 for(const code of ['COND-PVC-SCHEDULE-80-050','FIT-EMT-RAINTIGHT-COMPRESSION-CONNECTOR-400','COND-IMC-050','BODY-RMCIMC-THREADED-T-200','CBL-COMMERCIAL-CABLE-10-3-MC-CABLE-JACKETED','DISC-FUSIBLE-DISCONNECT-NEMA-3R-600A'])assert.ok(!pilotStandard({material_code:code}),code);
 const r=[{id:'full',material_code:'COND-IMC-050',name:'IMC conduit'},{id:'std',material_code:'CBL-COMMERCIAL-CABLE-10-3-MC-CABLE-ALUMINUM-ARMOR',name:'10-3 MC cable'}];
 assert.deepEqual(searchMaterials(r,'MC',false).map(x=>x.id),['std','full']);
 assert.deepEqual(searchMaterials(r,'MC',true).map(x=>x.id),['std']);
});
test('timer start stays single, pause does not count waiting, and resume adds new time',()=>{
 const blank={started:null,ms:0},start=stepTimer(blank,true,1000);
 assert.deepEqual(stepTimer(start,true,2000),start);
 const paused=stepTimer(start,false,2500);
 assert.deepEqual(paused,{started:null,ms:1500});
 assert.deepEqual(stepTimer(stepTimer(paused,true,10000),false,12000),{started:null,ms:3500});
});
test('organization permits arbitrary nested paths but rejects a cycle',()=>{
 const groups=[{id:'a',name:'Area'},{id:'b',name:'Room',parentId:'a'},{id:'c',name:'Branch',parentId:'b'}];
 assert.equal(groupLabel('c',groups),'Area / Room / Branch');
 assert.equal(canMoveGroup('a','c',groups),false);assert.equal(canMoveGroup('b','',groups),true);
});
test('EMT recipes use staging IDs only and keep fitting quantities fixed',()=>{
 const catalogue=[{id:'spare',material_code:'COND-EMT-075',unit:'STICK'},{id:'fit',material_code:'FIT-EMT-COMPRESSION-CONNECTOR-075',unit:'EA'},{id:'wrong',material_code:'FIT-EMT-COMPRESSION-CONNECTOR-050',unit:'EA'}];
 const plan=basicEmtSuggestion(catalogue,'3/4','COMPRESSION');
 assert.deepEqual(plan.entries.map(x=>[x.material.id,x.basis,x.qty]),[['spare','LF',.1],['fit','Fixed',2]]);
 assert.equal(plan.issues.length,0);assert.equal(basicEmtSuggestion(catalogue,'1','COMPRESSION').issues.length,2);
});
test('re-counting the same sheet replaces rather than doubles it and other sheets remain',()=>{
 const evidence=(page,n)=>({file:'approved.pdf',page,points:Array.from({length:n},(_,i)=>({x:i,y:i}))});
 let item=carrySheetCount({...newRun('A','device'),lines:[{qty:2,basis:'Count',unit:'EA',price:3,hours:.2}]},evidence(1,6));
 item=carrySheetCount(item,evidence(2,3));item=carrySheetCount(item,evidence(1,7));
 assert.equal(item.count,10);assert.equal(item.countSheets.length,2);assert.equal(runReview(item).rows[0].quantity,20);
});
test('staging copy is a new draft; tagged priced scope is carried once and hours remain',()=>{
 const initial=blankDocument('Eagle Ridge staging rehearsal');
 const run={...newRun('R1'),name:'R1',start:'Panel A',end:'JB1',feet:'20',lines:[
  {id:'1',name:'Conduit',unit:'LF',qty:'1',basis:'LF',price:'2',hours:'.04',scope:'conduit'},
  {id:'2',name:'Connector',unit:'EA',qty:'2',basis:'Fixed',price:'',hours:'',scope:''}]};
 const quotes=[{id:'Q1',vendor:'Vendor',ref:'123',mode:'Package',scope:'Conduit',amount:'200'},{id:'Q2',mode:'Reference',scope:'Conduit',amount:'25'}];
 let seq=0;const uuid=()=>String(++seq);
 const output=buildRehearsalDraft(initial,{runs:[run],boxes:[{name:'JB1',slack:true,splices:false}],quotes},uuid);
 assert.deepEqual(initial.entries,[]);assert.equal(initial.blankWorkDrafts,undefined);assert.deepEqual(output.entries,[]);
 assert.equal(output.blankWorkDrafts.length,4);const [hr,box,packageQuote,reference]=output.blankWorkDrafts.map(d=>d.item);
 assert.equal(hr.lines[0].price,0);assert.equal(hr.lines[0].hours,'.04');assert.equal(hr.lines[0].qty,20);
 assert.equal(hr.lines[1].price,null);assert.equal(hr.lines[1].hours,null);
 assert.equal(box.internalReview,true);assert.equal(packageQuote.blankQuotes[0].mode,'add');assert.equal(reference.blankQuotes[0].mode,'reference');
 assert.equal(blankEstimateSummary([],output).price,0);
 assert.throws(()=>buildRehearsalDraft(output,{runs:[run]},uuid),/new empty/);
});
test('export for pricing carries stable IDs, prevents formula text, and does not expose internal rates',()=>{
 const q=csvRequests({runs:[{...newRun('R1'),name:'=work',feet:'15',lines:[{id:'abc',name:'Conduit',scope:'tag',qty:'2',basis:'LF',price:450,unit:'LF'}]}]});
 assert.match(q,/"abc","'=work","tag","Conduit","","30","LF",""/);assert.doesNotMatch(q,/450/);
});
