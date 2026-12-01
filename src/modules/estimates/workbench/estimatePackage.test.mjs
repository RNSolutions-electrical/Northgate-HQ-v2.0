import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,degrees} from 'pdf-lib';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {buildEstimatePackage,includeEstimateReports,drawingName,inspectDrawing,sheetSuggestion,stampDrawing,zipFiles} from './estimatePackage.mjs';
async function fixture(){
 const doc=await PDFDocument.create();
 for(const angle of [0,90,180,270]){
  const page=doc.addPage([720,540]);page.setCropBox(12,15,680,510);
  page.setRotation(degrees(angle));page.drawText('UNTOUCHED SOURCE '+angle,{x:50,y:150});
 }
 return doc.save();
}
function entries(buffer){
 const map=new Map(),view=new DataView(buffer),a=new Uint8Array(buffer);
 for(let off=0;view.getUint32(off,true)===0x04034b50;){
  const len=view.getUint16(off+26,true),size=view.getUint32(off+18,true),data=off+30+len;
  map.set(new TextDecoder().decode(a.slice(off+30,data)),a.slice(data,data+size));off=data+size;
 }
 return map;
}
test('works with four rotations, leaves source dimensions intact, and puts stamp below visible artwork',async()=>{
 const bytes=await fixture(),original=bytes.slice();
 const staged=await inspectDrawing(new File([bytes],'Eagle Ridge.pdf'),null);
 staged.sheets[0]={number:'E700',title:'Power riser'};
 const stamped=await stampDrawing(staged,'2026-11-30');
 assert.deepEqual(bytes,original);
 const opening=getDocument({data:stamped.slice(),isEvalSupported:false});
 const ref=getDocument({data:bytes.slice(),isEvalSupported:false});
 const pdf=await opening.promise,source=await ref.promise;
 for(let i=1;i<=4;i++){
  const page=await pdf.getPage(i),before=await source.getPage(i),view=page.getViewport({scale:1}),orig=before.getViewport({scale:1});
  assert.equal(view.width,orig.width);assert.equal(view.height,orig.height+34);
  const result=(await page.getTextContent()).items.filter(x=>x.str);
  assert.equal(result.length,3);
  assert.equal(result[0].str,(await before.getTextContent()).items[0].str);
  assert.equal(result[1].str,'Basis of Estimate | Packaged 2026-11-30 | Page '+i+' of 4');
  assert.match(result[2].str,/^Eagle Ridge.pdf/);if(i===1)assert.match(result[2].str,/E700 - Power riser/);
  for(const line of result.slice(1)){
   const [x,y]=view.convertToViewportPoint(line.transform[4],line.transform[5]);
   assert.ok(x>0&&x<view.width);assert.ok(y>view.height-34&&y<view.height);
  }
 }
 await opening.destroy();await ref.destroy();
});
test('customer and internal archives have distinct allowlists and originals remain byte-exact',async()=>{
 const original=await fixture(),proposal=Uint8Array.of(8),breakdown=Uint8Array.of(17);
 const drawing=await inspectDrawing(new File([original],'April.pdf'),null);
 const {internal,customer,manifest}=await buildEstimatePackage({drawings:[{...drawing,sourceDocumentId:'job-doc'}],date:'2026-11-30',estimateId:'test',version:2,saveRevision:7,proposal,breakdown});
 const ext=entries(await customer.arrayBuffer()),inside=entries(await internal.arrayBuffer());
 assert.deepEqual([...ext.keys()],['Proposal.pdf','Stamped drawings/01 - April.pdf']);
 assert.deepEqual(inside.get('Original drawings/01 - April.pdf'),original);
 assert.deepEqual(inside.get('Internal breakdown.pdf'),breakdown);
 assert.deepEqual(ext.get('Stamped drawings/01 - April.pdf'),inside.get('Stamped drawings/01 - April.pdf'));
 const json=JSON.parse(new TextDecoder().decode(inside.get('Drawing basis manifest.json')));
 assert.equal(json.savedRevision,7);assert.equal(json.estimateVersion,2);
 assert.equal(manifest[0].sourceDocumentId,'job-doc');assert.match(manifest[0].originalSha256,/^[a-f0-9]{64}$/);
});
test('does not infer ambiguous title blocks or permit archive traversal',async()=>{
 const v={width:100,height:100,convertToViewportPoint:(x,y)=>[x,y]},at=(str,y)=>({str,transform:[0,0,0,0,93,y]});
 assert.deepEqual(sheetSuggestion([at('SHEET TITLE:',77),at('POWER RISER',81),at('DIAGRAM',84),at('SHEET NUMBER:',90),at('E700',94)],v),{number:'E700',title:'POWER RISER DIAGRAM'});
 assert.deepEqual(sheetSuggestion([at('E500',88),at('E700',94)],v),{number:'',title:''});
 assert.equal(drawingName('../public.pdf'),'public.pdf');
 assert.throws(()=>zipFiles([{name:'../private',bytes:new Uint8Array()}]),/package path/);
 await assert.rejects(inspectDrawing(new File(['oops'],'bad.pdf'),null),/valid PDF/);
});

test('empty Default estimates and unincluded drafts can save a drawing basis without estimate PDFs',async()=>{
 const document={blankSlateVersion:1,entries:[{items:[]}],blankWorkDrafts:[{item:{name:'For takeoff'}}]};
 assert.equal(includeEstimateReports(document),false);
 assert.equal(includeEstimateReports({...document,entries:[{items:[{}]}]}),true);
 assert.equal(includeEstimateReports(document,true),true);
 const original=await fixture(),drawing=await inspectDrawing(new File([original],'Start.pdf'),null);
 const opts={drawings:[drawing],date:'2026-11-30',estimateId:'test',version:1,saveRevision:1};
 const pack=await buildEstimatePackage(opts);
 assert.equal(pack.manifest[0].drawingsOnly,true);
 const ext=entries(await pack.customer.arrayBuffer()),inside=entries(await pack.internal.arrayBuffer());
 assert.deepEqual([...ext.keys()],['Stamped drawings/01 - Start.pdf']);
 assert.deepEqual([...inside.keys()],['Stamped drawings/01 - Start.pdf','Original drawings/01 - Start.pdf','Drawing basis manifest.json']);
 assert.deepEqual(inside.get('Original drawings/01 - Start.pdf'),original);
 assert.equal(JSON.parse(new TextDecoder().decode(inside.get('Drawing basis manifest.json'))).drawingsOnly,true);
 await assert.rejects(buildEstimatePackage({...opts,proposal:Uint8Array.of(1)}),/both estimate PDFs/);
});
