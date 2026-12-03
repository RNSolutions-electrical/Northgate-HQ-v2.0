export const daybookAppAvailable=environment=>['production','staging'].includes(environment);
export function canOpenDaybookApp(permissions){
 return permissions?.permissionSource==='server'
  &&(permissions.canAccessDeveloper===true||permissions.canAccessAddon?.('daybook')===true);
}
export const isDaybookAppRoute=pathname=>/^\/(?:northgate\/)?daybook\/?$/.test(pathname);
export function isDaybookWindow(environment,pathname,search,standalone=false){
 return daybookAppAvailable(environment)&&isDaybookAppRoute(pathname)
  &&(standalone||new URLSearchParams(search).get('daybookApp')==='1');
}
export function daybookManifestFor(environment){
 const prefix=environment==='production'?'/northgate':'';
 const scope=prefix+'/daybook/',assetPath=prefix+'/daybook-app';
 return {
  manifestPath:assetPath+'/manifest.webmanifest',favicon:assetPath+'/favicon.svg',
  manifest:{
   id:scope+'?daybookApp=1',start_url:scope+'?daybookApp=1',scope,display:'standalone',
   name:environment==='staging'?'Northgate HQ Daybook (Staging)':'Northgate HQ Daybook',
   short_name:environment==='staging'?'Daybook Staging':'HQ Daybook',
   description:'Use your private planner, shared crew calendar and Wall View with your Northgate HQ sign-in. Internet required.',
   background_color:'#fbfaf5',theme_color:'#754100',
   icons:[192,512].map(n=>({src:assetPath+'/icon-'+n+'.png',sizes:n+'x'+n,type:'image/png',purpose:'any'})),
  },
 };
}
