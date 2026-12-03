import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canOpenDaybookApp,daybookManifestFor,isDaybookAppRoute,isDaybookWindow} from './daybookApp.mjs';
import {catalogueManifestFor} from '../catalogue-app/catalogueApp.mjs';
import {estimatorManifestFor} from '../estimates/app/estimatorApp.mjs';
import {installableHQApps} from '../install/installApps.mjs';
import {findModule,isModulePermitted} from '../registry.js';

test('Daybook has a distinct installed identity, scope and correctly sized icons',()=>{
 for(const environment of ['staging','production']){
  const {manifest,favicon}=daybookManifestFor(environment);
  const scope=environment==='production'?'/northgate/daybook/':'/daybook/';
  assert.equal(manifest.scope,scope);assert.equal(manifest.start_url,scope+'?daybookApp=1');
  assert.equal(manifest.display,'standalone');assert.equal(isDaybookAppRoute(scope),true);
  assert.notEqual(manifest.id,catalogueManifestFor(environment).manifest.id);
  assert.notEqual(manifest.id,estimatorManifestFor(environment).manifest.id);
  assert.match(favicon,/daybook-app\/favicon\.svg$/);
  for(const n of [192,512]){
   const png=readFileSync(new URL('./daybook-icon-'+n+'.png',import.meta.url));
   assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
  }
 }
});
test('Daybook app window does not turn a wall or guest form into a private planner',()=>{
 assert.equal(isDaybookWindow('production','/daybook/','?daybookApp=1'),true);
 assert.equal(isDaybookWindow('production','/daybook/','',true),true);
 assert.equal(isDaybookWindow('production','/daybook/',''),false);
 assert.equal(isDaybookWindow('production','/daybook/wall','?daybookApp=1'),false);
 assert.equal(isDaybookWindow('production','/daybook/request','?daybookApp=1',true),false);
 const boot=readFileSync(new URL('../../main.jsx',import.meta.url),'utf8');
 assert.match(boot,/daybookAppAvailable\(appEnvironment\)&&isDaybookAppRoute\(window.location.pathname\)/);
 assert.match(boot,/\+\s*'\/daybook\/request'/);
});
test('Install hub lists Daybook only with existing Daybook access, including add-on-only accounts',()=>{
 const allowed={permissionSource:'server',canAccessAddon:key=>key==='daybook'};
 const allowedDev={permissionSource:'server',canAccessDeveloper:true};
 const denied={permissionSource:'server',canAccessAddon:()=>false};
 for(const p of [allowed,allowedDev]){
  assert.equal(canOpenDaybookApp(p),true);
  assert.equal(isModulePermitted(findModule('daybook'),p),true);
  assert.equal(isModulePermitted(findModule('install'),p),true);
  assert.deepEqual(installableHQApps({environment:'production',permissions:p}).map(a=>a.id),['daybook']);
 }
 assert.equal(canOpenDaybookApp(denied),false);
 assert.equal(isModulePermitted(findModule('daybook'),denied),false);
 assert.deepEqual(installableHQApps({environment:'production',permissions:denied}),[]);
 assert.deepEqual(installableHQApps({environment:'production',permissions:{...allowed,permissionSource:'error-default-deny'}}),[]);
});
