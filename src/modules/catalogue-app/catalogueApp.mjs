export const catalogueAppName='Assembly and Material Libraries';
export const catalogueAppRoute='/catalogue/';
export const catalogueAppAvailable=environment=>['production','staging'].includes(environment);
export const isCatalogueAppRoute=pathname=>/^\/(?:northgate\/)?catalogue\/?$/.test(pathname);
export function canOpenCatalogueApp(permissions){
 return permissions?.permissionSource==='server'&&(permissions.canEstimate===true||permissions.canEditCatalog===true);
}
export function canOpenCatalogueAssemblyLibrary(permissions){
 return canOpenCatalogueApp(permissions)&&(permissions.canEstimate===true||permissions.canApproveEstimates===true);
}
export const catalogueAppView=search=>new URLSearchParams(search).get('catalogueView')==='assemblies'?'assemblies':'materials';
export function catalogueAppViewUrl(search,view){
 const params=new URLSearchParams(search);
 if(view==='assemblies')params.set('catalogueView','assemblies');
 else params.delete('catalogueView');
 return catalogueAppRoute+(params.size?'?'+params:'');
}
export function catalogueManifestFor(environment){
 const prefix=environment==='production'?'/northgate':'';
 const assetPath=prefix+'/catalogue-app';
 const scope=prefix+catalogueAppRoute;
 return {
  manifestPath:assetPath+'/manifest.webmanifest',favicon:assetPath+'/favicon.svg',scope,
  manifest:{
   id:scope,name:environment==='production'?catalogueAppName:catalogueAppName+' (Staging)',
   short_name:environment==='production'?catalogueAppName:'HQ Libraries Staging',
   description:'Browse materials and access the shared Assembly Library using your HQ sign-in and permissions. Internet access required.',
   start_url:scope,scope,display:'standalone',background_color:'#f7f9fb',theme_color:'#0b5148',
   icons:[192,512].map(n=>({src:assetPath+'/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
  },
 };
}
