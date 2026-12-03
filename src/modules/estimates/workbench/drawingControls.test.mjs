import test from 'node:test';
import assert from 'node:assert/strict';
import {drawingKeyboardDelta,drawingWheelLayout} from './drawingControls.mjs';
import {navigationDelta} from './drawingCoverage.mjs';

test('the full page and its legacy dialog pan, but not behind another modal or while typing',()=>{
 const body={},workspace={contains:node=>node!==outside},outside={},input={closest:s=>s.startsWith('input')?input:null},dialog={open:true};
 const owner={activeElement:body,body,querySelector:()=>null};
 const pane={ownerDocument:owner,isConnected:true,closest:s=>s==='dialog'?null:workspace};
 const key={key:'w',target:body};
 assert.deepEqual(drawingKeyboardDelta(key,pane,navigationDelta),[0,42]);
 owner.activeElement=input;
 assert.equal(drawingKeyboardDelta({...key,target:input},pane,navigationDelta),null);
 owner.activeElement=outside;
 assert.equal(drawingKeyboardDelta(key,pane,navigationDelta),null);
 owner.activeElement=body;
 owner.querySelector=()=>dialog;
 assert.equal(drawingKeyboardDelta(key,pane,navigationDelta),null);
 pane.closest=s=>s==='dialog'?dialog:workspace;
 assert.deepEqual(drawingKeyboardDelta(key,pane,navigationDelta),[0,42]);
 dialog.open=false;
 assert.equal(drawingKeyboardDelta(key,pane,navigationDelta),null);
});

test('wheel buttons and close never overlap, including at viewport corners',()=>{
 for(const count of [2,4,5,6,7,8])for(const [x,y] of [[0,0],[600,0],[0,300],[600,300],[300,150]]){
  const a=drawingWheelLayout({width:600,height:300,x,y,count});
  assert.equal(a.compact,false);
  assert.ok(a.left>=6&&a.top>=6&&a.left+a.width<=594&&a.top+a.height<=294);
  const rects=[...a.positions.map(p=>({...p,w:112,h:38})),{left:a.width/2-17,top:a.height/2-17,w:34,h:34}];
  rects.forEach((p,i)=>rects.slice(i+1).forEach(q=>assert.ok(p.left+p.w<=q.left||q.left+q.w<=p.left||p.top+p.h<=q.top||q.top+q.h<=p.top)));
 }
 const small=drawingWheelLayout({width:240,height:112,x:237,y:111,count:6});
 assert.equal(small.compact,true);
 assert.ok(small.left+small.width<=234&&small.top+small.height<=106);
});
