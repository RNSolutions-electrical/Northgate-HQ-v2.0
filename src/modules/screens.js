import { lazy } from 'react';

// Load each workspace only after the router selects it. The route still owns its permission check.
const DwellingLoadWorkspace = lazy(() => import('./dwelling-load/DwellingLoadWorkspace.jsx').then(m => ({ default: m.DwellingLoadWorkspace })));
const DaybookWorkspace = lazy(() => import('./daybook/DaybookWorkspace.jsx').then(m => ({ default: m.DaybookWorkspace })));
const ElectricalInspectionWorkspace = lazy(() => import('./electrical-inspections/ElectricalInspectionWorkspace.jsx').then(m => ({ default: m.ElectricalInspectionWorkspace })));
const AfcWorkspace = lazy(() => import('./afc/AfcWorkspace.jsx').then(m => ({ default: m.AfcWorkspace })));
const DashboardWorkspace = lazy(() => import('./dashboard/DashboardWorkspace.jsx').then(m => ({ default: m.DashboardWorkspace })));
const AddOnToolsWorkspace = lazy(() => import('./addons/AddOnToolsWorkspace.jsx').then(m => ({ default: m.AddOnToolsWorkspace })));
const AccountingWorkspace = lazy(() => import('./accounting/AccountingWorkspace.jsx').then(m => ({ default: m.AccountingWorkspace })));
const DeveloperWorkspace = lazy(() => import('./developer/DeveloperWorkspace.jsx').then(m => ({ default: m.DeveloperWorkspace })));
const DocumentsWorkspace = lazy(() => import('./documents/DocumentsWorkspace.jsx').then(m => ({ default: m.DocumentsWorkspace })));
const EmployeesWorkspace = lazy(() => import('./employees/EmployeesWorkspace.jsx').then(m => ({ default: m.EmployeesWorkspace })));
const EstimatesWorkspace = lazy(() => import('./estimates/EstimatesWorkspace.jsx').then(m => ({ default: m.EstimatesWorkspace })));
const InventoryWorkspace = lazy(() => import('./inventory/InventoryWorkspace.jsx').then(m => ({ default: m.InventoryWorkspace })));
const JobsWorkspace = lazy(() => import('./jobs/JobsWorkspace.jsx').then(m => ({ default: m.JobsWorkspace })));
const ReportsWorkspace = lazy(() => import('./reports/ReportsWorkspace.jsx').then(m => ({ default: m.ReportsWorkspace })));
const PanelDirectoryWorkspace = lazy(() => import('./panel-directory/PanelDirectoryWorkspace.jsx').then(m => ({ default: m.PanelDirectoryWorkspace })));
const SilasWorkspace = lazy(() => import('./silas/SilasWorkspace.jsx').then(m => ({ default: m.SilasWorkspace })));
const ToolsWorkspace = lazy(() => import('./tools/ToolsWorkspace.jsx').then(m => ({ default: m.ToolsWorkspace })));
const VehiclesWorkspace = lazy(() => import('./vehicles/VehiclesWorkspace.jsx').then(m => ({ default: m.VehiclesWorkspace })));
const HqTimeWorkspace = lazy(() => import('./hq-time/HqTimeWorkspace.jsx').then(m => ({ default: m.HqTimeWorkspace })));
const InstallWorkspace = lazy(() => import('./install/InstallWorkspace.jsx'));
const EosWorkspace = lazy(() => import('./eos/EosWorkspace.jsx').then(m => ({ default: m.EosWorkspace })));

export const MODULE_SCREENS = {
  'dwelling-load': DwellingLoadWorkspace,
  daybook: DaybookWorkspace,
  'hq-time': HqTimeWorkspace,
  afc:AfcWorkspace,
  'electrical-inspections':ElectricalInspectionWorkspace,
  'add-on-tools':AddOnToolsWorkspace,
  accounting: AccountingWorkspace,
  dashboard: DashboardWorkspace,
  developer: DeveloperWorkspace,
  documents: DocumentsWorkspace,
  employees: EmployeesWorkspace,
  estimates: EstimatesWorkspace,
  inventory: InventoryWorkspace,
  install: InstallWorkspace,
  jobs: JobsWorkspace,
  reports: ReportsWorkspace,
  'panel-directory': PanelDirectoryWorkspace,
  silas: SilasWorkspace,
  tools: ToolsWorkspace,
  vehicles: VehiclesWorkspace,
  eos: EosWorkspace,
};
