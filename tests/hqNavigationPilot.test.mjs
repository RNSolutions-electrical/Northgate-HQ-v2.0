import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryRouter } from 'react-router-dom';
import { estimateRecordUrl } from '../src/modules/estimates/estimatesNavigation.js';
import { jobRecordFromPath, jobRecordUrl } from '../src/modules/jobs/jobsNavigation.js';

test('estimate → linked job → financials traverses one history entry at a time', async () => {
  const estimate = '00000000-0000-4000-8000-000000000001';
  const job = '00000000-0000-4000-8000-000000000002';
  const router = createMemoryRouter([{ path: '*' }], { initialEntries: ['/estimates'] });
  await router.navigate(estimateRecordUrl(estimate, false, 'Electrical'));
  await router.navigate(jobRecordUrl(job));
  await router.navigate(jobRecordUrl(job, 'financials'));
  assert.deepEqual(jobRecordFromPath(router.state.location.pathname), { id: job, tab: 'financials' });
  await router.navigate(-1);
  assert.deepEqual(jobRecordFromPath(router.state.location.pathname), { id: job, tab: 'overview' });
  await router.navigate(-1);
  assert.equal(router.state.location.pathname, `/estimates/${estimate}`);
  await router.navigate(1);
  assert.equal(router.state.location.pathname, jobRecordUrl(job));
  await router.navigate(1);
  assert.equal(router.state.location.pathname, jobRecordUrl(job, 'financials'));
  const refreshed = createMemoryRouter([{ path: '*' }], { initialEntries: [jobRecordUrl(job, 'financials')] });
  assert.deepEqual(jobRecordFromPath(refreshed.state.location.pathname), { id: job, tab: 'financials' });
  router.dispose();
  refreshed.dispose();
});

test('a canceled Back from a dirty estimate can stay on the record', async () => {
  const url = estimateRecordUrl('00000000-0000-4000-8000-000000000001', false, 'Electrical');
  const router = createMemoryRouter([{ path: '*' }], { initialEntries: ['/estimates'] });
  await router.navigate(url);
  router.getBlocker('dirty-estimate', () => true);
  await router.navigate(-1);
  assert.equal(router.state.location.pathname, url.split('?')[0]);
  assert.equal(router.state.blockers.get('dirty-estimate').state, 'blocked');
  router.state.blockers.get('dirty-estimate').reset();
  router.deleteBlocker('dirty-estimate');
  await router.navigate(-1);
  assert.equal(router.state.location.pathname, '/estimates');
  router.dispose();
});
