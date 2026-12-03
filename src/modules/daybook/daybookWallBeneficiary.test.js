import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const planner=readFileSync(new URL('./daybook-source.html',import.meta.url),'utf8');
const wall=readFileSync(new URL('./DaybookWall.jsx',import.meta.url),'utf8');
const sql=readFileSync(new URL('../../../supabase/migrations/20261203114500_daybook_wall_beneficiary.sql',import.meta.url),'utf8');
const editor=planner.slice(planner.indexOf('function wallTaskFields('),planner.indexOf('function upsert('));
function save(input){
 let saved,error;
 const commit=new Function('hqWallEnabled','FormData','toast','upsert','closeModal','save',editor+'; return commitEvent;')(
  true, class { constructor(input){return new Map(Object.entries(input));} },
  message=>{error=message;}, (_,row)=>{saved=row;},()=>{},()=>{},
 );
 commit({preventDefault(){},target:{title:'Private title',start:'2026-12-03',end:'2026-12-03',calendar:'personal',kind:'task',wallTitle:'Public title',wallShow:'on',wallLane:'request',wallOwner:'Dave',...input}},'test-id');
 return {saved,error};
}
test('wall recipient is optional, distinct from the owner, and bounded',()=>{
 const {saved}=save({wallBeneficiary:'  Trail Town\nFront Desk  '});
 assert.equal(saved.wall.owner,'Dave');
 assert.equal(saved.wall.beneficiary,'Trail Town Front Desk');
 assert.equal(saved.wallBeneficiary,undefined);
 assert.equal(save({wallBeneficiary:'A'.repeat(90)}).saved.wall.beneficiary.length,60);
 assert.equal(save({wallBeneficiary:'  '}).saved.wall.beneficiary,'');
 assert.match(wall,/card\.owner\?'Owner: '\+card\.owner/);
 assert.match(wall,/card\.beneficiary&&'For: '\+card\.beneficiary/);
});
test('recipient does not publish an unapproved or shared task',()=>{
 const result=save({calendar:'northgate',wallBeneficiary:'Visible name'});
 assert.equal(result.saved,undefined);
 assert.match(result.error,/own calendars/);
 const commitWithoutOptIn=editor.replace("f.has('wallShow')","false");
 let saved;
 const commit=new Function('hqWallEnabled','FormData','toast','upsert','closeModal','save',commitWithoutOptIn+'; return commitEvent;')(
  true,class {constructor(input){return new Map(Object.entries(input));}},()=>{},(_,row)=>{saved=row;},()=>{},()=>{},
 );
 commit({preventDefault(){},target:{title:'Private',start:'2026-12-03',end:'2026-12-03',calendar:'personal',kind:'task',wallBeneficiary:'Not approved'}},'test-id');
 assert.equal(saved.wall,undefined);
 assert.equal(saved.wallBeneficiary,undefined);
});
test('server allowlists only a plain bounded recipient and retains task/access filters',()=>{
 assert.match(sql,/'beneficiary', card\.beneficiary/);
 assert.match(sql,/jsonb_typeof\(e\.value->'wall'->'beneficiary'\)='string'/);
 assert.match(sql,/nullif\(left\(btrim\(regexp_replace[^\n]+,60\),''\) END AS beneficiary/);
 assert.match(sql,/daybook_private\.allowed\(\)/);
 assert.match(sql,/d\.scope='personal' AND d\.owner_id=auth\.jwt\(\)->>'sub'/);
 assert.match(sql,/e\.value->>'calendar' <> 'northgate'/);
 assert.match(sql,/e\.value->'wall'->'show'='true'::jsonb/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.get_daybook_wall_view\(\) FROM PUBLIC, anon/);
});
