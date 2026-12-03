export const catalogueAppRoute='/catalogue/';
export const catalogueAppAvailable=environment=>['production','staging'].includes(environment);
export const isCatalogueAppRoute=pathname=>/^\/(?:northgate\/)?catalogue\/?$/.test(pathname);
export function canOpenCatalogueApp(permissions){
 return permissions?.permissionSource==='server'&&(permissions.canEstimate===true||permissions.canEditCatalog===true);
}
export function catalogueManifestFor(environment){
 const prefix=environment==='production'?'/northgate':'';
 const assetPath=prefix+'/catalogue-app';
 const scope=prefix+catalogueAppRoute;
 return {
  manifestPath:assetPath+'/manifest.webmanifest',favicon:assetPath+'/favicon.svg',scope,
  manifest:{
   id:scope,name:environment==='production'?'Northgate Material Catalogue':'Northgate Material Catalogue (Staging)',
   short_name:environment==='production'?'HQ Catalogue':'HQ Catalogue Staging',
   description:'Browse and manage Northgate HQ material records using your HQ sign-in. Internet access required.',
   start_url:scope,scope,display:'standalone',background_color:'#f7f9fb',theme_color:'#0b5148',
   icons:[192,512].map(n=>({src:assetPath+'/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
  },
 };
}
