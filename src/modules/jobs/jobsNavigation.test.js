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
