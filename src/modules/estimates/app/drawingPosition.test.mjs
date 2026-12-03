import test from 'node:test';
import assert from 'node:assert/strict';
import {drawingPositionKey,drawingStartPage,readDrawingPosition,recordDrawingPosition} from './drawingPosition.mjs';
const files=[{sheets:[{},{}]},{sheets:[{},{},{}]}];
test('restore the actual file and page, safely fall back if it no longer exists',()=>{
 assert.deepEqual(drawingStartPage(files,{file:1,page:3}),{file:1,page:3});
 assert.deepEqual(drawingStartPage(files,{file:1,page:15}),{file:1,page:1});
 assert.deepEqual(drawingStartPage(files,{file:9,page:8}),{file:0,page:1});
 assert.deepEqual(drawingStartPage(files,null),{file:0,page:1});
});
test('remember tab-local coverage position, but explicit Close keeps the viewer closed after refresh',()=>{
 const values=new Map(),store={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const desk=drawingPositionKey('actor:estimate',true),inline=drawingPositionKey('actor:estimate',false);
 recordDrawingPosition(store,inline,{packageId:'pkg1',file:1,page:3,item:'item',mode:'count'});
 assert.equal(readDrawingPosition(store,inline).open,true);
 assert.equal(readDrawingPosition(store,desk),null);
 recordDrawingPosition(store,inline,null);
 assert.deepEqual(readDrawingPosition(store,inline),{packageId:'pkg1',file:1,page:3,item:'item',mode:'count',open:false});
 assert.equal(readDrawingPosition(store,drawingPositionKey('actor:another-estimate',false)),null);
});
