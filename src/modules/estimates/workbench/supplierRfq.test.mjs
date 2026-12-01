import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,PDFTextField,PDFCheckBox} from 'pdf-lib';
import {supplierRfqRows,supplierRfqCsv,supplierRfqPdf,prepareSupplierRfqRows,supplierRfqRowKey} from './supplierRfq.mjs';

const row=(name,opts={})=>({name,unit:'FT',qty:'0.1',blankResourceKind:'material',price:'123.42',hours:'237',notes:'PRIVATE NOTE',...opts});
const data={name:'PRIVATE ESTIMATE',customer:'PRIVATE CUSTOMER',notes:'SECRET',entries:[{items:[
 {qty:3,lines:[row('Steel conduit',{catalogueId:'a'}),row('Steel conduit',{catalogueId:'a',fixed:true,qty:2}),row('Labor',{blankResourceKind:'labor'}),row('Legacy labor',{blankResourceKind:undefined,unit:'HR'}),row('Connector',{unit:'EA',partNumber:'BCA-2',qty:1}),row('Connector',{unit:'EA',partNumber:'BCA-3',qty:2})],blankQuotes:[{mode:'add',name:'PRIVATE ADD QUOTE'}]},
 {qty:2,lines:[row('Do not send')],blankQuotes:[{mode:'replace'}]},
]}],blankWorkDrafts:[{item:{qty:1,lines:[row('Unsaved material')]}}]};
const catalogue=[{id:'a',unit:'FT',material_code:'C-1',catalogue_notes:'PRIVATE CATALOG NOTES'}];
test('material request groups matching parts and units with exact included quantities only',()=>{
 assert.deepEqual(supplierRfqRows(data,catalogue),[
  {description:'Steel conduit',part:'C-1',unit:'FT',quantity:'2.3'},
  {description:'Connector',part:'BCA-2',unit:'EA',quantity:'3'},
  {description:'Connector',part:'BCA-3',unit:'EA',quantity:'6'},
 ]);
 assert.throws(()=>supplierRfqRows({entries:[]}),/Add included materials/);
 assert.equal(supplierRfqRows({entries:[{items:[{qty:0.2,lines:[row('No cost required',{price:null,hours:null})]}]}]})[0].quantity,'0.02');
});
const raw=supplierRfqRows(data,catalogue);
const prepared=prepareSupplierRfqRows(raw,new Map([[supplierRfqRowKey(raw[1]),{notes:'Include the manufacturer cut sheet.',submittalRequested:true}]]));
test('CSV numbers lines, exposes only supplier annotations and uses separate blank totals',()=>{
 const csv=supplierRfqCsv([...prepared,{description:'=SUM(1,2)',part:' +danger',unit:'"EA"',quantity:'1',notes:'=malicious()'}]);
 const lines=csv.trimEnd().split('\r\n');
 assert.match(lines[0],/"Line #","Material description","Internal Cat. #"/);
 assert.match(lines[0],/"Lead time \(Business Days\)","Submittal requested \(Yes\/No\)","Notes"/);
 assert.match(lines[1],/^"1","Steel conduit","C-1","2.3","FT","","","","",""$/);
 assert.match(lines[2],/^"2".*"Yes","Include the manufacturer cut sheet."$/);
 assert.match(lines[4],/"'=SUM\(1,2\)","'\+danger","1","""EA"""/);
 assert.match(lines[4],/"'=malicious\(\)"$/);
 assert.match(lines.at(-2),/^"Supplier quote total before tax"(,""){9}$/);
 assert.match(lines.at(-1),/^"Supplier quote total after tax"(,""){9}$/);
 assert.doesNotMatch(csv,/PRIVATE|123\.42|237|Unsaved material|Day basis/);
});
test('fillable PDF preserves the request and lets vendor entries round-trip',async()=>{
 const rows=[...prepared,...Array.from({length:28},(_,i)=>({description:'Fixture '+i,part:'M-'+i,unit:'EA',quantity:'4'}))];
 const pdf=await PDFDocument.load(await supplierRfqPdf(rows)),form=pdf.getForm();
 assert.ok(pdf.getPageCount()>1);
 assert.equal(form.getFields().length,5*rows.length+2);
 assert.ok(form.getTextField('Row 1 supplier unit price') instanceof PDFTextField);
 assert.equal(form.getTextField('Row 1 supplier unit price').getText(),undefined);
 assert.ok(form.getCheckBox('Row 1 on hand') instanceof PDFCheckBox);
 assert.equal(form.getCheckBox('Row 1 on hand').isChecked(),false);
 assert.equal(form.getCheckBox('Row 1 submittal requested').isChecked(),false);
 assert.equal(form.getCheckBox('Row 2 submittal requested').isChecked(),true);
 assert.equal(form.getTextField('Row 2 notes').getText(),'Include the manufacturer cut sheet.');
 assert.ok(form.getTextField('Row 2 notes').isMultiline());
 assert.ok(!form.getFields().some(f=>f.getName().includes('basis')));
 for(const basis of ['before','after'])assert.equal(form.getTextField('Supplier quote total '+basis+' tax').getText(),undefined);
 form.getTextField('Row 1 supplier unit price').setText('11.25');
 form.getCheckBox('Row 1 on hand').check();
 form.getTextField('Row 2 lead time business days').setText('12');
 form.getTextField('Row 3 notes').setText('Alternate available');
 form.getTextField('Supplier quote total before tax').setText('45.00');
 form.getTextField('Supplier quote total after tax').setText('48.26');
 const response=(await PDFDocument.load(await pdf.save())).getForm();
 assert.equal(response.getTextField('Row 1 supplier unit price').getText(),'11.25');
 assert.equal(response.getCheckBox('Row 1 on hand').isChecked(),true);
 assert.equal(response.getTextField('Row 2 lead time business days').getText(),'12');
 assert.equal(response.getTextField('Row 3 notes').getText(),'Alternate available');
 assert.equal(response.getTextField('Supplier quote total before tax').getText(),'45.00');
 assert.equal(response.getTextField('Supplier quote total after tax').getText(),'48.26');
});
test('notes stay with their row and both totals stay with the final row at page boundaries',async()=>{
 for(const count of [1,8,9,16,17]){
  const rows=Array.from({length:count},(_,i)=>({description:'Fixture '+i,part:'M-'+i,unit:'EA',quantity:'4'}));
  const pdf=await PDFDocument.load(await supplierRfqPdf(rows)),form=pdf.getForm();
  const widget=name=>form.getTextField(name).acroField.getWidgets()[0];
  const onPage=name=>widget(name).P().toString();
  for(let i=1;i<=count;i++)assert.equal(onPage('Row '+i+' notes'),onPage('Row '+i+' supplier unit price'));
  for(const basis of ['before','after']){
   const name='Supplier quote total '+basis+' tax';
   assert.equal(onPage(name),onPage('Row '+count+' notes'));
   assert.ok(widget(name).getRectangle().y>=44);
  }
 }
});
