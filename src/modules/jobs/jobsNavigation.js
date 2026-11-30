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

const JOB_SLUGS = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function jobNumberSlug(number) {
  const slug = String(number ?? '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
  return slug.length <= 120 && !JOB_IDS.test(slug) ? slug : '';
}

export function jobRecordUrl(id, tab = 'overview') {
  const suffix = JOB_TABS.get(tab);
  if ((!JOB_IDS.test(id) && !(id && jobNumberSlug(id) === id)) || suffix === undefined) return null;
  return `/jobs/${id}${suffix ? `/${suffix}` : ''}`;
}

export function jobRecordFromPath(pathname) {
  const match = /^\/jobs\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname);
  if (!match) return null;
  const key = match[1].toLowerCase();
  const tab = [...JOB_TABS].find(([, slug]) => slug === (match[2] ?? ''))?.[0] ?? null;
  if (JOB_IDS.test(key)) return { id: key, tab };
  if (key.length > 120 || !JOB_SLUGS.test(key)) return null;
  return { slug: key, tab };
}

export function jobNumberWithAddress(number, address) {
  return String(number ?? '').trim() || String(address ?? '').trim() || null;
}

function readableJobSlug(job) {
  return jobNumberSlug(jobNumberWithAddress(job?.job_number, job?.address_line1));
}

function jobsWithSlug(jobs, slug) {
  return jobs.filter((job) => !job.archived_at && job.job_type !== 'service_call' && readableJobSlug(job) === slug);
}

export function resolveJobRecordId(route, jobs) {
  if (route?.id) return route.id;
  if (!route?.slug) return '';
  const matches = jobsWithSlug(jobs, route.slug);
  return matches.length === 1 ? matches[0].id : '';
}

export function jobRouteKey(job, jobs) {
  const slug = readableJobSlug(job);
  const matches = slug ? jobsWithSlug(jobs, slug) : [];
  return matches.length === 1 && matches[0].id === job.id ? slug : job?.id;
}
