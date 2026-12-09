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
