import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canEditEstimatorMaterial,prepareEstimatorCatalogueEdit} from './estimatorCatalogueEdit.mjs';

const material={id:'material-1',division:'Electrical',updated_at:'updated',unit_of_measure:'EA'};
test('catalogue button and save deny by default, including read-only, personal, and wrong departments',()=>{
 const estimator={role:'Estimator',canEditCatalog:false,division:'Electrical'};
 assert.equal(canEditEstimatorMaterial(estimator,false,material,'Electrical'),false);
 assert.equal(canEditEstimatorMaterial({...estimator,canViewAllDivisions:true,canEditCatalog:true,division:'Construction'},false,material,'Electrical'),false);
 assert.equal(canEditEstimatorMaterial({...estimator,canEditCatalog:true},false,material,'Electrical'),true);
 assert.equal(canEditEstimatorMaterial({role:'Manager',canEditCatalog:true},false,material,'Construction'),true);
 assert.equal(canEditEstimatorMaterial({role:'Director',canEditCatalog:false},false,material,'Construction'),false);
 assert.equal(canEditEstimatorMaterial({role:'Director',canEditCatalog:true},true,material,'Electrical'),false);
 assert.equal(canEditEstimatorMaterial({role:'Director',canEditCatalog:true},false,{id:'item'},'Electrical'),false);
});
test('catalogue edits keep the unit, never request stock changes, and retain legitimate zero values',()=>{
 const values={name:'EMT coupling',unit:'EA',price:0,neca_labor:{hours:0,unit:'EA'},stock:{quantity:42,in_stock:true}};
 assert.deepEqual(prepareEstimatorCatalogueEdit(material,values),{...values,stock:{}});
 assert.throws(()=>prepareEstimatorCatalogueEdit(material,{...values,unit:'FT'}),/unit cannot be changed/);
 assert.throws(()=>prepareEstimatorCatalogueEdit({id:'item'},values),/Reload/);
 assert.equal(values.stock.quantity,42);
});
test('all estimator catalogues use the same permission-checked audited save with an expected version and no estimate write',()=>{
 const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
 const route=read('./WorkbenchRoute.jsx'),ui=read('./EstimatorMaterialCatalogue.jsx');
 assert.match(ui,/canEdit\(material\)&&<div className="catalogue-row-actions"/);
 assert.match(ui,/stockReview=\{false\}/);
 assert.match(route,/if\(!canEditEstimatorMaterial\(permissions,personalMode,material,division\)\)throw/);
 assert.match(route,/catalogueSave\(\{\},material,prepareEstimatorCatalogueEdit\(material,values\)\)/);
 assert.match(route,/p_expected_updated_at:material\?\.updated_at/);
 assert.match(route,/db\.rpc\(saveRpc,/);
 assert.match(route,/workspaceNav\(\)\} actorId=\{permissions\.userId\} catalogue=\{catalogue\} \{\.\.\.catalogueEditing\}/);
 assert.match(route,/workspaceNav\('assemblies'\)\} actorId=\{permissions\.userId\} catalogue=\{catalogue\} \{\.\.\.catalogueEditing\}/);
 assert.match(read('./EstimatePackageDialog.jsx'),/catalogueEditing=\{catalogueEditing\}/);
 assert.match(read('./EstimateDrawingCoverage.jsx'),/catalogue=\{catalogue\} \{\.\.\.catalogueEditing\}/);
 const sql=read('../../../../supabase/migrations/20260921221242_full_material_catalogue_stock_review.sql');
 assert.match(sql,/current_user_can_edit_division\(coalesce\(previous\.division,p_division\),'can_edit_catalog'\) IS NOT TRUE/);
 assert.match(sql,/previous.updated_at IS DISTINCT FROM p_expected_updated_at/);
 assert.match(sql,/INSERT INTO public\.change_logs/);
});

test('permitted users can edit legacy unresolved catalogue items without a version',()=>{
 const legacy={...material,updated_at:null,price:null,hours:null};
 const manager={role:'Manager',canEditCatalog:true};
 assert.equal(canEditEstimatorMaterial(manager,false,legacy,'Electrical'),true);
 assert.deepEqual(prepareEstimatorCatalogueEdit(legacy,{unit:'EA',price:'',neca_labor:{hours:''}}),{unit:'EA',price:'',neca_labor:{hours:''},stock:{}});
 assert.equal(canEditEstimatorMaterial({...manager,canEditCatalog:false},false,legacy,'Electrical'),false);
 assert.throws(()=>prepareEstimatorCatalogueEdit({...legacy,unit_of_measure:null},{unit:'EA'}),/missing its catalogue unit/);
 const migration=readFileSync(new URL('../../../../supabase/migrations/20261203184700_edit_unversioned_catalogue_material.sql',import.meta.url),'utf8');
 assert.match(migration,/FOR UPDATE;[\s\S]+IF NOT FOUND OR public.current_user_can_edit_division/);
 assert.match(migration,/RETURN public.save_full_material_catalogue/);
 assert.match(migration,/can_archive_records/);
 assert.match(migration,/prior.updated_at IS DISTINCT FROM p_expected_updated_at/);
 assert.match(migration,/belongs to a saved assembly/);
 assert.doesNotMatch(migration,/DELETE FROM public.items/);
});
