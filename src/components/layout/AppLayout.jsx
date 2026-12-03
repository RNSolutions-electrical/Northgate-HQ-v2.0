import {canOpenDaybookApp,isDaybookWindow,daybookManifestFor} from '../../modules/daybook/daybookApp.mjs';
import {isEstimatorWindow} from '../../modules/estimates/app/estimatorApp.mjs';
import '../../modules/estimates/app/estimator-app.css';
import { WorkspaceLoading } from '../ui/WorkspaceLoading.jsx';
import { UserButton, useClerk, useAuth } from '@clerk/clerk-react';
import { Bell, MessageSquarePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FeedbackDrawer } from '../feedback/FeedbackDrawer.jsx';
import { useDevelopmentDisplayPreferences, useIncompleteHighlightPreference } from '../../hooks/useIncompleteHighlight.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { permittedModules, permittedNavigationGroups } from '../../modules/registry.js';
import { AppShell } from './AppShell.jsx';
import {CalculatorProvider} from '../calculator/Calculator.jsx';
import { StatePanel } from '../ui/StatePanel.jsx';
import {canCorrectInventoryData} from '../../modules/inventory/dataCorrectionAccess.js';
import { DiagnosticsProvider } from '../ui/Diagnostics.jsx';
import {reviewTaskPath,useReviewTasks} from '../../hooks/useReviewTasks.js';
import { dashboardSections, dashboardSectionFromSearch, dashboardSectionUrl } from '../../modules/dashboard/dashboardNavigation.js';
import { inventorySectionFromSearch, visibleInventorySections } from '../../modules/inventory/inventoryNavigation.js';
import { JOB_DIRECTORY_SECTIONS, jobDirectorySectionFromSearch, jobDirectorySectionUrl } from '../../modules/jobs/jobsNavigation.js';
import { estimatesSectionFromLocation, estimatesSectionUrl, visibleEstimatesSections } from '../../modules/estimates/estimatesNavigation.js';
import { employeeNavigationState, employeeSectionFromLocation, visibleEmployeeSections } from '../../modules/employees/employeesNavigation.js';
import { VEHICLE_WORKSPACE_SECTIONS, vehicleNavigationState, vehicleSectionFromLocation } from '../../modules/vehicles/vehiclesNavigation.js';
import { DOCUMENT_WORKSPACE_SECTIONS, documentsSectionFromSearch, documentsSectionUrl } from '../../modules/documents/documentsNavigation.js';
import { REPORT_WORKSPACE_SECTIONS, reportsSectionFromSearch, reportsSectionUrl } from '../../modules/reports/reportsNavigation.js';
import { ACCOUNTING_WORKSPACE_SECTIONS, accountingSectionFromSearch, accountingSectionUrl } from '../../modules/accounting/accountingNavigation.js';

/**
 * Composes the shell around whichever module route is active.
 *
 * Nav items are the permitted set only. An unauthorized module is absent from
 * the array — never rendered disabled. See 04_PRESENTATION_CONTRACT.md §4.
 */
export function AppLayout() {
  const {userId}=useAuth();
  const { signOut } = useClerk();
  const permissions = usePermissions();
  const [highlightIncomplete] = useIncompleteHighlightPreference();
  const { highlightDevelopment, showUiTerminology, highlightUndefinedUi, showDiagnostics } = useDevelopmentDisplayPreferences();
  const diagnosticsEnabled = permissions.permissionSource === 'server' && permissions.canAccessDeveloper === true && showDiagnostics;
  const navigate = useNavigate();
  const location = useLocation();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [notificationsOpen,setNotificationsOpen]=useState(false);
  const [inventoryReviewCount, setInventoryReviewCount] = useState(null);
  const [jobsNavState, setJobsNavState] = useState({ show: true, counts: {} });
  const [estimatesNavVisible, setEstimatesNavVisible] = useState(true);
  const [documentsNavCounts, setDocumentsNavCounts] = useState({});
  const reviewTasks=useReviewTasks(permissions.permissionSource==='server');

  useEffect(() => {
    document.documentElement.classList.toggle('ng-highlight-incomplete', permissions.canAccessDeveloper === true && highlightIncomplete);
    document.documentElement.classList.toggle('ng-highlight-development', diagnosticsEnabled && highlightDevelopment);
    document.documentElement.classList.toggle('ng-hide-development', !diagnosticsEnabled);
    document.documentElement.classList.toggle('ng-show-ui-terminology', permissions.canAccessDeveloper && showUiTerminology);
    document.documentElement.classList.toggle('ng-highlight-undefined-ui', permissions.canAccessDeveloper && highlightUndefinedUi);
    return () => {
      document.documentElement.classList.remove('ng-highlight-incomplete');
      document.documentElement.classList.remove('ng-highlight-development');
      document.documentElement.classList.remove('ng-hide-development');
      document.documentElement.classList.remove('ng-show-ui-terminology');
      document.documentElement.classList.remove('ng-highlight-undefined-ui');
    };
  }, [highlightIncomplete, highlightDevelopment, diagnosticsEnabled, permissions.canAccessDeveloper, showUiTerminology, highlightUndefinedUi]);

  if (permissions.isLoading) {
    return (
      <div className="ng-boot">
        <WorkspaceLoading label="Checking your access…" />
      </div>
    );
  }

  if (permissions.error) {
    return (
      <div className="ng-boot">
        <StatePanel
          tone="danger"
          eyebrow="Northgate HQ"
          title="Could not confirm your access"
          description="Your permissions could not be loaded, so nothing is shown. Refresh, or contact a Developer if this continues."
        />
      </div>
    );
  }

  if(permissions.canEstimate&&isEstimatorWindow(import.meta.env.VITE_APP_ENV||'production',location.pathname,location.search,window.matchMedia('(display-mode: standalone)').matches,import.meta.env.VITE_ELECTRICAL_BETA)){
    const directory=/^\/estimates\/?$/.test(location.pathname);
    return <main>{directory&&<header className="est-app-head"><strong>Northgate Estimator</strong><small>{import.meta.env.VITE_APP_ENV==='staging'?'STAGING · Test data only':'Production · Live estimate data'}</small></header>}
      <div className="est-app-content"><Outlet context={{setInventoryReviewCount,setJobsNavState,setEstimatesNavVisible,setDocumentsNavCounts}} /></div>
      {!directory&&<footer className="est-app-footer">{import.meta.env.VITE_APP_ENV==='staging'?'STAGING · Test data only':'Production · Live estimate data'}</footer>}</main>;
  }
  const appEnvironment=import.meta.env.VITE_APP_ENV||'production';
  if(canOpenDaybookApp(permissions)&&isDaybookWindow(appEnvironment,location.pathname,location.search,window.matchMedia('(display-mode: standalone)').matches)){
    const hqRoot=daybookManifestFor(appEnvironment).manifest.scope.replace(/daybook\/$/,'');
    return <main><header className="est-app-head"><div><small>{appEnvironment==='staging'?'STAGING · Daybook test data':'Northgate HQ · Daybook app'}</small> <a href={hqRoot} target="_blank" rel="noopener noreferrer">Open full HQ</a></div><UserButton/></header>
      <div className="est-app-content"><Outlet /></div></main>;
  }

  const modules = permittedModules(permissions);
  const activeKey = modules.find((module) =>
    location.pathname.startsWith(module.path),
  )?.key;

  const navItems = permittedNavigationGroups(permissions);
  const activeModule = modules.find((module) => module.key === activeKey);
  const dashboardNavigation = activeKey === 'dashboard' ? dashboardSections(permissions) : null;
  const activeDashboardSection = dashboardNavigation ? dashboardSectionFromSearch(location.search, permissions) : null;
  const inventoryNavigation = activeKey === 'inventory'
    ? visibleInventorySections(permissions, { diagnostics: diagnosticsEnabled }).map(section =>
      section.key === 'stock_reviews' ? { ...section, badge: inventoryReviewCount || null } : section)
    : null;
  const activeInventorySection = inventoryNavigation
    ? location.state?.reviewMode && location.state?.reviewDestinationKey === 'catalogue_stock'
      ? 'stock_reviews'
      : inventorySectionFromSearch(location.search, permissions, { diagnostics: diagnosticsEnabled })
    : null;
  const jobsNavigation = activeKey === 'jobs' && jobsNavState.show
    ? JOB_DIRECTORY_SECTIONS.map(section => ({ ...section, badge: jobsNavState.counts[section.key] || null }))
    : null;
  const activeJobsSection = jobsNavigation ? jobDirectorySectionFromSearch(location.search) : null;
  const estimatesNavigation = activeKey === 'estimates' && estimatesNavVisible ? visibleEstimatesSections(permissions) : null;
  const activeEstimatesSection = estimatesNavigation
    ? estimatesSectionFromLocation(location.pathname, location.search, permissions, location.state)
    : null;
  const employeesNavigation = activeKey === 'employees' ? visibleEmployeeSections(permissions) : null;
  const activeEmployeesSection = employeesNavigation ? employeeSectionFromLocation(location.state, permissions) : null;
  const vehiclesNavigation = activeKey === 'vehicles' ? VEHICLE_WORKSPACE_SECTIONS : null;
  const activeVehiclesSection = vehiclesNavigation ? vehicleSectionFromLocation(location.state) : null;
  const documentsNavigation = activeKey === 'documents'
    ? DOCUMENT_WORKSPACE_SECTIONS.map((section) => ({ ...section, badge: documentsNavCounts[section.key] ?? null }))
    : null;
  const activeDocumentsSection = documentsNavigation ? documentsSectionFromSearch(location.search) : null;
  const reportsNavigation = activeKey === 'reports' ? REPORT_WORKSPACE_SECTIONS : null;
  const activeReportsSection = reportsNavigation ? reportsSectionFromSearch(location.search) : null;
  const accountingNavigation = activeKey === 'accounting' ? ACCOUNTING_WORKSPACE_SECTIONS : null;
  const activeAccountingSection = accountingNavigation ? accountingSectionFromSearch(location.search) : null;

  return (
      <CalculatorProvider userId={userId} environment={import.meta.env.VITE_APP_ENV||'production'}><DiagnosticsProvider permissions={permissions} enabled={showDiagnostics}>
      <AppShell
      eyebrow="HEADQUARTERS"
      title="Northgate"
      buildLabel="v3.0"
      navItems={navItems}
      activeWorkspace={activeKey}
      activeWorkspaceLabel={activeModule?.label ?? 'Workspace'}
      dashboardNavigation={dashboardNavigation}
      activeDashboardSection={activeDashboardSection}
      inventoryNavigation={inventoryNavigation}
      activeInventorySection={activeInventorySection}
      jobsNavigation={jobsNavigation}
      activeJobsSection={activeJobsSection}
      estimatesNavigation={estimatesNavigation}
      activeEstimatesSection={activeEstimatesSection}
      employeesNavigation={employeesNavigation}
      activeEmployeesSection={activeEmployeesSection}
      activeEmployeesDepartment={activeEmployeesSection === 'directory' ? location.state?.employeeDepartment?.toLowerCase() : null}
      vehiclesNavigation={vehiclesNavigation}
      activeVehiclesSection={activeVehiclesSection}
      documentsNavigation={documentsNavigation}
      activeDocumentsSection={activeDocumentsSection}
      reportsNavigation={reportsNavigation}
      activeReportsSection={activeReportsSection}
      accountingNavigation={accountingNavigation}
      activeAccountingSection={activeAccountingSection}
      onAccountingSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate(accountingSectionUrl(sectionKey));
      }}
      onReportsSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate(reportsSectionUrl(sectionKey));
      }}
      onDocumentsSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate(documentsSectionUrl(sectionKey));
      }}
      onVehiclesSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate('/vehicles', { state: vehicleNavigationState(sectionKey) });
      }}
      onEmployeesSectionSelect={(sectionKey, childKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate('/employees', { state: employeeNavigationState(sectionKey, childKey) });
      }}
      onEstimatesSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate(estimatesSectionUrl(sectionKey), {
          state: { department: location.state?.department ?? permissions.department ?? permissions.division, reviewMode: sectionKey === 'review' },
        });
      }}
      onJobsSectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        navigate(jobDirectorySectionUrl(sectionKey), { replace: true });
      }}
      onInventorySectionSelect={(sectionKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        const params = new URLSearchParams(location.search);
        params.set('view', sectionKey);
        if (!['cart', 'count', 'stock'].includes(sectionKey)) {
          params.delete('scanBinId');
          params.delete('scanBinCode');
        }
        const targetUrl = `/inventory?${params.toString()}`;
        if (`${location.pathname}${location.search}` !== targetUrl) navigate(targetUrl);
      }}
      onDashboardSectionSelect={(sectionKey, childKey) => {
        if (!document.dispatchEvent(new Event('northgate:before-navigate', { cancelable: true }))) return;
        const targetUrl = dashboardSectionUrl(sectionKey, childKey);
        if (`${location.pathname}${location.search}${location.hash}` === targetUrl && childKey) {
          document.getElementById(childKey)?.scrollIntoView({ block: 'start' });
          return;
        }
        navigate(targetUrl);
      }}
      workspaceResetKey={location.state?.workspaceHomeKey ?? location.pathname}
      onBack={() => {if(document.dispatchEvent(new Event('northgate:before-navigate',{cancelable:true})))navigate(-1);}}
      onDashboard={() => {if(document.dispatchEvent(new Event('northgate:before-navigate',{cancelable:true})))navigate('/dashboard');}}
      onWorkspaceHome={() => {
        if(!document.dispatchEvent(new Event('northgate:before-navigate',{cancelable:true})))return;
        if (!activeModule) {
          navigate('/dashboard');
          return;
        }
        const workspaceHomeKey = Date.now();
        const defaultTarget=navItems.find(item=>item.key===activeModule.key)?.defaultTarget;
        if(defaultTarget?.path){navigate(defaultTarget.path,{state:{...defaultTarget.navigationState,workspaceHomeKey}});return;}
        const navigationState = activeModule.key === 'jobs'
          ? { directoryType: 'jobs', openJobsDirectory: workspaceHomeKey, workspaceHomeKey }
          : { workspaceHomeKey };
        navigate(activeModule.path, { state: navigationState });
      }}
      onOpenWorkspace={(selection) => {
        if(!document.dispatchEvent(new Event('northgate:before-navigate',{cancelable:true})))return;
        const key = typeof selection === 'string' ? selection : selection?.key;
        const requested=typeof selection==='string'?navItems.find(item=>item.key===key)?.defaultTarget:selection;
        if(requested?.path){
          navigate(requested.path,{state:{...requested.navigationState,workspaceHomeKey:Date.now()}});
          return;
        }
        const targetKey = selection?.path ? selection.key.replace(/-(service-calls|electrical|construction|admin|my-profile)$/, '') : key;
        const target = modules.find((module) => module.key === targetKey)
          ?? modules.find((module) => module.key === key)
          ?? navItems.find((item) => item.key === key)?.items?.[0];
        if (!target) return;
        const navigationState = selection?.navigationState
          ?? (target.key === 'jobs' ? { directoryType: 'jobs', openJobsDirectory: Date.now() } : undefined);
        navigate(target.path, navigationState ? { state: navigationState } : undefined);
      }}
      identitySummary={{
        role: permissions.role,
        division: permissions.department ?? 'No department',
      }}
      feedbackControl={(
        <button type="button" className="ng-shell__feedback-button" onClick={() => setFeedbackOpen(true)}>
          <MessageSquarePlus aria-hidden="true" />
          <span>Provide Feedback</span>
        </button>
      )}
      profileControl={(
        <>
          <button type="button" className="secondary-button" onClick={() => signOut({ redirectUrl: '/' })}>
            Sign out
          </button>
          <UserButton afterSignOutUrl="/" />
        </>
      )}
      notificationControl={(
        <div className="ng-shell__notification-control">
          <button type="button" className="ng-shell__notice-button" aria-label={`${reviewTasks.items.length} review notifications`} aria-expanded={notificationsOpen} onClick={()=>setNotificationsOpen(value=>!value)}>
            <Bell aria-hidden="true" />{reviewTasks.items.length?<span className="ng-shell__notification-count">{reviewTasks.items.length}</span>:null}
          </button>
          {notificationsOpen?<div className="ng-shell__notification-menu" role="dialog" aria-label="Review notifications">
            <div><strong>Needs review</strong><button type="button" onClick={reviewTasks.reload}>Refresh</button></div>
            {reviewTasks.items.map(task=><button type="button" key={task.destination_id} onClick={()=>{setNotificationsOpen(false);navigate(reviewTaskPath(task),{state:{reviewDestinationId:task.destination_id,reviewDestinationKey:task.destination_key,reviewMode:true}});}}><strong>{task.task_type}</strong><span>{task.title}</span><small>{task.submitted_by_name} · {task.scope_label||'Company'}</small></button>)}
            {!reviewTasks.isLoading&&!reviewTasks.items.length?<p>No pending review tasks.</p>:null}
            {reviewTasks.error?<p role="alert">Notifications could not be loaded.</p>:null}
          </div>:null}
        </div>
      )}
      >
        {canCorrectInventoryData(permissions)&&<StatePanel tone="warning" compact title="Developer Data Correction enabled" description="Temporary audited inventory correction access. History and stock safeguards remain enforced. Revoke in Developer → Permissions before official rollout." />}
        <Outlet context={{ setInventoryReviewCount, setJobsNavState, setEstimatesNavVisible, setDocumentsNavCounts }} />
      </AppShell>
      <FeedbackDrawer open={feedbackOpen} onClose={() => setFeedbackOpen(false)} pagePath={location.pathname} />
    </DiagnosticsProvider></CalculatorProvider>
  );
}
