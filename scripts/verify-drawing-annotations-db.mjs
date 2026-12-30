import assert from 'node:assert/strict';
import {PGlite} from '../.temp/annotation-db/node_modules/@electric-sql/pglite/dist/index.js';
import {readFile} from 'node:fs/promises';
const db=new PGlite();
try{
await db.exec(`create schema auth; create function auth.jwt() returns jsonb language sql as $$ select '{"sub":"fixture"}'::jsonb $$;
create schema estimate_package_private; create function estimate_package_private.tool_enabled() returns boolean language sql as $$select true$$;
create function public.current_user_can_edit_division(text,text) returns boolean language sql as $$select true$$;
create table public.estimate_packages(id uuid primary key,estimate_id uuid,completed_at timestamptz,estimate_version int,files jsonb);
create table public.estimates(id uuid primary key,archived_at timestamptz,status text,version_number int,division text);
create table public.estimate_workbenches(estimate_id uuid,document jsonb);
create table public.estimate_drawing_coverage(package_id uuid primary key,revision integer,marks jsonb,updated_by text,updated_at timestamptz);
insert into public.estimates values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',null,'draft',1,'Electrical');
insert into public.estimate_packages values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',now(),1,'[{"sheets":[{}]}]');
insert into public.estimate_workbenches values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','{"entries":[{"items":[{"id":"real"}]}]}');`);
const base=await readFile('supabase/migrations/20261130225000_estimate_drawing_coverage.sql','utf8');
const start=base.indexOf('CREATE FUNCTION public.save_estimate_drawing_coverage');
const end=base.indexOf('REVOKE ALL ON FUNCTION public.save_estimate_drawing_coverage',start);
await db.exec(base.slice(start,end));
for(const name of ['20261201002500_estimate_drawing_counter_work_drafts.sql','20261201110500_estimate_linear_takeoff.sql'])await db.exec(await readFile('supabase/migrations/'+name,'utf8'));
const migration=await readFile('supabase/migrations/20261230173416_estimate_unassigned_drawing_annotations.sql','utf8');
await db.exec(migration);
const mark=(kind,item,points,id='11111111-1111-1111-1111-111111111111')=>({id,kind,item,points,file:0,page:1,color:'#cd2739'});
const save=(rev,marks)=>db.query("select public.save_estimate_drawing_coverage('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',$1,$2::jsonb) as rev",[rev,JSON.stringify(marks)]);
const highlight=mark('highlight','',[[.1,.2],[.3,.4]]);
const rect=mark('rectangle','',[[.1,.3],[.3,.6]],'22222222-2222-2222-2222-222222222222');
assert.equal((await save(0,[highlight,rect])).rows[0].rev,1);
assert.deepEqual((await db.query('select marks from public.estimate_drawing_coverage')).rows[0].marks,[highlight,rect]);
await assert.rejects(save(1,[mark('marker','',[[.1,.2]])]),/Invalid drawing mark/);
await assert.rejects(save(1,[mark('highlight','missing',[[.1,.2],[.3,.4]])]),/invalid page or work item/);
await assert.rejects(save(1,[mark('linear','',[[.1,.2],[.3,.4]])]),/Invalid drawing mark/);
await assert.rejects(save(1,[{...highlight,points:[[.1,.2],[2,.4]]}]),/Invalid drawing position/);
await assert.rejects(save(0,[highlight]),/Coverage changed/);
assert.equal((await save(1,[highlight,rect,mark('marker','real',[[.1,.2]],'33333333-3333-3333-3333-333333333333')])).rows[0].rev,2);
await db.exec("update public.estimates set status='approved'");
await assert.rejects(save(2,[]),/Estimate is not editable/);
console.log('PASS database migration on isolated PostgreSQL: free highlights/boxes persisted, item validation, bounds, revision lock, and approved-estimate protection retained.');
}finally{await db.close();}

