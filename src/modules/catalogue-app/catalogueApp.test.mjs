import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canOpenCatalogueApp,catalogueManifestFor,isCatalogueAppRoute} from './catalogueApp.mjs';
import {estimatorManifestFor} from '../estimates/app/estimatorApp.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('catalogue installs separately without matching estimate or other HQ routes',()=>{
 for(const env of ['staging','production']){
  const {manifest,manifestPath,favicon}=catalogueManifestFor(env);
  const estimator=estimatorManifestFor(env);
  assert.equal(manifest.display,'standalone');assert.ok(manifest.start_url.startsWith(manifest.scope));
  assert.notEqual(manifest.id,estimator.manifest.id);assert.notEqual(manifestPath,estimator.manifestPath);
  assert.equal(isCatalogueAppRoute(manifest.start_url),true);
  assert.equal(isCatalogueAppRoute(estimator.manifest.scope),false);
  assert.ok(!manifest.start_url.startsWith(estimator.manifest.scope));
  assert.ok(favicon.endsWith('/catalogue-app/favicon.svg'));
  for(const icon of manifest.icons){
   assert.ok(icon.src.includes('/catalogue-app/'));
   const n=Number(icon.sizes.split('x')[0]),png=readFileSync(new URL('./catalogue-icon-'+n+'.png',import.meta.url));
   assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
  }
 }
 for(const path of ['/','/northgate/catalogue-app/icon-192.png','/estimates/catalogue','/catalogue/extra'])assert.equal(isCatalogueAppRoute(path),false);
});
test('catalogue routes remain signed in, fail closed and use the same write permissions',()=>{
 assert.equal(canOpenCatalogueApp({canEstimate:true}),false);
 assert.equal(canOpenCatalogueApp({permissionSource:'server',canInventoryTransactions:true}),false);
 assert.equal(canOpenCatalogueApp({permissionSource:'server',canEstimate:true}),true);
 assert.equal(canOpenCatalogueApp({permissionSource:'server',canEditCatalog:true}),true);
 const app=read('../../App.jsx'),workspace=read('./CatalogueWorkspace.jsx'),main=read('../../main.jsx');
 assert.match(app,/<SignedIn>[\s\S]+path=\{catalogueAppRoute\}/);
 assert.match(workspace,/!canEdit\(material\)/);
 assert.match(workspace,/p_expected_updated_at:material.updated_at/);
 assert.match(workspace,/rpc\('save_full_material_catalogue'/);
 assert.match(workspace,/<EstimatorMaterialCatalogue embedded/);
 assert.match(main,/isCatalogueAppRoute\(window.location.pathname\)/);
 assert.match(main,/__hqCatalogueInstallPrompt=event/);
});
