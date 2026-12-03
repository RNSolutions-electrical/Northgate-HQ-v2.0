import {daybookAppAvailable,daybookManifestFor,canOpenDaybookApp} from '../daybook/daybookApp.mjs';
import {estimatorManifestFor,estimatorWebAvailable} from '../estimates/app/estimatorApp.mjs';
import {catalogueAppAvailable,catalogueAppName,catalogueManifestFor,canOpenCatalogueApp} from '../catalogue-app/catalogueApp.mjs';

export function installableHQApps({environment,estimatorFlag,permissions}){
 if(permissions?.permissionSource!=='server')return [];
 const result=[];
 const estimator=estimatorManifestFor(environment).manifest;
 if(permissions.canEstimate===true&&(permissions.canViewAllDivisions===true||(permissions.department||permissions.division)==='Electrical')&&estimatorWebAvailable(environment,estimatorFlag))result.push({
  id:'estimator',label:'Electrical Estimator',description:'Estimate, Assemblies, and Drawings in an app window using your HQ estimate data.',href:estimator.start_url,icon:estimator.icons[0].src,installLabel:'Install Estimator App',
 });
 const catalogue=catalogueManifestFor(environment).manifest;
 if(canOpenCatalogueApp(permissions)&&catalogueAppAvailable(environment))result.push({
  id:'catalogue',label:catalogueAppName,description:'Browse materials and open the shared Assembly Library in one window, with your existing HQ permissions.',href:catalogue.start_url,icon:catalogue.icons[0].src,installLabel:'Install '+catalogueAppName,
 });
 const daybook=daybookManifestFor(environment).manifest;
 if(canOpenDaybookApp(permissions)&&daybookAppAvailable(environment))result.push({
  id:'daybook',label:'Daybook',description:'Open your planner, crew calendar and Wall View in a Daybook window. Existing permissions still apply.',href:daybook.start_url,icon:daybook.icons[0].src,installLabel:'Install Daybook App',
 });
 return result;
}
