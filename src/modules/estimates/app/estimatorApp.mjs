export const estimatorManifestPath='/estimator-app/manifest.webmanifest';
export const estimatorFaviconPath='/estimator-app/favicon.svg';
export const estimatorManifest={
 id:'/estimates/?estimatorApp=1',name:'Northgate Electrical Estimator (Staging)',short_name:'HQ Estimator',
 description:'Northgate HQ Electrical estimating workspace, staging test only.',
 start_url:'/estimates/?division=Electrical&estimatorApp=1',scope:'/estimates/',
 display:'standalone',background_color:'#f7f9fb',theme_color:'#203e72',
 icons:[192,512].map(n=>({src:'/estimator-app/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
};
export function estimatorManifestFor(environment){
 if(environment!=='production')return {manifest:estimatorManifest,manifestPath:estimatorManifestPath,favicon:estimatorFaviconPath};
 const prefix='/northgate',scope=prefix+'/estimates/',manifestPath=prefix+estimatorManifestPath;
 return {manifestPath,favicon:prefix+estimatorFaviconPath,manifest:{
  ...estimatorManifest,id:scope+'?estimatorApp=1',scope,start_url:scope+'?division=Electrical&estimatorApp=1',
  name:'Northgate Electrical Estimator',short_name:'HQ Estimator',
  description:'Northgate HQ Estimate, Assemblies and Drawings. Uses live data and requires sign-in.',
  icons:estimatorManifest.icons.map(icon=>({...icon,src:prefix+icon.src})),
 }};
}
export const estimatorWebAvailable=(env,flag)=>['production','staging'].includes(env)&&flag!=='off';
export function estimatorPanel(search){
 const params=new URLSearchParams(search);
 if(params.get('estimatorMode')==='legacy')return 'estimate';
 if(['drawings','counter'].includes(params.get('estimatorView')))return 'drawings';
 if(params.get('estimatorView')==='assemblies'||params.get('electricalBeta')==='popout')return 'assemblies';
 return 'estimate';
}
export const estimatorPanelLabels={estimate:'Estimate',assemblies:'Assemblies',drawings:'Drawings'};
export function isLegacyEstimator(search){return new URLSearchParams(search).get('estimatorMode')==='legacy';}
export function supportsModernEstimator({environment,flag,division,canEstimate,personal,actorId,document}){
 return estimatorWebAvailable(environment,flag)&&division==='Electrical'&&canEstimate===true&&!personal&&!!actorId&&document?.blankSlateVersion===1;
}
export function isEstimatorWindow(environment,pathname,search,standalone=false,flag){
 const params=new URLSearchParams(search);
 return estimatorWebAvailable(environment,flag)&&/^\/estimates(?:\/[^/]+)?\/?$/.test(pathname)
  && !/^\/estimates\/assemblies\/?$/.test(pathname)
  && !isLegacyEstimator(search)&&(standalone||params.get('estimatorApp')==='1');
}
export function estimatorWindowPath(location,panel,{app=true}={}){
 const params=new URLSearchParams(location.search);
 params.delete('estimatorView');params.delete('electricalBeta');params.delete('estimatorMode');params.delete('estimatorApp');
 if(panel==='legacy')params.set('estimatorMode','legacy');
 else{
  if(app)params.set('estimatorApp','1');
  if(panel==='drawings'||panel==='counter')params.set('estimatorView','drawings');
  if(panel==='assemblies'||panel==='beta')params.set('estimatorView','assemblies');
 }
 const query=params.toString();return location.pathname+(query?'?'+query:'');
}
export const drawingPreviewChannel=key=>key+':drawing-count-preview-v1';
export function drawingCountPreview(active,marks,sheet,dirty){
 if(!active?.id)return {item:'',quantity:null,sheet:String(sheet||''),dirty:!!dirty};
 return {item:String(active.name||'Untitled work item').slice(0,160),
  quantity:marks.filter(m=>m.kind==='marker'&&m.item===active.id).length,sheet:String(sheet||'').slice(0,80),dirty:!!dirty};
}
