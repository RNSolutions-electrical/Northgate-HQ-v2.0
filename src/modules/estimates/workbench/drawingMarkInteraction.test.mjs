import test from 'node:test';
import assert from 'node:assert/strict';
import {markAtDrawingPoint,shouldPanDrawGesture} from './drawingMarkInteraction.mjs';

const sheet={left:100,top:80,width:1000,height:500};
const line={id:'first-run',kind:'linear',points:[[.20,.1],[.7,.1]],runNumber:1};
const marker={id:'first-counter',kind:'marker',points:[[.3,.1]],markerSize:'Medium'};
const seq=new Map([[marker.id,7]]);

test('count click tolerates eleven CSS pixels of travel without affecting the threshold for other modes',()=>{
 for(const travel of [0,6,7,10,11])assert.equal(shouldPanDrawGesture('count',travel),false);
 assert.equal(shouldPanDrawGesture('count',11.1),true);
 assert.equal(shouldPanDrawGesture('select',6.1),true);
});

test('right-click context targets the counter over a coincident run, or the hit run on its own',()=>{
 assert.equal(markAtDrawingPoint([line,marker],400,130,sheet,seq),marker.id);
 assert.equal(markAtDrawingPoint([line,marker],650,130,sheet,seq),line.id);
 assert.equal(markAtDrawingPoint([line,marker],800,200,sheet,seq),null);
 assert.equal(markAtDrawingPoint([line],400,130,sheet,seq),line.id);
});

test('the same selection tool hits a highlight stroke or the interior of a coverage box',()=>{
 const highlight={kind:'highlight',id:'highlight',points:[[.3,.4],[.45,.6],[.6,.6]]};
 const box={kind:'rectangle',id:'box',points:[[.9,.5],[.7,.4]]};
 assert.equal(markAtDrawingPoint([line,marker,highlight,box],600,382,sheet,seq),'highlight');
 assert.equal(markAtDrawingPoint([line,marker,highlight,box],890,305,sheet,seq),'box');
 assert.equal(markAtDrawingPoint([highlight,box],600,320,sheet,seq),null);
});
