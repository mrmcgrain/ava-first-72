import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { publishMeetingSnapshot } from '../scripts/publish-meeting-snapshot.mjs';

test('the Phoenix refresh swaps the snapshot only after both feeds pass validation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ava-meetings-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, 'meetings.json');
  const original = await readFile(new URL('../catalog/phoenix-meetings.json', import.meta.url), 'utf8');
  await writeFile(output, original);
  const fresh = JSON.parse(original);
  const now = Math.max(...fresh.sources.map((source) => Date.parse(source.fetched_at))) + 8 * 86400_000;
  for (const source of fresh.sources) source.fetched_at = new Date(now).toISOString();

  const failed = structuredClone(fresh);
  Object.assign(failed.sources[1], { status: 'failed', meetings: [], normalized_count: 0, rejected_count: 0 });
  await assert.rejects(publishMeetingSnapshot(output, failed, now));
  assert.equal(await readFile(output, 'utf8'), original);

  const incomplete = structuredClone(fresh);
  const source = incomplete.sources[0];
  source.meetings = source.meetings.slice(0, 1);
  source.normalized_count = source.meetings.length + source.rejected_count;
  await assert.rejects(publishMeetingSnapshot(output, incomplete, now), /Unsafe refresh/);
  assert.equal(await readFile(output, 'utf8'), original);

  await publishMeetingSnapshot(output, fresh, now);
  assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), fresh);
});

test('official NA service areas supplement city coverage while preserving physical and fellowship gates', async () => {
  const { createMeetingSearch } = await import('../src/luna/search-meetings.mjs');
  const snapshot = JSON.parse(await readFile(new URL('../catalog/phoenix-meetings.json', import.meta.url), 'utf8'));
  const source = snapshot.sources.find((record) => record.key === 'arizona-na');
  const now = Date.parse(source.fetched_at) + 60_000;
  const base = source.meetings.find((row) => row.format === 'in_person' && row.address && row.city === 'Phoenix');
  const tomorrow = new Date(now - 7 * 3600_000 + 86400_000).getUTCDay();
  const cases = [
    { sourceMeetingId: 'test-east-valley', service_area_id: '1192', format: 'hybrid' },
    { sourceMeetingId: 'test-other-area', service_area_id: '1198' },
    { sourceMeetingId: 'test-online', service_area_id: '1192', format: 'online' },
    { sourceMeetingId: 'test-missing-address', service_area_id: '1192', address: null },
  ];
  // Synthetic locality keeps this test independent of future directory changes.
  source.meetings.push(...cases.map((row) => ({ ...base, city: 'Test Venue City', dayOfWeek: tomorrow, ...row })));
  source.normalized_count += cases.length;
  const search = createMeetingSearch(snapshot, () => now);
  const request = { origin: { description: 'Test Venue City, AZ', confidence: 'caller_reported' }, meeting_window: 'tomorrow' };
  const result = search.search(request, new Set(['NA']));
  assert.equal(result.candidates.length, 1);
  assert.match(result.candidates[0].id, /test-east-valley/);
  assert.equal(result.candidates[0].format, 'hybrid');
  assert.equal(search.search(request, new Set(['AA'])).status, 'needs_location');
});
