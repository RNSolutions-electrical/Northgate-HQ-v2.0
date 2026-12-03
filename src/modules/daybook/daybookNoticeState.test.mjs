import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {doorNoticeStorageKey,readDoorNoticeSettings,nextDoorNotices} from './daybookNoticeState.mjs';
const id=n=>'10000000-0000-4000-9000-'+String(n).padStart(12,'0');
const request=(n,sec=1)=>({id:id(n),createdAt:'2026-12-03T20:00:0'+sec+'Z',title:'Not included in notification storage',beneficiary:'Private'});
test('initial poll has no backlog toast, new requests toast once, including tied creation times',()=>{
 const initial=nextDoorNotices([request(1)]);
 assert.equal(initial.count,0);
 const update=nextDoorNotices([request(2),request(1)],initial.cursor);
 assert.equal(update.count,1);
 assert.equal(nextDoorNotices([request(1),request(2)],update.cursor).count,0);
 const newer=nextDoorNotices([request(3,2)],update.cursor);
 assert.equal(newer.count,1);
 assert.equal(nextDoorNotices([request(2),request(1)],newer.cursor).count,0);
 assert.doesNotMatch(JSON.stringify(update),/title|beneficiary|Not included/);
});
test('older snapshots cannot rewind a cursor; malformed responses do not update it',()=>{
 const cursor=nextDoorNotices([request(1,4)]).cursor;
 assert.deepEqual(nextDoorNotices([],cursor),{count:0,cursor});
 assert.deepEqual(nextDoorNotices([request(2,2)],cursor),{count:0,cursor});
 assert.equal(nextDoorNotices([{id:'invalid',createdAt:'bad'}],cursor),null);
 assert.equal(nextDoorNotices(null,cursor),null);
});
test('preferences are off by default and scoped to the account',()=>{
 assert.notEqual(doorNoticeStorageKey('account A'),doorNoticeStorageKey('account B'));
 assert.deepEqual(readDoorNoticeSettings(null,'key'),{enabled:false,cursor:null});
 assert.deepEqual(readDoorNoticeSettings({getItem:()=>JSON.stringify({enabled:true,cursor:null})},'key'),{enabled:true,cursor:null});
});
test('the foreground notice uses the existing private requests RPC and stays off the lobby wall',()=>{
 const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
 const notices=read('./DaybookNotices.jsx'),app=read('../../App.jsx'),main=read('../../main.jsx');
 assert.match(notices,/!document.hidden&&document.hasFocus\(\)/);
 assert.match(notices,/bindTokenToActor\(getToken,actor,active\)/);
 assert.match(notices,/rpc\('get_daybook_door_requests',\{p_wall:false\}\)/);
 assert.match(notices,/navigator.locks.request\(key\+':notice'/);
 assert.match(notices,/daybookApp=1&doorRequests=1/);
 assert.doesNotMatch(notices,/\.title|\.beneficiary|new Notification\(/);
 assert.match(app,/<SignedIn>\s*<DaybookNotices>/);
 assert.doesNotMatch(main,/DaybookNotices/);
});
