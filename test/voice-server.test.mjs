import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, request as httpRequest } from 'node:http';
import { createApp } from '../src/app.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';
import { createRealtimeProvider, sessionConfig } from '../src/voice/realtime.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';

const offer = 'v=0\r\no=fictional\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
const args = { needs: ['food'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35, has_photo_id: false } };
const event = { name: 'luna_search_resources', call_id: 'call-meal-1', arguments: JSON.stringify(args) };
const config = { apiKey: 'server-only-test-placeholder', model: 'gpt-realtime-2.1', scenarioTime: '2026-11-20T11:00:00-07:00', sessionTtlMs: 300000, maxTools: 8, maxResponses: 20 };

async function setup(overrides = {}) {
  const requests = [];
  const provider = createRealtimeProvider({ ...config, fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return url.endsWith('/hangup') ? new Response(null, { status: 200 }) : new Response('v=0\r\nm=audio 9 test\r\n', { status: 201, headers: { Location: '/v1/realtime/calls/rtc_fixture' } });
  }, ...overrides.provider });
  const luna = overrides.luna || createLuna({ catalog: await loadFixtureCatalog() });
  const sessions = createSessionService({ ...config, provider, luna, ...overrides.sessions });
  return { provider, sessions, requests };
}

test('session setup posts multipart SDP and only Ava tool config with a server-only key', async (t) => {
  const s = await setup(); t.after(() => s.sessions.close());
  const session = await s.sessions.start(offer);
  const request = s.requests[0];
  assert.equal(request.url, 'https://api.openai.com/v1/realtime/calls');
  assert.equal(request.options.headers.Authorization, `Bearer ${config.apiKey}`);
  assert.equal(request.options.headers['OpenAI-Safety-Identifier'].length, 64);
  assert.equal(request.options.body.get('sdp'), offer);
  const payload = JSON.parse(request.options.body.get('session'));
  assert.deepEqual(payload.tools.map((tool) => tool.name), ['luna_search_resources']);
  assert.equal(payload.max_output_tokens, 1000);
  assert.equal(payload.audio.output.voice, 'marin');
  assert(!JSON.stringify(session).includes(config.apiKey));
  assert.equal(session.greeting, 'What can I help you with today?');
});

test('session configuration scopes disabled features and protects source accuracy', () => {
  const payload = sessionConfig(config);
  assert.match(payload.instructions, /Walking and transit routing are unavailable/);
  assert.match(payload.instructions, /Do not invent providers/);
  assert.match(payload.instructions, /application does not save/);
  assert.equal(payload.tools[0].parameters.additionalProperties, false);
});

test('Luna allowlist, JSON schema and envelope block unsupported and malformed tool actions', async (t) => {
  const s = await setup(); t.after(() => s.sessions.close());
  const session = await s.sessions.start(offer);
  for (const bad of [
    { ...event, name: 'save_lead' }, { ...event, name: 'plans_save_with_consent' },
    { ...event, arguments: '{bad JSON' }, { ...event, arguments: { ...args, current_time: 'yesterday' } },
    { ...event, arguments: { ...args, constraints: { age: 'adult' } } }, { ...event, output: { status: 'success' } },
  ]) await assert.rejects(s.sessions.execute(session.id, session.token, bad), (error) => error.status === 400);
  assert.equal(s.sessions.diagnostics().cached_tool_calls, 0);
});

test('session capability prevents cross-session tool calls and ending someone else\'s session', async (t) => {
  const s = await setup(); t.after(() => s.sessions.close());
  const first = await s.sessions.start(offer); const second = await s.sessions.start(offer);
  await assert.rejects(s.sessions.execute(first.id, second.token, event), (error) => error.status === 404);
  await assert.rejects(s.sessions.end(first.id, ''), (error) => error.status === 404);
});

test('tool call promises are deduplicated and changed duplicate payloads are rejected', async (t) => {
  let runs = 0;
  const s = await setup({ luna: { async searchResources() { runs++; return { status: 'no_match', primary: null, candidates: [], sources: [] }; } } });
  t.after(() => s.sessions.close());
  const session = await s.sessions.start(offer);
  const [a, b] = await Promise.all([s.sessions.execute(session.id, session.token, event), s.sessions.execute(session.id, session.token, event)]);
  assert.deepEqual(a, b); assert.equal(runs, 1);
  await assert.rejects(s.sessions.execute(session.id, session.token, { ...event, arguments: { ...args, needs: ['shelter'] } }), (error) => error.status === 409);
});

test('guest help needs no identity or save consent and leaves no history on end', async (t) => {
  const s = await setup(); t.after(() => s.sessions.close());
  const session = await s.sessions.start(offer);
  const result = await s.sessions.execute(session.id, session.token, event);
  assert.equal(result.output.primary.record_id, 'demo-meal-a');
  assert.equal(result.output.status, 'partial');
  assert.deepEqual(await s.sessions.end(session.id, session.token), { ended: true, provider_ended: true });
  assert.deepEqual(s.sessions.diagnostics(), { active_sessions: 0, starting_sessions: 0, cached_tool_calls: 0, stored_transcripts: 0, stored_plans: 0 });
  await assert.rejects(s.sessions.execute(session.id, session.token, event), (error) => error.status === 404);
  assert(s.requests.some((r) => r.url.endsWith('/rtc_fixture/hangup')));
});

test('Luna failure returns no fabricated candidate or recommendation', async (t) => {
  const s = await setup({ luna: { async searchResources() { throw new Error('private upstream detail'); } } });
  t.after(() => s.sessions.close());
  const session = await s.sessions.start(offer);
  const result = await s.sessions.execute(session.id, session.token, event);
  assert.equal(result.output.status, 'error');
  assert.deepEqual(result.output.candidates, []);
  assert.equal(result.output.primary, null);
  assert(!JSON.stringify(result).includes('private upstream detail'));
});

test('browser guests can start concurrent voice and text sessions without a cooldown', async (t) => {
  const { sessions } = await setup({ sessions: { textProvider: {}, maxTools: 1 } });
  t.after(() => sessions.close());
  const guests = await Promise.all(Array.from({ length: 6 }, (_, i) => i % 2 ? sessions.startText() : sessions.start(offer)));
  assert.equal(sessions.diagnostics().active_sessions, 6);
  const [first] = guests;
  await sessions.execute(first.id, first.token, event);
  await assert.rejects(sessions.execute(first.id, first.token, { ...event, call_id: 'new-call' }), (error) => error.status === 429);
  await Promise.all(guests.map(({ id, token }) => sessions.end(id, token)));
  await sessions.start(offer);
  await sessions.startText();
});

test('phone sessions retain capacity and creation limits', async (t) => {
  const { sessions } = await setup({ sessions: { textProvider: {}, maxSessions: 1, creationLimit: 2 } });
  t.after(() => sessions.close());
  for (let i = 0; i < 2; i++) {
    const call = await sessions.startText(undefined, true);
    await assert.rejects(sessions.startText(undefined, true), { code: 'session_limit' });
    await sessions.end(call.id, call.token);
  }
  await assert.rejects(sessions.startText(undefined, true), { code: 'session_limit' });
});

test('expiry calls provider hangup and discards cached guest state', async (t) => {
  const s = await setup({ sessions: { sessionTtlMs: 20 } });
  t.after(() => s.sessions.close());
  await s.sessions.start(offer);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(s.sessions.diagnostics().active_sessions, 0);
  assert(s.requests.some((r) => r.url.endsWith('/hangup')));
});

test('invalid SDP and provider failures are safe and do not leave an active session', async (t) => {
  const s = await setup({ provider: { fetchImpl: async () => new Response('secret or caller text', { status: 401 }) } });
  t.after(() => s.sessions.close());
  await assert.rejects(s.sessions.start('not SDP'), (error) => error.status === 400);
  await assert.rejects(s.sessions.start(offer), (error) => error.status === 502 && !error.message.includes('secret'));
  assert.equal(s.sessions.diagnostics().active_sessions, 0);
  const emptyKey = createRealtimeProvider({ ...config, apiKey: '' });
  await assert.rejects(emptyKey.open(offer, 'test'), (error) => error.status === 503);
});

test('network timeout and incomplete provider response do not masquerade as voice success', async (t) => {
  const s = await setup({ provider: { fetchImpl: async () => { throw new Error('private network detail'); } } });
  t.after(() => s.sessions.close());
  await assert.rejects(s.sessions.start(offer), (error) => error.code === 'provider_unreachable' && !error.message.includes('private'));
  const p = createRealtimeProvider({ ...config, fetchImpl: async () => new Response('v=0\r\n', { status: 201 }) });
  await assert.rejects(p.open(offer, 'test'), (error) => error.code === 'invalid_provider_response');
});

test('HTTP slice exchanges SDP, executes sourced research, enforces origin and clears guests', async (t) => {
  const s = await setup();
  const app = createApp({ sessions: s.sessions, config, catalogKind: 'fictional_fixture' });
  const server = createServer(app).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { await s.sessions.close(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/api/health`, { headers: { Origin: 'https://untrusted.example' } })).status, 403);
  // Native fetch normalizes Host. Raw HTTP exercises the actual rebinding guard.
  const rawStatus = (headers) => new Promise((resolve, reject) => {
    httpRequest(`${base}/api/health`, { headers }, (response) => { response.resume(); resolve(response.statusCode); }).on('error', reject).end();
  });
  assert.equal(await rawStatus({ Host: 'rebound.example' }), 403);
  assert.equal(await rawStatus({ 'Sec-Fetch-Site': 'cross-site' }), 403);
  const signIn = await fetch(`${base}/api/access`, { redirect: 'manual' });
  assert.equal(signIn.status, 303);
  assert.equal(signIn.headers.get('location'), '../');
  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.capabilities.persistence, false);
  assert(!JSON.stringify(health).includes(config.apiKey));
  const start = await fetch(`${base}/api/voice/sessions`, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: offer });
  assert.equal(start.status, 201); const session = await start.json();
  const tool = await fetch(`${base}/api/voice/sessions/${session.id}/tools`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` }, body: JSON.stringify(event) });
  assert.equal(tool.status, 200);
  assert.equal((await tool.json()).output.sources[0].source_id, 'fixture-meal-a-v1');
  assert.equal((await fetch(`${base}/api/voice/sessions/${session.id}/tools`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` }, body: '{invalid' })).status, 400);
  assert.equal((await fetch(`${base}/api/plans`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${base}/api/voice/sessions/${session.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.token}` } })).status, 200);
  assert.equal(s.sessions.diagnostics().active_sessions, 0);
});

test('trusted HTTPS proxy origin works with Basic login and a separate session capability', async (t) => {
  const s = await setup();
  const publicOrigin = 'https://receptionist.nullcorp.dev';
  const app = createApp({ sessions: s.sessions, config: { ...config, publicOrigin }, catalogKind: 'fictional_fixture' });
  const server = createServer(app).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { await s.sessions.close(); await new Promise((resolve) => server.close(resolve)); });
  const request = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = httpRequest(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { Host: 'receptionist.nullcorp.dev', Origin: publicOrigin, Authorization: 'Basic ZmljdGlvbmFsOnRlc3Q=', ...headers },
    }, (res) => { let text = ''; res.on('data', (chunk) => { text += chunk; }); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(text) })); });
    req.on('error', reject); req.end(body);
  });
  assert.equal((await request('/api/health')).status, 200);
  assert.equal((await request('/api/health', { headers: { Origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await request('/api/health', { headers: { Host: 'other.example' } })).status, 403);
  assert.equal((await request('/api/health', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  const start = await request('/api/voice/sessions', { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: offer });
  assert.equal(start.status, 201);
  assert.equal((await request(`/api/voice/sessions/${start.body.id}/tools`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event) })).status, 404);
  const result = await request(`/api/voice/sessions/${start.body.id}/tools`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ava-Session-Token': start.body.token }, body: JSON.stringify(event) });
  assert.equal(result.status, 200);
  assert.equal(result.body.output.primary.record_id, 'demo-meal-a');
  assert.equal((await request(`/api/voice/sessions/${start.body.id}`, { method: 'DELETE', headers: { 'X-Ava-Session-Token': start.body.token } })).status, 200);
});

test('external phone links can open the landing page while APIs, embeds and writes remain guarded', async (t) => {
  const s = await setup();
  const app = createApp({ sessions: s.sessions, config: { ...config, publicOrigin: 'https://receptionist.nullcorp.dev' }, catalogKind: 'fictional_fixture' });
  const server = createServer(app).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { await s.sessions.close(); await new Promise((resolve) => server.close(resolve)); });
  const navigation = { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document' };
  const request = (path, { method = 'GET', headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = httpRequest(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { Host: 'receptionist.nullcorp.dev', ...navigation, ...headers } }, (res) => {
      let body = ''; res.on('data', (chunk) => { body += chunk; }); res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject); req.end();
  });
  for (const headers of [{}, { Origin: 'https://chat.example' }, { Origin: 'null' }]) {
    const page = await request('/', { headers });
    // CI builds the client after tests; an unbuilt client returns the static
    // fallback 404. Neither case should be rejected by the origin middleware.
    assert([200, 404].includes(page.status));
    assert(!page.body.includes('origin_not_allowed'));
  }
  assert.equal((await request('/api/health')).status, 403);
  assert.equal((await request('/api/voice/sessions', { method: 'POST' })).status, 403);
  assert.equal((await request('/', { method: 'POST' })).status, 403);
  assert.equal((await request('/', { headers: { 'Sec-Fetch-Dest': 'iframe' } })).status, 403);
  assert.equal((await request('/', { headers: { 'Sec-Fetch-Mode': 'cors' } })).status, 403);
  assert.equal((await request('/', { headers: { Host: 'rebound.example' } })).status, 403);
  assert.equal(s.requests.length, 0);
});
