export const JOB_DIRECTORY_SECTIONS = [
  { key: 'active', label: 'Active Jobs', description: 'Currently active.' },
  { key: 'on_hold', label: 'On Hold', description: 'Paused jobs.' },
  { key: 'complete', label: 'Completed', description: 'Completed jobs.' },
  { key: 'cancelled', label: 'Cancelled', description: 'Cancelled jobs.' },
  { key: 'all', label: 'All Jobs', description: 'All available jobs.' },
];

export function jobDirectorySectionFromSearch(search) {
  const requested = new URLSearchParams(search).get('view');
  return JOB_DIRECTORY_SECTIONS.some(({ key }) => key === requested) ? requested : 'active';
}

export function jobDirectorySectionUrl(sectionKey) {
  return `/jobs?view=${encodeURIComponent(sectionKey)}`;
}

export function jobDirectoryTitle(sectionKey, directoryType = 'jobs') {
  const label = JOB_DIRECTORY_SECTIONS.find(({ key }) => key === sectionKey)?.label ?? 'Active Jobs';
  const status = label.replace(/ Jobs$/, '');
  return `${status} ${directoryType === 'service_calls' ? 'Service Calls' : 'Jobs'}`;
}

// Project workspace URLs are distinct from the service-call sub-workspace.
const JOB_TABS = new Map([
  ['overview', ''], ['details', 'details'], ['assignments', 'assignments'],
  ['buyout', 'buyout'], ['transactions', 'transactions'], ['financials', 'financials'],
  ['billing', 'billing'], ['change_orders', 'change-orders'], ['documents', 'documents'],
  ['permits', 'permits'], ['schedule', 'schedule'], ['history', 'history'],
]);
const JOB_IDS = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function jobRecordUrl(id, tab = 'overview') {
  const slug = JOB_TABS.get(tab);
  if (!JOB_IDS.test(id) || slug === undefined) return null;
  return `/jobs/${id}${slug ? `/${slug}` : ''}`;
}

export function jobRecordFromPath(pathname) {
  const match = /^\/jobs\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname);
  if (!match || !JOB_IDS.test(match[1])) return null;
  return {
    id: match[1],
    tab: [...JOB_TABS].find(([, slug]) => slug === (match[2] ?? ''))?.[0] ?? null,
  };
}
