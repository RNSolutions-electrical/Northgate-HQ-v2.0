import test from 'node:test';
import assert from 'node:assert/strict';
import {appendAssemblyResources,betaAssemblyResources,betaWorkForAssembly,regularAssemblyForDrawing} from './drawingAssemblies.mjs';

const lineId='00000000-0000-4000-a000-000000000014';
const secondId='00000000-0000-4000-a000-000000000015';
const source={id:lineId,name:'Starter kit',qty:3,lines:[
 {id:'one',name:'Connectors',unit:'EA',qty:'2',price:null,hours:.1},
 {id:'two',name:'Junction box',unit:'EA',qty:'1',price:18,hours:.25,fixed:true},
]};

test('appending a library assembly keeps distinct IDs and the correct fixed and carried quantities',()=>{
 let n=0;
 const rows=appendAssemblyResources(regularAssemblyForDrawing(source),()=>String(++n));
 assert.deepEqual(rows.map(row=>[row.id,row.name,row.qty,row.price,row.fixed]),[['1','Connectors',6,null,true],['2','Junction box',1,18,true]]);
 assert.equal(rows[0].priceSource,'regular_assembly_snapshot');
 assert.equal(source.lines[0].qty,'2');
});

test('Beta import preserves missing price, provenance and estimate work draft material compatibility',()=>{
 const rows=betaAssemblyResources(source,()=>lineId);
 assert.equal(rows[0].basis,'Fixed');
 assert.equal(rows[0].price,'');
 assert.equal(rows[0].source,'Assembly snapshot: Starter kit');
 assert.equal(rows[0].qty,6);
});

test('appending refuses to silently drop quote lines; Beta also protects incompatible pricing semantics',()=>{
 assert.throws(()=>appendAssemblyResources({...source,blankQuotes:[{name:'Gear',mode:'replace'}]}),/quote/);
 for(const flags of [{blankResourceKind:'labor'},{priceNotApplicable:true},{materialAdjustment:{direction:'discount',type:'percent',value:3}}]){
  assert.throws(()=>betaAssemblyResources({...source,lines:[{...source.lines[0],...flags}]}),/cannot carry faithfully/);
 }
});

test('saving a Beta draft recipe takes live resolved quantities once, preserves native lines and existing quotes',()=>{
 const [line]=betaAssemblyResources(source,()=>lineId);
 const current={id:'draft',name:'Current',qty:1,lines:[{...line,qty:97},{id:secondId,name:'Native addition'},{id:'old-beta',name:'Removed'}],
  betaMaterialSync:{[lineId]:'previous','old-beta':'previous'},blankQuotes:[{name:'Reference',mode:'reference'}]};
 const run={id:'draft',name:'Named Beta draft',lines:[{...line,basis:'LF',qty:2}],feet:'12.5'};
 const item=betaWorkForAssembly(run,current);
 assert.equal(item.name,'Named Beta draft');
 assert.deepEqual(item.lines.map(l=>[l.id,l.qty]),[[secondId,undefined],[lineId,25]]);
 assert.deepEqual(item.blankQuotes,current.blankQuotes);
 assert.equal(current.lines.length,3);
});

test('regular library copies preserve rate overrides and receive new identities without component links',()=>{
 const record={...source,libraryLaborRateOverride:72,lines:[{...source.lines[0],componentId:'lib-component',libraryLineId:'library-row'}]};
 let n=0;
 const copied=regularAssemblyForDrawing(record,()=>String(++n));
 assert.equal(copied.laborRateOverride,72);
 assert.notEqual(copied.id,record.id);
 assert.notEqual(copied.lines[0].id,record.lines[0].id);
 assert.equal(copied.lines[0].componentId,undefined);
 assert.equal(copied.lines[0].libraryLineId,undefined);
 assert.equal(copied.recipeProvenance.id,record.id);
});
