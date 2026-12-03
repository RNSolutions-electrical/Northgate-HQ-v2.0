export const estimatorManifestPath='/estimator-app/manifest.webmanifest';
export const estimatorManifest={
 id:'/estimates/?estimatorApp=1',name:'Northgate Electrical Estimator (Staging)',short_name:'HQ Estimator',
 description:'Northgate HQ Electrical estimating workspace, staging test only.',
 start_url:'/estimates/?division=Electrical&estimatorApp=1',scope:'/estimates/',
 display:'standalone',background_color:'#f7f9fb',theme_color:'#203748',
 icons:[192,512].map(n=>({src:'/estimator-app/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
};
export function isEstimatorWindow(environment,pathname,search,standalone=false){
 const params=new URLSearchParams(search);
 return environment==='staging'&&/^\/estimates(?:\/[^/]+)?\/?$/.test(pathname)
  && !/^\/estimates\/assemblies\/?$/.test(pathname)
  && (standalone||params.get('estimatorApp')==='1');
}
export function estimatorWindowPath(location,panel){
 const params=new URLSearchParams(location.search);
 params.set('estimatorApp','1');
 params.delete('estimatorView');params.delete('electricalBeta');
 if(panel==='counter')params.set('estimatorView','counter');
 if(panel==='beta')params.set('electricalBeta','popout');
 return location.pathname+'?'+params.toString();
}
export const drawingPreviewChannel=key=>key+':drawing-count-preview-v1';
export function drawingCountPreview(active,marks,sheet,dirty){
 if(!active?.id)return {item:'',quantity:null,sheet:String(sheet||''),dirty:!!dirty};
 return {item:String(active.name||'Untitled work item').slice(0,160),
  quantity:marks.filter(m=>m.kind==='marker'&&m.item===active.id).length,sheet:String(sheet||'').slice(0,80),dirty:!!dirty};
}
