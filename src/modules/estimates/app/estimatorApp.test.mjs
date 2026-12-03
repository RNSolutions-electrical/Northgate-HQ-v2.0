import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimatorManifest,isEstimatorWindow,estimatorWindowPath,estimatorPanel,estimatorPanelLabels,isLegacyEstimator,supportsModernEstimator,drawingCountPreview,drawingPreviewChannel} from './estimatorApp.mjs';

test('installed app is scoped to staging Estimates, with standalone launch and standard icons',()=>{
 assert.ok(estimatorManifest.start_url.startsWith(estimatorManifest.scope));
 assert.equal(estimatorManifest.display,'standalone');
 assert.deepEqual(estimatorManifest.icons.map(i=>i.sizes),['192x192','512x512']);
 assert.equal(isEstimatorWindow('production','/estimates/isolation','?estimatorApp=1',true),false);
 assert.equal(isEstimatorWindow('staging','/jobs','?estimatorApp=1',true),false);
 assert.equal(isEstimatorWindow('staging','/estimates/assemblies','?estimatorApp=1',true),false);
 assert.equal(isEstimatorWindow('staging','/estimates/id','?division=Electrical',true),true);
 assert.equal(isEstimatorWindow('staging','/estimates/id','?division=Electrical',false),false);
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

test('counter preview starts hidden without unsubscribing and uses its own React identity',()=>{
 const controls=readFileSync(new URL('./EstimatorAppControls.jsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../workbench/WorkbenchRoute.jsx',import.meta.url),'utf8');
 assert.match(controls,/\[visible,setVisible\]=useState\(false\)/);
 assert.match(controls,/aria-expanded=\{visible\}/);
 assert.match(controls,/\{visible&&<div className="est-count-preview" role="status">/);
 assert.match(controls,/ch\.postMessage\(\{type:'request'\}\);[\s\S]*?\},\[storageKey\]\)/);
 assert.equal((route.match(/<CounterPreview\b/g)||[]).length,1);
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
test('standard workspace requires authorized staging Electrical access on compatible estimates',()=>{
 const ready={environment:'staging',division:'Electrical',canEstimate:true,actorId:'signed-in',document:{blankSlateVersion:1}};
 assert.equal(supportsModernEstimator(ready),true);
 for(const change of [{environment:'production'},{division:'Construction'},{canEstimate:false},{personal:true},{actorId:null},{document:{}},{flag:'off'}])
  assert.equal(supportsModernEstimator({...ready,...change}),false);
});
