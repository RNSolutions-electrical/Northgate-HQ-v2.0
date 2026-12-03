import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_DRAWING_COVERAGE_PREFS,drawingCoveragePreferencesKey,normalizeDrawingCoveragePreferences,readDrawingCoveragePreferences,writeDrawingCoveragePreferences} from './drawingCoveragePreferences.mjs';

test('drawing layout, wheel and fixed controls are independent preferences',()=>{
 assert.deepEqual(normalizeDrawingCoveragePreferences(),DEFAULT_DRAWING_COVERAGE_PREFS);
 assert.deepEqual(normalizeDrawingCoveragePreferences({showRibbon:false,rightClickWheel:true,keepToolsAbove:false,favorites:['count','count','fit','',null,'bad key']}),
  {...DEFAULT_DRAWING_COVERAGE_PREFS,showRibbon:false,rightClickWheel:true,keepToolsAbove:false,favorites:['count','fit']});
});

test('drawing preferences persist independently by user and never share a fallback key',()=>{
 const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
 const ryan=drawingCoveragePreferencesKey('user_ryan'),second=drawingCoveragePreferencesKey('user_second');
 assert.equal(writeDrawingCoveragePreferences(storage,ryan,{rightClickWheel:true,favorites:['count']}),true);
 assert.equal(readDrawingCoveragePreferences(storage,ryan).rightClickWheel,true);
 assert.deepEqual(readDrawingCoveragePreferences(storage,ryan).favorites,['count']);
 assert.equal(readDrawingCoveragePreferences(storage,second).rightClickWheel,false);
 assert.equal(writeDrawingCoveragePreferences(storage,drawingCoveragePreferencesKey(null),{rightClickWheel:true}),false);
 assert.equal(memory.size,1);
});

test('invalid or disabled browser storage does not take down Drawing Coverage',()=>{
 const blocked={getItem(){throw Error('closed');},setItem(){throw Error('closed');}};
 const key=drawingCoveragePreferencesKey('user_ryan');
 assert.equal(readDrawingCoveragePreferences(blocked,key).showRibbon,true);
 assert.equal(readDrawingCoveragePreferences({getItem:()=>'{invalid'},key).rightClickWheel,false);
 assert.equal(writeDrawingCoveragePreferences(blocked,key,{}),false);
});

test('default mark style uses supported drawing values only',()=>{
 const value=normalizeDrawingCoveragePreferences({defaultColor:'#2164bd',defaultCounterShape:'Diamond',defaultCounterSize:'Large'});
 assert.equal(value.defaultColor,'#2164bd');
 assert.equal(value.defaultCounterShape,'Diamond');
 assert.equal(value.defaultCounterSize,'Large');
 assert.deepEqual(normalizeDrawingCoveragePreferences({defaultColor:'lime',defaultCounterShape:'star',defaultCounterSize:'massive'}),DEFAULT_DRAWING_COVERAGE_PREFS);
});
