import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogueFamilies,cataloguePage,materialCatalogueValues} from './estimatorCatalogueView.mjs';

const emt={id:'m1',name:'1/2-inch EMT conduit',material_code:'COND-EMT-050',broad_category:'Conduit',item_aliases:[{alias:'thinwall'},{alias:'old alias',archived_at:'2026-01-01'}]};
const special={id:'m2',name:'3/8-inch cable tray',material_code:'CBL-TRAY',broad_category:'Cable'};
test('Standard matches Beta scope; Full searches all rows and active aliases',()=>{
 assert.deepEqual(cataloguePage([emt,special],{view:'standard',query:''}).matches,[emt]);
 assert.deepEqual(cataloguePage([emt,special],{view:'full',query:'tray'}).matches,[special]);
 assert.deepEqual(cataloguePage([emt,special],{view:'full',query:'thinwall',family:'Conduit'}).matches,[emt]);
 assert.deepEqual(cataloguePage([emt,special],{view:'full',query:'old alias'}).matches,[]);
 assert.deepEqual(catalogueFamilies([emt,special],'standard'),['Conduit']);
 assert.deepEqual(catalogueFamilies([emt,special],'full'),['Cable','Conduit']);
});
test('Full pagination preserves exact-match priority and avoids duplicate material ids',()=>{
 const rows=[...Array.from({length:121},(_,i)=>({id:`d${i}`,name:`Conduit ${i}`})),{id:'exact',name:'Conduit',material_code:'conduit'}, {id:'exact',name:'duplicate'}];
 const counts=[0,1,2].map(page=>cataloguePage(rows,{view:'full',query:'conduit',page}));
 assert.equal(counts[0].matches[0].id,'exact');
 assert.deepEqual(counts.map(result=>result.matches.length),[60,60,2]);
 assert.deepEqual(counts.map(result=>result.hasMore),[true,true,false]);
 assert.equal(new Set(counts.flatMap(result=>result.matches.map(x=>x.id))).size,122);
});
test('zero is valid, unresolved values are never converted to zero',()=>{
 assert.deepEqual(materialCatalogueValues({price:0,hours:'0'}),{price:'$0.00',hours:'0'});
 assert.deepEqual(materialCatalogueValues({price:'',hours:null}),{price:'Unresolved',hours:'Unresolved'});
 assert.deepEqual(materialCatalogueValues({price:.0008,hours:.015}),{price:'$0.0008',hours:'0.015'});
 assert.deepEqual(materialCatalogueValues({price:-12,hours:false}),{price:'Unresolved',hours:'Unresolved'});
});
