import test from 'node:test';
import assert from 'node:assert/strict';
import {installableHQApps} from './installApps.mjs';
import {findModule,isModulePermitted,permittedNavigationGroups} from '../registry.js';
const estimator={permissionSource:'server',department:'Electrical',canEstimate:true};
test('Install tab is an HQ route and lists the correct separate app launch pages',()=>{
 const module=findModule('install');
 assert.equal(module.path,'/install');
 assert.equal(isModulePermitted(module,{}),false);
 assert.equal(permittedNavigationGroups(estimator).find(n=>n.key==='install').label,'Install');
 assert.deepEqual(installableHQApps({environment:'production',permissions:estimator}).map(x=>x.href),[
  '/northgate/estimates/?division=Electrical&estimatorApp=1','/northgate/catalogue/',
 ]);
 assert.deepEqual(installableHQApps({environment:'staging',permissions:{permissionSource:'server',canEditCatalog:true}}).map(x=>x.href),['/catalogue/']);
 assert.deepEqual(installableHQApps({environment:'production',permissions:{...estimator,department:'Construction'}}).map(x=>x.id),['catalogue']);
 assert.deepEqual(installableHQApps({environment:'production',permissions:{...estimator,permissionSource:'error-default-deny'}}),[]);
});
