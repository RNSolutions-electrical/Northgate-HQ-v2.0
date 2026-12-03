import {daybookAppAvailable,daybookManifestFor,isDaybookAppRoute} from './modules/daybook/daybookApp.mjs';
import {catalogueManifestFor,catalogueAppAvailable,isCatalogueAppRoute} from './modules/catalogue-app/catalogueApp.mjs';
import React, { lazy, Suspense } from 'react';
import { estimatorWebAvailable, estimatorManifestFor } from './modules/estimates/app/estimatorApp.mjs';
import ReactDOM from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App.jsx';
import { validateRuntimeEnvironment } from './lib/environmentContract.mjs';
import './styles/tokens.css';
import './styles/base.css';
import './styles/primitives.css';

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const appEnvironment = validateRuntimeEnvironment(import.meta.env, import.meta.env.DEV);

if (appEnvironment === 'staging') document.title = '[STAGING] Northgate HQ';
if (estimatorWebAvailable(appEnvironment,import.meta.env.VITE_ELECTRICAL_BETA)&&/^\/(?:northgate\/)?estimates(?:\/|$)/.test(window.location.pathname)){
  const {manifestPath,favicon}=estimatorManifestFor(appEnvironment);
  const link=document.createElement('link');link.rel='manifest';link.href=manifestPath;
  link.dataset.estimatorManifest='';document.head.append(link);
  const icon=document.createElement('link');icon.rel='icon';icon.type='image/svg+xml';icon.href=favicon;icon.dataset.estimatorFavicon='';document.head.append(icon);
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();window.__hqEstimatorInstallPrompt=event;});
}

if (catalogueAppAvailable(appEnvironment)&&isCatalogueAppRoute(window.location.pathname)){
  const {manifestPath,favicon,manifest}=catalogueManifestFor(appEnvironment);
  const link=document.createElement('link');link.rel='manifest';link.href=manifestPath;link.dataset.catalogueManifest='';document.head.append(link);
  const icon=document.createElement('link');icon.rel='icon';icon.type='image/svg+xml';icon.href=favicon;document.head.append(icon);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',manifest.theme_color);
  document.title=manifest.name;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();window.__hqCatalogueInstallPrompt=event;});
}

// Only the authenticated planner entry has Daybook install metadata. Public door
// forms and the privacy-filtered wall entry keep their existing routing.
if (daybookAppAvailable(appEnvironment)&&isDaybookAppRoute(window.location.pathname)){
  const {manifestPath,favicon,manifest}=daybookManifestFor(appEnvironment);
  const link=document.createElement('link');link.rel='manifest';link.href=manifestPath;link.dataset.daybookManifest='';document.head.append(link);
  const icon=document.createElement('link');icon.rel='icon';icon.type='image/svg+xml';icon.href=favicon;document.head.append(icon);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',manifest.theme_color);
  document.title=manifest.name;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();window.__hqDaybookInstallPrompt=event;});
}

if (appEnvironment === 'development') document.title = '[DEVELOPMENT] Northgate HQ';

if (!clerkPublishableKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY');
}

const configuredBasePath = import.meta.env.VITE_BASE_PATH || '/northgate';
const normalizedBasePath = configuredBasePath.replace(/\/$/, '');
const currentPath = window.location.pathname;
const basename =
  normalizedBasePath && (
    currentPath === normalizedBasePath ||
    currentPath.startsWith(`${normalizedBasePath}/`)
  )
    ? normalizedBasePath
    : undefined;

const DoorForm = lazy(() => import('./modules/daybook/DaybookDoorForm.jsx'));
const Wall = lazy(() => import('./modules/daybook/DaybookWall.jsx'));
const routes = [{ path: '*', element: <App /> }];
const daybookWallAvailable = ['production', 'staging'].includes(appEnvironment);
if (daybookWallAvailable) routes.unshift({
  path: '/daybook/wall',
  element: <Suspense fallback={<p>Opening Daybook Wall View…</p>}><Wall /></Suspense>,
});
if (daybookWallAvailable) routes.unshift({
  path: '/daybook/request',
  element: <Suspense fallback={<p>Opening request form…</p>}><DoorForm /></Suspense>,
});
const router = createBrowserRouter(routes, { basename });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {daybookWallAvailable && (currentPath.replace(/\/$/,'') === (basename || '')+'/daybook/request')
      ? <RouterProvider router={router} />
      : <ClerkProvider publishableKey={clerkPublishableKey}><RouterProvider router={router} /></ClerkProvider>}
  </React.StrictMode>,
);
