import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../src/app.mjs';
import { openChannelGates, channelCatalog, channelMeetings } from '../src/resources/channel-gates.mjs';

test('channel overrides require admin authorization, persist, and isolate lookups', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ava-channel-gates-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const secret = 'test-key';
  const hash = createHash('sha256').update(secret).digest('hex');
  const channelGates = await openChannelGates(dir, hash);
  const publicOrigin = 'https://ava.example';
  const server = createApp({ config: { publicOrigin }, channelGates }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/knowledge/channel-gates`;
  const change = (origin, key, data) => fetch(url, {
    method: 'PUT',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Ava-Admin-Key': key },
    body: JSON.stringify(data),
  });
  const meal = { channel: 'sip', key: 'meals', enabled: false };
  assert.equal((await change(publicOrigin, 'bad', meal)).status, 403);
  assert.equal((await change('https://other.example', secret, meal)).status, 403);
  assert.equal((await change(publicOrigin, secret, { ...meal, key: 'other' })).status, 400);
  const replies = await Promise.all([
    change(publicOrigin, secret, meal),
    change(publicOrigin, secret, { channel: 'web', key: 'NA', enabled: false }),
  ]);
  assert(replies.every((response) => response.ok));
  const reopened = await openChannelGates(dir, hash);
  assert.deepEqual(reopened.current(), { web: { NA: false }, sip: { meals: false } });
  const base = { snapshot: async (overrides) => ({ gates: [{ key: 'meals', enabled: overrides.meals ?? true }] }) };
  assert.equal((await channelCatalog(base, () => reopened.current().web).snapshot()).gates[0].enabled, true);
  assert.equal((await channelCatalog(base, () => reopened.current().sip).snapshot()).gates[0].enabled, false);
  const search = { search: (_request, wanted) => [...wanted], resolve: () => ({ fellowship: 'NA' }) };
  const web = channelMeetings(search, () => reopened.current().web);
  const phone = channelMeetings(search, () => reopened.current().sip);
  assert.deepEqual(web.search({}, new Set(['AA', 'NA'])), ['AA']);
  assert.equal(web.resolve('meeting:na'), null);
  assert.deepEqual(phone.search({}, new Set(['NA'])), ['NA']);
});
