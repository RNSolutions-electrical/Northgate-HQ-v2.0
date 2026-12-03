import test from 'node:test';
import assert from 'node:assert/strict';
import {builderCatalogueLine,builderCatalogueOptions,selectedBuilderCatalogueEntries} from './builderCatalogue.mjs';
import {newRun,runReview} from './electricalBeta.mjs';
import {betaMaterialDraftLines} from './sharedWorkItems.mjs';

const ids=['b5c71b1f-31e3-4a84-8395-00f000000001','b5c71b1f-31e3-4a84-8395-00f000000002','b5c71b1f-31e3-4a84-8395-00f000000003'];
const device={id:ids[0],name:'Duplex Receptacle 20A',material_code:'REC-DUPLEX-RECEPTACLE-20A',unit:'EA',price:1.7,hours:null,priceSource:'estimating_master',updated_at:'saved-v1'};
const dimmer={id:ids[1],name:'20A Single Pole Dimmer Switch - 600W',material_code:'SW-SINGLE-POLE-DIMMER-20A-600W-CFL/LED-WHT',unit:'EA',price:12,hours:.15,priceSource:'estimating_master',labor_value_source:'manual',updated_at:'saved-v2'};
const highbay={id:ids[2],name:'Atlas IRH18L LED high-bay 5000K',material_code:'ATLAS-IRH18L-5000K',unit:'EA',price:null,hours:null};

test('builder offers real exact choices and does not preselect or add a duplicate component',()=>{
 const options=builderCatalogueOptions('device',[device,dimmer,highbay,{...device,id:'not-each',unit:'PACK'},{...device,id:'local',betaLocal:true}]);
 assert.deepEqual(options[0].rows.map(row=>row.id),[dimmer.id,device.id]);
 assert.deepEqual(builderCatalogueOptions('light',[device,highbay])[0].rows,[highbay]);
 assert.deepEqual(selectedBuilderCatalogueEntries(options,{},[]).selected,[]);
 assert.deepEqual(selectedBuilderCatalogueEntries(options,{device:device.id},[]).selected,[device]);
 assert.deepEqual(selectedBuilderCatalogueEntries(options,{device:device.id},[{catalogueId:device.id}]).selected,[]);
});

test('catalog material plus labor carry into the draft once, with the same identity, quantity basis and original unit',()=>{
 const lines=[builderCatalogueLine(dimmer,'device',ids[2]),builderCatalogueLine(device,'device',ids[1])];
 const run={...newRun(ids[0],'device'),name:'Device assembly',count:4,lines};
 const review=runReview(run);
 assert.deepEqual(review.rows.map(x=>[x.unit,x.quantity,x.material,x.laborHours]),[['EA',4,48,.6],['EA',4,6.8,null]]);
 const [row,missing]=betaMaterialDraftLines(run);
 assert.equal(row.catalogueId,dimmer.id);
 assert.equal(row.unit,'EA');assert.equal(row.qty,4);assert.equal(row.hours,.15);assert.equal(row.price,12);
 assert.equal(row.priceSource,'estimating_master');assert.equal(row.laborSourceUpdatedAt,'saved-v2');
 assert.equal(missing.hours,null);
 assert.equal(betaMaterialDraftLines({...run,count:''})[0].qty,'');
});

test('catalog lines with unresolved and explicitly zero values remain distinct, and footage is not assumed on non-runs',()=>{
 assert.deepEqual([builderCatalogueLine(highbay,'light',ids[0]).price,builderCatalogueLine(highbay,'light',ids[0]).hours],['','']);
 assert.deepEqual([builderCatalogueLine({...highbay,price:0,hours:0},'light',ids[0]).price,builderCatalogueLine({...highbay,price:0,hours:0},'light',ids[0]).hours],[0,0]);
 assert.equal(builderCatalogueLine({...dimmer,unit:'LF'},'custom',ids[0]).basis,'Fixed');
 assert.equal(builderCatalogueLine({...dimmer,unit:'LF'},'conduit',ids[0]).basis,'LF');
});
