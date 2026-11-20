import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fixturePath, createFixtureCatalog, loadFixtureCatalog } from '../src/resources/catalog.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { searchRequestSchema } from '../src/luna/contracts.mjs';

export const request = { needs: ['meals'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35, has_photo_id: false, mobility: 'walking', max_walk_minutes: 20 } };
const data = async () => JSON.parse(await readFile(fixturePath, 'utf8'));
const search = async (snapshot, input = request, scenarioTime) => createLuna({ catalog: createFixtureCatalog(snapshot), scenarioTime }).searchResources(input);

test('Luna returns a source-backed fictional primary and backup, with no invented route', async () => {
  const result = await createLuna({ catalog: await loadFixtureCatalog() }).searchResources(request);
  assert.equal(result.status, 'partial');
  assert.equal(result.primary.record_id, 'demo-meal-a');
  assert.equal(result.backup.record_id, 'demo-meal-b');
  assert.equal(result.routing.status, 'unavailable');
  assert.deepEqual(result.routing.legs, []);
  assert.equal(result.scenario_time, '2026-11-20T11:00:00-07:00');
  for (const candidate of result.candidates) {
    assert.equal(candidate.fictional, true);
    assert.equal(candidate.screening.status, 'eligible_by_record');
    assert.equal(candidate.screening.reachability, 'unknown');
    assert(result.sources.some((s) => s.record_id === candidate.id && s.source_id === candidate.source.id));
  }
  assert(result.uncertainties.some((u) => u.includes('Do not call or travel')));
});

test('all loaded categories remain discoverable without a priority-category enum', async () => {
  const snapshot = await data();
  snapshot.categories.push({ key: 'library-access', label: 'Library access', aliases: ['books'] });
  snapshot.resources[0].categories = ['library-access'];
  const result = await search(snapshot, { ...request, needs: ['books'] });
  assert.equal(result.candidates.length, 1);
  assert.equal(result.primary.record_id, 'demo-meal-a');
  assert.deepEqual(result.matched_categories, ['library-access']);
});

test('empty catalog and unknown category produce no recommendation', async () => {
  for (const snapshot of [{ schema_version: 1, fictional: true, categories: [], resources: [] }, await data()]) {
    const result = await search(snapshot, { ...request, needs: ['unloaded assistance'] });
    assert.equal(result.status, 'no_match');
    assert.equal(result.primary, null);
    assert.equal(result.backup, null);
    assert.deepEqual(result.candidates, []);
    assert.deepEqual(result.sources, []);
  }
});

test('closed intake and expired service dates are excluded using Phoenix time', async () => {
  const snapshot = await data();
  const afterCutoff = await search(snapshot, request, '2026-11-20T13:30:00-07:00');
  assert.equal(afterCutoff.status, 'no_match');
  assert(afterCutoff.excluded.every((r) => r.reasons.includes('intake_closed')));
  const expired = await search(snapshot, request, '2026-11-23T11:00:00-07:00');
  assert.equal(expired.status, 'no_match');
  assert(expired.excluded.every((r) => r.reasons.includes('outside_reviewed_service_dates')));
});

test('intake before opening is labeled rather than described as open', async () => {
  const result = await search(await data(), request, '2026-11-20T09:30:00-07:00');
  assert(result.candidates.every((c) => c.screening.intake_status === 'not_yet_open'));
});

test('unknown age asks clarification and does not assert a primary', async () => {
  const result = await search(await data(), { ...request, constraints: { mobility: 'walking' } });
  assert.equal(result.primary, null);
  assert.equal(result.backup, null);
  assert(result.candidates.every((c) => c.screening.status === 'unknown'));
  assert(result.uncertainties.some((u) => u.includes('at least 18')));
});

test('age mismatch and missing required photo ID do not produce a match', async () => {
  const snapshot = await data();
  snapshot.resources[1].eligibility.photo_id_required = true;
  const result = await search(snapshot, { ...request, constraints: { age: 16, has_photo_id: false } });
  assert.equal(result.status, 'no_match');
  assert(result.excluded.some((r) => r.reasons.includes('required_id_missing')));
});

test('unreviewed and disputed records are excluded without asserting provider closure', async () => {
  const snapshot = await data();
  snapshot.resources[0].review.status = 'pending';
  snapshot.resources[1].review.disputed = true;
  const result = await search(snapshot);
  assert.equal(result.primary, null);
  assert.equal(result.status, 'no_match');
  assert.deepEqual(result.excluded.map((r) => r.reasons[0]), ['not_reviewed', 'disputed_pending_review']);
});

test('no eligible backup is stated explicitly', async () => {
  const snapshot = await data();
  snapshot.resources.pop();
  const result = await search(snapshot);
  assert.equal(result.backup, null);
  assert(result.uncertainties.some((u) => u.includes('No eligible reviewed backup')));
});

test('catalog rejects real records, invalid windows and missing provenance', async () => {
  const original = await data();
  for (const change of [
    (s) => { s.resources[0].fictional = false; },
    (s) => { s.resources[0].intake.cutoff = '09:00'; },
    (s) => { delete s.resources[0].source; },
    (s) => { s.resources[0].contact.phone = '602-123-4567'; },
  ]) {
    const snapshot = structuredClone(original); change(snapshot);
    assert.throws(() => createFixtureCatalog(snapshot));
  }
});

test('tool requests reject fabricated clock, extra fields and malformed constraints', () => {
  assert.equal(searchRequestSchema.safeParse({ ...request, current_time: '2026-11-20T10:00:00Z' }).success, false);
  assert.equal(searchRequestSchema.safeParse({ ...request, constraints: { age: '35' } }).success, false);
  assert.equal(searchRequestSchema.safeParse({ ...request, needs: [] }).success, false);
});
