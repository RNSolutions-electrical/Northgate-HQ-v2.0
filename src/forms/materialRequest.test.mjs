import assert from 'node:assert/strict';
import test from 'node:test';
import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';
import {balance,requestRfqRows} from './materialRequestRows.mjs';
import {supplierRfqPdf,supplierRfqCsv} from './supplierMaterialPricingV1.mjs';
import {supplierRfqPdf as estimatePdf,supplierRfqCsv as estimateCsv,supplierRfqRows} from '../modules/estimates/workbench/supplierRfq.mjs';
import {materialStockroomPdf} from './materialStockroomV1.mjs';

const line={description:'PVC coupling',part:'PVC1',unit:'EA',needed:'30',onHand:'20',pulled:'12',cost:89,notes:'PRIVATE-STOCK-NOTE'};
test('only physically pulled stock reduces vendor quantities; full RFQ can still be quoted',()=>{
 assert.equal(balance(line),18);
 assert.equal(balance({...line,pulled:'31'}),0);
 assert.equal(balance({...line,needed:'0.3',pulled:'0.1'}),0.2);
 assert.deepEqual(requestRfqRows([line]),[{description:'PVC coupling',part:'PVC1',unit:'EA',quantity:'18'}]);
 assert.equal(requestRfqRows([line],'all')[0].quantity,'30');
 assert.throws(()=>requestRfqRows([{...line,pulled:'30'}]),/No quantities/);
 assert.doesNotMatch(supplierRfqCsv(requestRfqRows([line])),/PRIVATE-STOCK-NOTE|"89"|"12"|"20"/);
});
test('both entry points call the same exact renderer with equivalent inputs',async()=>{
 assert.equal(supplierRfqPdf,estimatePdf);
 assert.equal(supplierRfqCsv,estimateCsv);
 const estimate=supplierRfqRows({entries:[{items:[{qty:1,lines:[{name:line.description,material_code:line.part,unit:'EA',qty:18}]}]}]});
 assert.deepEqual(estimate,requestRfqRows([line]));
 const parsed=await PDFDocument.load(await supplierRfqPdf(estimate));
 assert.ok(parsed.getForm().getTextField('Row 1 lead time business days'));
});
test('internal form prints across pages',async()=>{
 const bytes=await materialStockroomPdf({job:'DEMO-01',lines:Array.from({length:36},()=>line)});
 const pdf=await PDFDocument.load(bytes);
 assert.equal(pdf.getPageCount(),2);
});

test('stockroom text uses full embedded fonts in PDF viewers',async()=>{
 const pdf=await PDFDocument.load(await materialStockroomPdf({job:'DEMO-01',lines:[line]}));
 const fonts=pdf.getPage(0).node.Resources().lookup(PDFName.of('Font'),PDFDict);
 assert.ok(fonts.keys().length>=2);
 for(const key of fonts.keys()){
  const font=fonts.lookup(key,PDFDict);
  const descendant=font.lookup(PDFName.of('DescendantFonts'),PDFArray).lookup(0,PDFDict);
  const descriptor=descendant.lookup(PDFName.of('FontDescriptor'),PDFDict);
  const file=descriptor.lookup(PDFName.of('FontFile2'),PDFRawStream);
  assert.ok(file.getContentsSize()>100000,'Expected the full TrueType program rather than a glyph subset');
 }
});
