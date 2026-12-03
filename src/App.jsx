import DaybookNotices from './modules/daybook/DaybookNotices.jsx';
import {catalogueAppAvailable,catalogueAppName,catalogueAppRoute} from './modules/catalogue-app/catalogueApp.mjs';
import { WorkspaceLoading } from './components/ui/WorkspaceLoading.jsx';
import { ClerkLoading, SignedIn, SignedOut, RedirectToSignIn } from '@clerk/clerk-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { ModuleScreen } from './modules/ModuleScreen.jsx';
import { MODULES } from './modules/registry.js';
import { lazy, Suspense } from 'react';
import { LegacyServiceScorecardRedirect } from './modules/service-calls/LegacyServiceScorecardRedirect.jsx';
const InventoryScanRoute = lazy(() => import('./modules/inventory/InventoryWorkspace.jsx').then(m => ({ default: m.InventoryScanRoute })));
const CatalogueWorkspace = lazy(() => import('./modules/catalogue-app/CatalogueWorkspace.jsx'));
const WorkbenchRoute = lazy(() => import('./modules/estimates/workbench/WorkbenchRoute.jsx'));

/**
 * App.jsx is routing and auth boundary only.
 *
 * In v2 this file was 13,991 lines and held every module. It stays small here
 * on purpose — if it starts growing, something is being put in the wrong place.
 */
export default function App() {
  return (
    <>
      <ClerkLoading><WorkspaceLoading label="Checking sign-in…" centered /></ClerkLoading>
      <SignedIn>
        <DaybookNotices>
        <Routes>
          {catalogueAppAvailable(import.meta.env.VITE_APP_ENV||'production')&&<Route path={catalogueAppRoute} element={<Suspense fallback={<WorkspaceLoading label={'Opening '+catalogueAppName+'…'} />}><CatalogueWorkspace /></Suspense>} />}
          <Route element={<AppLayout />}>
            <Route path="/estimates">
              <Route path="assemblies" element={<Suspense fallback={<WorkspaceLoading label="Opening Assemblies…" />}><WorkbenchRoute libraryOnly /></Suspense>} />
              <Route path="workbench" element={<Suspense fallback={<WorkspaceLoading label="Opening Estimates…" />}><WorkbenchRoute /></Suspense>} />
              {/* Keep the directory mounted when entering a record in the same estimate scope. */}
              <Route path=":estimateId?" element={<Suspense fallback={<WorkspaceLoading label="Opening Estimates…" />}><WorkbenchRoute /></Suspense>} />
            </Route>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/scan/location/:locationId" element={<Suspense fallback={<WorkspaceLoading label="Opening Inventory…" />}><InventoryScanRoute /></Suspense>} />
            {/* Retired add-on bookmarks use the canonical Jobs workflow and its permissions. */}
            <Route path="/service-performance/*" element={<LegacyServiceScorecardRedirect />} />
            {MODULES.map((module) => (
              <Route
                key={module.key}
                path={`${module.path}/*`}
                element={<ModuleScreen moduleKey={module.key} />}
              />
            ))}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
        </DaybookNotices>
      </SignedIn>

      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  );
}
