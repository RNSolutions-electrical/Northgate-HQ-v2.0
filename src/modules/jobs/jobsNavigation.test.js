import assert from 'node:assert/strict';
import test from 'node:test';
import { JOB_DIRECTORY_SECTIONS, jobDirectorySectionFromSearch, jobDirectorySectionUrl, jobDirectoryTitle } from './jobsNavigation.js';

test('Jobs rail mirrors the existing directory filters', () => {
  assert.deepEqual(JOB_DIRECTORY_SECTIONS.map(({ key }) => key), ['active', 'on_hold', 'complete', 'cancelled', 'all']);
  assert.equal(jobDirectorySectionFromSearch(''), 'active');
  assert.equal(jobDirectorySectionFromSearch('?view=complete'), 'complete');
  assert.equal(jobDirectorySectionFromSearch('?view=unknown'), 'active');
  assert.equal(jobDirectorySectionUrl('on_hold'), '/jobs?view=on_hold');
  assert.equal(jobDirectoryTitle('active'), 'Active Jobs');
  assert.equal(jobDirectoryTitle('all'), 'All Jobs');
  assert.equal(jobDirectoryTitle('on_hold', 'service_calls'), 'On Hold Service Calls');
});

test('project overview and financials are stable direct routes', async () => {
  const { jobRecordFromPath, jobRecordUrl } = await import('./jobsNavigation.js');
  const id = '00112233-4455-6677-8899-aabbccddeeff';
  assert.equal(jobRecordUrl(id), `/jobs/${id}`);
  assert.equal(jobRecordUrl(id, 'financials'), `/jobs/${id}/financials`);
  assert.deepEqual(jobRecordFromPath(jobRecordUrl(id, 'financials')), { id, tab: 'financials' });
  assert.deepEqual(jobRecordFromPath(jobRecordUrl(id, 'change_orders')), { id, tab: 'change_orders' });
  assert.deepEqual(jobRecordFromPath(`/jobs/${id}/unknown`), { id, tab: null });
  assert.equal(jobRecordFromPath('/jobs'), null);
  assert.equal(jobRecordUrl('../other', 'financials'), null);
  assert.equal(jobRecordUrl(id, 'materials'), null);
});

test('job number URLs are readable; legacy IDs, missing numbers and collisions are safe', async () => {
  const { jobNumberSlug, jobRecordFromPath, jobRecordUrl, jobRouteKey, resolveJobRecordId } = await import('./jobsNavigation.js');
  const id = '00112233-4455-6677-8899-aabbccddeeff';
  const otherId = '00112233-4455-6677-8899-aabbccddeefd';
  const job = { id, job_number: '112 N East', job_type: 'project' };
  const other = { id: otherId, job_number: '112-N. East', job_type: 'project' };
  assert.equal(jobNumberSlug(' 112 N. East - '), '112-n-east');
  assert.equal(jobNumberSlug(id), '');
  assert.equal(jobRouteKey(job, [job]), '112-n-east');
  for (const tab of ['details', 'assignments', 'buyout', 'financials']) {
    const path = jobRecordUrl(jobRouteKey(job, [job]), tab);
    assert.equal(path, '/jobs/112-n-east/' + tab);
    assert.equal(resolveJobRecordId(jobRecordFromPath(path), [job]), id);
    assert.equal(resolveJobRecordId(jobRecordFromPath(path), []), '');
    assert.equal(resolveJobRecordId(jobRecordFromPath(path), [job, other]), '');
    assert.equal(resolveJobRecordId(jobRecordFromPath(jobRecordUrl(id, tab)), [job, other]), id);
  }
  assert.equal(jobRouteKey(job, [job, other]), id);
  assert.equal(jobRouteKey(job, [job, { ...other, archived_at: '2026-11-30' }]), '112-n-east');
  assert.equal(jobRouteKey({ id }, []), id);
  assert.equal(jobRecordFromPath('/jobs/../financials'), null);
});

test('address is an editable job-number default, not an override', async () => {
  const { jobNumberWithAddress, jobRecordFromPath, jobRouteKey, resolveJobRecordId } = await import('./jobsNavigation.js');
  const id = '00112233-4455-6677-8899-aabbccddeeff';
  const job = { id, job_number: '', address_line1: '112 N East Street' };
  assert.equal(jobNumberWithAddress(' 2401 ', job.address_line1), '2401');
  assert.equal(jobNumberWithAddress('   ', job.address_line1), '112 N East Street');
  assert.equal(jobNumberWithAddress('', '  '), null);
  assert.equal(jobRouteKey(job, [job]), '112-n-east-street');
  assert.equal(resolveJobRecordId(jobRecordFromPath('/jobs/112-n-east-street/financials'), [job]), id);
  const collision = { id: '00112233-4455-6677-8899-aabbccddeef0', job_number: '112-N-East-Street' };
  assert.equal(jobRouteKey(job, [job, collision]), id);
});

test('all eight Financials V2 sections have explicit, round-trippable job URLs', async () => {
  const { JOB_FINANCIAL_SECTIONS, jobRecordFromPath, jobRecordUrl, resolveJobRecordId } = await import('./jobsNavigation.js');
  const id = '00112233-4455-6677-8899-aabbccddeeff';
  const job = { id, job_number: 'Toro-Electrical', job_type: 'project' };
  const slugs = ['overview', 'detailed-budget', 'sales-budget', 'execution-budget', 'sov-billing', 'change-orders', 'forecasts', 'history'];
  assert.deepEqual(JOB_FINANCIAL_SECTIONS.map(([, , slug]) => slug), slugs);
  for (const [key, , slug] of JOB_FINANCIAL_SECTIONS) {
    const path = '/jobs/toro-electrical/financials/' + slug;
    assert.equal(jobRecordUrl('toro-electrical', 'financials', key), path);
    const route = jobRecordFromPath(path + '/');
    assert.deepEqual(route, { slug: 'toro-electrical', tab: 'financials', financialSection: key });
    assert.equal(resolveJobRecordId(route, [job]), id);
    assert.equal(resolveJobRecordId(route, []), '');
    assert.deepEqual(jobRecordFromPath(jobRecordUrl(id, 'financials', key)), { id, tab: 'financials', financialSection: key });
  }
  assert.deepEqual(jobRecordFromPath('/jobs/toro-electrical/financials'), { slug: 'toro-electrical', tab: 'financials' });
  assert.equal(jobRecordFromPath('/jobs/toro-electrical/financials/not-a-section'), null);
  assert.equal(jobRecordFromPath('/jobs/toro-electrical/financials/forecasts/extra'), null);
  assert.equal(jobRecordFromPath('/jobs/toro-electrical/billing/history'), null);
  assert.equal(jobRecordUrl('toro-electrical', 'billing', 'history'), null);
  assert.equal(jobRecordUrl('toro-electrical', 'financials', 'unlisted'), null);
});

test('Financials section navigation keeps the job and restores its intended view from history', async () => {
  const { createMemoryRouter } = await import('react-router-dom');
  const { jobRecordFromPath, jobRecordUrl } = await import('./jobsNavigation.js');
  const slug = 'toro-electrical';
  const router = createMemoryRouter([{ path: '*' }], { initialEntries: [jobRecordUrl(slug)] });
  const route = () => jobRecordFromPath(router.state.location.pathname);
  try {
    await router.navigate(jobRecordUrl(slug, 'financials', 'forecast'));
    await router.navigate(jobRecordUrl(slug, 'financials', 'sov'));
    assert.equal(route().financialSection, 'sov');
    await router.navigate(-1);
    assert.deepEqual(route(), { slug, tab: 'financials', financialSection: 'forecast' });
    await router.navigate(-1);
    assert.deepEqual(route(), { slug, tab: 'overview' });
    await router.navigate(2);
    assert.deepEqual(route(), { slug, tab: 'financials', financialSection: 'sov' });
  } finally {
    router.dispose();
  }
});
