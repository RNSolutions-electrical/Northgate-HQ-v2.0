import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimatorManifest,estimatorManifestFor,isEstimatorWindow,estimatorWindowPath,estimatorPanel,estimatorPanelLabels,isLegacyEstimator,supportsModernEstimator,drawingCountPreview,drawingPreviewChannel} from './estimatorApp.mjs';

test('installed app is scoped to staging Estimates, with standalone launch and standard icons',()=>{
 assert.ok(estimatorManifest.start_url.startsWith(estimatorManifest.scope));
 assert.equal(estimatorManifest.display,'standalone');
 assert.deepEqual(estimatorManifest.icons.map(i=>i.sizes),['192x192','512x512']);
 assert.equal(isEstimatorWindow('production','/estimates/isolation','?estimatorApp=1',true),true);
 assert.equal(isEstimatorWindow('production','/estimates/isolation','?estimatorApp=1',true,'off'),false);
 assert.equal(isEstimatorWindow('staging','/jobs','?estimatorApp=1',true),false);
 assert.equal(isEstimatorWindow('staging','/estimates/assemblies','?estimatorApp=1',true),false);
 assert.equal(isEstimatorWindow('staging','/estimates/id','?division=Electrical',true),true);
 assert.equal(isEstimatorWindow('staging','/estimates/id','?division=Electrical',false),false);
});
test('production install identity and assets use the public HQ mount only',()=>{
 const {manifest,manifestPath}=estimatorManifestFor('production');
 assert.equal(manifest.scope,'/northgate/estimates/');
 assert.ok(manifest.start_url.startsWith(manifest.scope));
 assert.ok(manifest.id.startsWith(manifest.scope));
 assert.equal(manifestPath,'/northgate/estimator-app/manifest.webmanifest');
 assert.notEqual(manifest.id,estimatorManifest.id);
 for(const icon of manifest.icons)assert.match(icon.src,/^\/northgate\/estimator-app\//);
});
test('companion windows retain the same Estimate URL and never combine counter and Beta modes',()=>{
 const location={pathname:'/estimates/123',search:'?division=Electrical&electricalBeta=popout'};
 assert.equal(estimatorWindowPath(location,'counter'),'/estimates/123?division=Electrical&estimatorApp=1&estimatorView=drawings');
 assert.equal(estimatorWindowPath(location,'beta'),'/estimates/123?division=Electrical&estimatorApp=1&estimatorView=assemblies');
 assert.notEqual(drawingPreviewChannel('owner:record1'),drawingPreviewChannel('owner:record2'));
});
test('only unit counter marks for the selected work item are previewed, including zero after undo',()=>{
 const items=[{kind:'marker',item:'a'},{kind:'polyline',item:'a'},{kind:'marker',item:'b'}];
 const active={id:'a',name:'Device',unitCost:33};
 assert.deepEqual(drawingCountPreview(active,items,'E101',true),{item:'Device',quantity:1,sheet:'E101',dirty:true});
 assert.equal(drawingCountPreview(active,items.slice(1),'E101',true).quantity,0);
 assert.equal(drawingCountPreview(null,items,'E101',false).quantity,null);
});

test('Assemblies keeps the optional counter preview under View',()=>{
 const controls=readFileSync(new URL('./EstimatorAppControls.jsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../workbench/WorkbenchRoute.jsx',import.meta.url),'utf8');
 assert.match(controls,/\[visible,setVisible\]=useState\(false\)/);
 assert.match(controls,/aria-expanded=\{visible\}/);
 assert.match(controls,/\{visible&&<div className="est-count-preview" role="status">/);
 assert.match(controls,/ch\.postMessage\(\{type:'request'\}\);[\s\S]*?\},\[storageKey\]\)/);
 assert.equal((route.match(/<CounterPreview\b/g)||[]).length,1);
 assert.match(route,/\{id:'view',label:'View',content:counterPreview\}/);
 assert.doesNotMatch(route,/^\s+\{counterPreview\}$/m);
 assert.match(route,/<CounterPreview key=\{'counter-preview:'\+selectedBetaKey\}/);
 assert.match(route,/<ElectricalBetaPreview key=\{'beta-drafts:'\+selectedBetaKey\}/);
});


test('the named views preserve old staging bookmarks, while Legacy explicitly opts out',()=>{
 const start={pathname:'/estimates/123',search:'?division=Electrical&estimatorApp=1&estimatorView=counter'};
 assert.equal(estimatorPanel(start.search),'drawings');
 assert.equal(estimatorPanel('?electricalBeta=popout'),'assemblies');
 assert.equal(estimatorPanel('?estimatorView=drawings'),'drawings');
 assert.deepEqual(Object.values(estimatorPanelLabels),['Estimate','Assemblies','Drawings']);
 assert.equal(estimatorWindowPath(start,'legacy'),'/estimates/123?division=Electrical&estimatorMode=legacy');
 assert.equal(estimatorPanel('?estimatorMode=legacy&estimatorView=drawings'),'estimate');
 assert.equal(isLegacyEstimator('?estimatorMode=legacy'),true);
 assert.equal(isEstimatorWindow('staging',start.pathname,'?estimatorMode=legacy&estimatorApp=1',true),false);
 assert.equal(estimatorWindowPath({pathname:start.pathname,search:'?division=Electrical&estimatorMode=legacy'},'estimate',{app:false}),'/estimates/123?division=Electrical');
});
test('standard workspace requires authorized Electrical access on compatible estimates',()=>{
 const ready={environment:'staging',division:'Electrical',canEstimate:true,actorId:'signed-in',document:{blankSlateVersion:1}};
 assert.equal(supportsModernEstimator(ready),true);
 assert.equal(supportsModernEstimator({...ready,environment:'production'}),true);
 for(const change of [{environment:'development'},{division:'Construction'},{canEstimate:false},{personal:true},{actorId:null},{document:{}},{flag:'off'}])
  assert.equal(supportsModernEstimator({...ready,...change}),false);
});


test('Drawings is a normal route surface while the legacy estimate package keeps its dialog',()=>{
 const read=name=>readFileSync(new URL('../workbench/'+name,import.meta.url),'utf8');
 const route=read('WorkbenchRoute.jsx'),pkg=read('EstimatePackageDialog.jsx');
 assert.match(route,/const counterDesk=panel==='drawings'/);
 assert.match(route,/if\(counterDesk\)return <section className="workspace-stack estimator-drawings-page"/);
 assert.match(route,/<EstimatePackageDialog[^\n]+pageView workspaceRef/);
 assert.match(pkg,/const Container=pageView\?'div':'dialog'/);
 assert.match(pkg,/if\(node\)node.showModal\(\)/);
 assert.match(route,/applyTakeoffQuantities\(latest.document,updates\)/);
});
test('the shared ribbon uses a flat button except for the selected tab',()=>{
 const css=readFileSync(new URL('../workbench/drawingCoverageRibbon.css',import.meta.url),'utf8');
 assert.match(css,/\.coverage-ribbon \.coverage-ribbon-tabs>button\[role=tab\]\{background:transparent;border:1px solid transparent/);
 assert.match(css,/\.coverage-ribbon \.coverage-ribbon-tabs>button\[role=tab\]\[aria-selected=true\]\{background:#fff/);
});

test('workspace switches are inside the common View tab alongside each view’s own controls',()=>{
 const ribbon=readFileSync(new URL('../workbench/EstimatorRibbon.jsx',import.meta.url),'utf8');
 assert.match(ribbon,/id:'view',label:'View',\s*content:<>\{workspaceNavigation\}\{viewTab\?\.content\}<\/>/);
 assert.doesNotMatch(ribbon,/estimator-workspace-navigation/);
});

test('Estimate, Assemblies and Drawings share one tool-first heading and job name',()=>{
 const route=readFileSync(new URL('../workbench/WorkbenchRoute.jsx',import.meta.url),'utf8');
 assert.match(route,/\{estimatorPanelLabels\[panel\]\}<\/strong>\{' - '\}<span>\{jobName\}/);
 assert.match(route,/linkedJobName\?\.trim\(\)\|\|document.name\?\.trim\(\)/);
 for(const panel of ['estimate','assemblies','drawings'])assert.ok(route.includes('<EstimatorPageHeading panel="'+panel+'" jobName={jobName}/>'));
});

test('production Assemblies and Drawings launch the matching panel and never silently fall through to Estimate',()=>{
 const current={pathname:'/estimates/record',search:'?division=Electrical&estimatorApp=1'};
 const eligible={environment:'production',division:'Electrical',canEstimate:true,actorId:'signed-in',document:{blankSlateVersion:1}};
 assert.equal(supportsModernEstimator(eligible),true);
 for(const panel of ['assemblies','drawings']){
  const url=new URL(estimatorWindowPath(current,panel),'https://example.invalid');
  assert.equal(url.pathname,current.pathname);
  assert.equal(estimatorPanel(url.search),panel);
  assert.equal(isEstimatorWindow('production',url.pathname,url.search,true),true);
 }
 const route=readFileSync(new URL('../workbench/WorkbenchRoute.jsx',import.meta.url),'utf8');
 assert.match(route,/if\(detachedBeta\)return <section className="workspace-stack estimator-assemblies-page"/);
 assert.match(route,/if\(counterDesk\)return <section className="workspace-stack estimator-drawings-page"/);
 assert.match(route,/const allowBeta=modernSupported&&!legacy;/);
 assert.match(route,/const editor=betaAvailable&&<Suspense/);
 assert.match(route,/createDraft=\{import.meta.env.VITE_APP_ENV==='staging'\?createBetaDraft:undefined\}/);
});

test('blue suite icon changes the artwork without changing the estimator install identity',()=>{
 const prod=estimatorManifestFor('production');
 assert.equal(prod.manifest.id,'/northgate/estimates/?estimatorApp=1');
 assert.equal(prod.manifest.start_url,'/northgate/estimates/?division=Electrical&estimatorApp=1');
 assert.equal(prod.favicon,'/northgate/estimator-app/favicon.svg');
 assert.equal(estimatorManifestFor('staging').favicon,'/estimator-app/favicon.svg');
 const svg=readFileSync(new URL('./estimator-icon.svg',import.meta.url),'utf8');
 assert.match(svg,/viewBox="0 0 192 192"/);
 for(const n of [192,512]){
  const png=readFileSync(new URL('./estimator-blue-'+n+'.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),n);assert.equal(png.readUInt32BE(20),n);
 }
});
