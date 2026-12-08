import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { createTextProvider } from '../src/voice/text.mjs';

test('text chat uses the protected Luna flow, preserves follow-up context and never opens voice', async (t) => {
  const config = { apiKey: 'test-key', backendModel: 'test-model', fictional: true, scenarioTime: '2026-11-20T11:00:00-07:00' };
  const args = { needs: ['meals'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35, has_photo_id: false } };
  const call = { type: 'function_call', call_id: 'meal_call', name: 'luna_search_resources', arguments: JSON.stringify(args) };
  const reasoning = { type: 'reasoning', id: 'rs_test', encrypted_content: 'opaque-test', summary: [] };
  const requests = [];
  const textProvider = createTextProvider({ ...config, fetchImpl: async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(init.body);
    requests.push(body);
    assert.equal(body.store, false);
    assert.equal(body.model, config.backendModel);
    assert.deepEqual(body.tools.map((tool) => tool.name), ['luna_search_resources']);
    const output = requests.length === 1 ? [reasoning, call]
      : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Practice Table A is fictional.' }] }];
    return Response.json({ status: 'completed', output });
  } });
  const voiceProvider = { open: () => assert.fail('text must not open voice'), hangup: () => assert.fail('text must not hang up voice') };
  const catalog = await loadFixtureCatalog();
  const sessions = createSessionService({ ...config, provider: voiceProvider, textProvider, luna: createLuna({ catalog, scenarioTime: config.scenarioTime }) });
  const server = createApp({ config, sessions, catalogKind: catalog.kind }).listen(0, '127.0.0.1');
  t.after(async () => { await sessions.close(); server.close(); });
  await new Promise((resolve) => server.once('listening', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}/api`;
  const opened = await fetch(`${endpoint}/text/sessions`, { method: 'POST' });
  assert.equal(opened.status, 201);
  const { id, token, answerSdp } = await opened.json();
  assert.equal(answerSdp, undefined);
  const send = (message, capability = token) => fetch(`${endpoint}/text/sessions/${id}/messages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ava-Session-Token': capability },
    body: JSON.stringify({ message }),
  });
  assert.equal((await send('Feed me', 'wrong')).status, 404);
  assert.equal((await send(' '.repeat(2001))).status, 400);
  const response = await send('I need lunch near Civic Space Park and I am 35.');
  assert.equal(response.status, 200);
  const firstReply = await response.json();
  assert.equal(firstReply.reply, 'Practice Table A is fictional.');
  assert.equal(firstReply.result.primary.record_id, 'demo-meal-a');
  assert.deepEqual(requests[1].input.slice(1, 3), [reasoning, call]);
  assert.equal(requests[1].input[3].call_id, call.call_id);
  assert.equal((await send('What about photo ID?')).status, 200);
  assert.equal(requests[2].input.at(-1).content, 'What about photo ID?');
  assert.equal(requests[2].input.at(-2).role, 'assistant');
  const headers = { 'X-Ava-Session-Token': token };
  assert.equal((await fetch(`${endpoint}/voice/sessions/${id}`, { method: 'DELETE', headers })).status, 404);
  assert.deepEqual(await (await fetch(`${endpoint}/text/sessions/${id}`, { method: 'DELETE', headers })).json(), { ended: true });
  assert.equal((await send('Are you there?')).status, 404);
  assert.equal(sessions.diagnostics().active_sessions, 0);
});
