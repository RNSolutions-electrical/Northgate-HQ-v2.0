import React, { lazy, Suspense } from 'react';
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

const Wall = lazy(() => import('./modules/daybook/DaybookWall.jsx'));
const routes = [{ path: '*', element: <App /> }];
if (appEnvironment === 'staging') routes.unshift({
  path: '/daybook/wall',
  element: <Suspense fallback={<p>Opening Daybook Wall View…</p>}><Wall /></Suspense>,
});
const router = createBrowserRouter(routes, { basename });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={clerkPublishableKey}>
      <RouterProvider router={router} />
    </ClerkProvider>
  </React.StrictMode>,
);
