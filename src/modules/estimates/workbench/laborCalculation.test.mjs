import test from 'node:test';
import assert from 'node:assert/strict';
import {explainLaborCalculation} from './laborCalculation.mjs';
import {laborHoursPerUnit} from '../../../lib/materialCatalogueDetails.mjs';

test('labor explainer displays the saved normalized rate and applies it only once',()=>{
 const hours=laborHoursPerUnit({hours:.8,per:10,unit:'LF',units_per_catalogue_unit:1},'LF');
 const details=explainLaborCalculation({qty:1,hours,unit:'LF',catalogueId:'conduit'},{qty:130,workQuantityUnit:'LF'});
 assert.equal(details[0],'1 LF per LF of work × 130 LF of work = 130 LF.');
 assert.equal(details[1],'130 LF × 0.08 hours per LF = 10.4 labor hours.');
 assert.match(details[2],/already converted/);
});
test('labor explainer distinguishes overrides, locked resources, missing labor, N/A and replacement quotes',()=>{
 const line={qty:4,hours:.25,fixed:true,unit:'EA',catalogueId:'box',laborOverride:true};
 const item={qty:130,workQuantityUnit:'LF'};
 assert.deepEqual(explainLaborCalculation(line,item),[
  'Resource quantity is locked at 4 EA.',
  '4 EA × 0.25 hours per EA = 1 labor hour.',
  'Uses the labor rate entered on this estimate.',
 ]);
 assert.match(explainLaborCalculation({...line,hours:''},item)[0],/No labor hours/);
 assert.match(explainLaborCalculation({...line,hours:0,hoursNotApplicable:true},item)[0],/not applicable/);
 assert.match(explainLaborCalculation(line,{...item,blankQuotes:[{mode:'replace'}]})[0],/replacement quote excludes/);
});
