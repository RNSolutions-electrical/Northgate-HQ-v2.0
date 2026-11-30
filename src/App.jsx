import {ToolAvailabilityProvider} from './hooks/useToolAvailability.jsx';
import { SignedIn, SignedOut, RedirectToSignIn } from '@clerk/clerk-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { InventoryScanRoute } from './modules/inventory/InventoryWorkspace.jsx';
import { ModuleScreen } from './modules/ModuleScreen.jsx';
import { MODULES } from './modules/registry.js';
import { lazy, Suspense } from 'react';
import { LegacyServiceScorecardRedirect } from './modules/service-calls/LegacyServiceScorecardRedirect.jsx';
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
      <SignedIn>
        <ToolAvailabilityProvider><Routes>
          <Route element={<AppLayout />}>
            <Route path="/estimates">
              <Route index element={<Suspense fallback={<p>Loading estimator...</p>}><WorkbenchRoute /></Suspense>} />
              <Route path="assemblies" element={<Suspense fallback={<p>Loading assemblies...</p>}><WorkbenchRoute libraryOnly /></Suspense>} />
              <Route path="workbench" element={<Suspense fallback={<p>Loading estimator...</p>}><WorkbenchRoute /></Suspense>} />
              <Route path=":estimateId" element={<Suspense fallback={<p>Loading estimator...</p>}><WorkbenchRoute /></Suspense>} />
            </Route>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/scan/location/:locationId" element={<InventoryScanRoute />} />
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
        </Routes></ToolAvailabilityProvider>
      </SignedIn>

      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
    </>
  );
}
