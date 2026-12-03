import {canOpenDaybookApp} from './daybook/daybookApp.mjs';
import {
  BarChart3,
  PanelTop,
  Boxes,
  BriefcaseBusiness,
  Calculator,
  CircleDollarSign,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Sparkles,
  Truck,
  Users,
  Wrench,
  Target,
  Puzzle,
  Clock3,
  Download,
} from 'lucide-react';

/**
 * The module registry. One entry per top-level workspace.
 *
 * This is the single source for routing AND navigation, so a module cannot
 * appear in the nav without a route or vice versa.
 *
 * PERMISSIONS
 * `requires`    — every listed flag must be true
 * `requiresAny` — at least one listed flag must be true
 * neither       — any authenticated user
 *
 * Per 04_PRESENTATION_CONTRACT.md, an unauthorized module is OMITTED from the
 * nav array and its route redirects. It is never rendered disabled.
 *
 * `status: 'stub'` means the screen has not been migrated from v2 yet. Swap to
 * 'live' as each module lands. Nothing else needs to change.
 *
 * NOTE FOR RYAN — these gates are starting positions drawn from ARCHITECTURE
 * Section 17 and Section 17a. Confirm before launch:
 *   - jobs is ungated for read, per HANDOFF Entry 146 Decision 1 (any
 *     authenticated user may open any Job; financial values stay gated)
 *   - accounting gates on canViewFinancials
 *   - inventory gates on either inventory flag, since Section 17a keeps
 *     inventory cost open within authorized inventory scope
 */
export const MODULES = [
  {key:'dwelling-load',path:'/dwelling-load',label:'Dwelling Load Calculator',icon:Calculator,requires:['canAccessDeveloper'],status:'live',description:'Owner-private reviewed dwelling service study.'},
  {key:'daybook',path:'/daybook',label:'Daybook',icon:Clock3,developerOrAddon:'daybook',status:'live',description:'Calendar, crew planning and private organization.'},
  { key: 'hq-time', path: '/hq-time', label: 'HQ Time Log', icon: Clock3,
    requires: ['canTrackHqTime'], status: 'live',
    description: 'Developer-accessible record of HQ work and optional focused-time estimates.' },
  {key:'afc',path:'/afc',label:'Available Fault Current',icon:Calculator,requiresAddon:'available_fault_current',status:'live',description:'Shared fault-current studies, reviewed reports and equipment labels.'},
  {key:'electrical-inspections',path:'/electrical-inspections',label:'Electrical Systems Health Inspection',icon:PanelTop,requiresAddon:'electrical_inspection',status:'live',description:'Equipment observations, findings and issued inspection reports.'},
  {key:'install',path:'/install',label:'Install',icon:Download,accessCheck:permissions=>permissions?.canEstimate===true||permissions?.canEditCatalog===true||canOpenDaybookApp(permissions),status:'live'},
  {key:'add-on-tools',path:'/add-on-tools',label:'Add-On Tools',icon:Puzzle,status:'live'},
  {
    key: 'dashboard',
    path: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    status: 'live',
    description: 'Operational pulse across divisions.',
  },
  {
    key: 'inventory',
    path: '/inventory',
    label: 'Inventory',
    icon: Boxes,
    requiresAny: ['canInventoryTransactions', 'canManageInventory', 'canInventoryManager', 'canInventoryAdministrator', 'canEditCatalog', 'canAccessDeveloper'],
    status: 'live',
    description: 'Catalogue, storage, cart, checkout, counts, and the ledger.',
  },
  {
    key: 'jobs',
    path: '/jobs',
    label: 'Jobs',
    icon: BriefcaseBusiness,
    status: 'live',
    description: 'Job register, budgets, schedule, materials, and buyout.',
  },
  {
    key: 'estimates',
    path: '/estimates',
    label: 'Estimates',
    icon: Calculator,
    requiresAny: ['canEstimate', 'canApproveEstimates', 'canSavePersonalWork'],
    status: 'live',
    description: 'Proposals, revisions, and approval snapshots.',
  },
  {
    key: 'employees',
    path: '/employees',
    label: 'Employees',
    icon: Users,
    status: 'live',
    description: 'Your profile, directory, credentials, and assignments.',
  },
  {
    key: 'vehicles',
    path: '/vehicles',
    label: 'Vehicles',
    icon: Truck,
    requires: ['canManageVehicles'],
    status: 'live',
    description: 'Fleet register, assignments, and vehicle stock.',
  },
  {
    key: 'tools',
    path: '/tools',
    label: 'Tools',
    icon: Wrench,
    requires: ['canManageTools'],
    status: 'live',
    description: 'Tool catalogue and custody.',
  },
  {
    key: 'documents',
    path: '/documents',
    label: 'Documents',
    icon: FolderOpen,
    status: 'live',
    description: 'Job documents, versions, and required-document queues.',
  },
  {
    key: 'reports',
    path: '/reports',
    label: 'Reports',
    icon: BarChart3,
    requires: ['canViewReports'],
    status: 'live',
    description: 'Read-only views over authoritative records.',
  },
  {
    key: 'accounting',
    path: '/accounting',
    label: 'Accounting',
    icon: CircleDollarSign,
    requires: ['canViewFinancials'],
    status: 'live',
    description: 'Review queue, pricing controls, and approved exports.',
  },
  { key: 'eos', path: '/eos', label: 'E.O.S', icon: Target,
    requires: ['canManageEos'], status: 'live',
    description: 'Entrepreneurial Operating System management tools.' },
  {
    key: 'silas',
    path: '/silas',
    label: 'Silas',
    icon: Sparkles,
    status: 'live',
    description: 'Permission-aware assistant.',
  },
  {
    key: 'panel-directory',
    path: '/panel-directory',
    label: 'Panel Directory',
    icon: PanelTop,
    requiresAddon: 'panel_directory',
    status: 'live',
    description: 'Electrical panel schedules, directory printing, and audit history.',
  },
  {
    key: 'developer',
    path: '/developer',
    label: 'Developer',
    icon: Settings,
    requires: ['canAccessDeveloper'],
    status: 'live',
    description: 'Accounts, effective access, audit, and diagnostics.',
  },
];

/** Same fail-closed predicate the DataTable uses: `=== true` only. */
export const RETIRED_ADDON_KEYS = Object.freeze(['service_performance']);

export function isModulePermitted(module, permissions) {
  if (module.accessCheck && module.accessCheck(permissions)!==true) return false;
  if (module.developerOrAddon && permissions?.canAccessDeveloper !== true
    && !(permissions?.permissionSource === 'server' && permissions?.canAccessAddon?.(module.developerOrAddon) === true)) return false;
  if (module.requiresAddon && permissions?.canAccessAddon?.(module.requiresAddon) !== true) return false;
  if (module.requires?.length) {
    if (!module.requires.every((flag) => permissions?.[flag] === true)) return false;
  }
  if (module.requiresAny?.length) {
    if (!module.requiresAny.some((flag) => permissions?.[flag] === true)) return false;
  }
  return true;
}

export function permittedModules(permissions) {
  return MODULES.filter((module) => isModulePermitted(module, permissions));
}

/** Presentation groups only: routes and permission gates remain on MODULES. */
export const NAVIGATION_GROUPS = [
  { key: 'dashboard', moduleKey: 'dashboard' },
  { key: 'install', moduleKey: 'install' },
  { key: 'inventory', label: 'Inventory', icon: Boxes, moduleKeys: ['inventory', 'tools'] },
  { key: 'jobs', label: 'Jobs', icon: BriefcaseBusiness, moduleKeys: ['jobs'] },
  { key: 'estimates', label: 'Estimates', icon: Calculator, moduleKeys: ['estimates'] },
  { key: 'employees', label: 'Employees', icon: Users, moduleKeys: ['employees'] },
  { key: 'vehicles', label: 'Vehicles', icon: Truck, moduleKeys: ['vehicles'] },
  { key: 'documents', moduleKey: 'documents' },
  { key: 'reports', moduleKey: 'reports' },
  { key: 'accounting', moduleKey: 'accounting' },
  { key: 'eos', moduleKey: 'eos' },
  { key: 'silas', moduleKey: 'silas' },
  { key: 'add-on-tools', label: 'Add-On Tools', icon: Puzzle, moduleKeys: ['panel-directory','electrical-inspections','afc'] },
  { key: 'developer-tools', label: 'Developer Tools', icon: Clock3, moduleKeys: ['hq-time','daybook'] },
  { key: 'developer', moduleKey: 'developer' },
];

export function permittedNavigationGroups(permissions) {
  const byKey = new Map(permittedModules(permissions).map((module) => [module.key, module]));
  const canUseDepartment = (department) => permissions?.canViewAllDivisions === true
    || permissions?.department === department;
  const groupItems = (group, module) => {
    if (group.key === 'jobs') {
      return [
        { ...module, label: 'Jobs', navigationState: { directoryType: 'jobs' } },
        { ...module, key: 'jobs-service-calls', label: 'Service Calls', navigationState: { directoryType: 'service_calls' } },
      ];
    }
    if (group.key === 'estimates') {
      return [...['Electrical', 'Construction']
        .filter(canUseDepartment)
        .map((department) => ({ ...module, key: `estimates-${department.toLowerCase()}`, label: `${department} Estimates`, navigationState: { department } })),
        {...module,key:'estimates-assemblies',label:'Assembly Library',path:'/estimates/assemblies'}];
    }
    if (group.key === 'employees') {
      const myProfile = { ...module, key: 'employees-my-profile', label: 'My Profile', navigationState: { employeeView: 'mine' } };
      if (permissions?.canManageEmployees !== true) return [myProfile];
      const departmentItems = ['Electrical', 'Construction', 'Admin']
        .filter(canUseDepartment)
        .map((department) => ({ ...module, key: `employees-${department.toLowerCase()}`, label: `${department} Employees`, navigationState: { employeeDepartment: department } }));
      return [myProfile, ...departmentItems];
    }
    if (group.key === 'vehicles') {
      return [
        { ...module, key: 'vehicles-mine', label: 'My Vehicle', navigationState: { vehicleView: 'mine' } },
        { ...module, key: 'vehicles-all', label: 'All Vehicles', navigationState: { vehicleView: 'all' } },
        { ...module, key: 'vehicles-stock', label: 'Stock Vehicles', navigationState: { vehicleView: 'stock' } },
        { ...module, key: 'vehicles-fleet', label: 'General Fleet', navigationState: { vehicleView: 'fleet' } },
      ];
    }
    const displayLabels = { inventory: 'Material Inventory', tools: 'Tool Inventory', 'panel-directory': 'Panel Directory' };
    return [{ ...module, label: displayLabels[module.key] || module.label }];
  };

  return NAVIGATION_GROUPS.flatMap((group) => {
    if (group.moduleKey) {
      const module = byKey.get(group.moduleKey);
      return module ? [{ ...module }] : [];
    }

    const items = (group.moduleKeys || []).map((key) => byKey.get(key)).filter(Boolean)
      .flatMap((module) => groupItems(group, module));
    const module=byKey.get(group.key);
    const defaults={
      employees:{...module,navigationState:{employeeView:'mine'}},
      vehicles:{...module,navigationState:{vehicleView:'mine'}},
      jobs:{...module,navigationState:{directoryType:'jobs'}},
      estimates:{...module,navigationState:{department:permissions.department||permissions.division}},
      'add-on-tools':byKey.get('add-on-tools'),
    };
    return items.length ? [{ key: group.key, label: group.label, icon: group.icon, items,defaultTarget:defaults[group.key]||items[0] }] : [];
  });
}

export function findModule(key) {
  return MODULES.find((module) => module.key === key) ?? null;
}

/** Resolve a module to its presentation group without changing route permissions. */
export function activeNavigationGroup(items, moduleKey) {
  return items.find((item) => item.key === moduleKey || item.items?.some((child) => child.key === moduleKey)) ?? null;
}
