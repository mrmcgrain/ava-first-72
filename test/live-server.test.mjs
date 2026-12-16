import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveProvider, liveSessionConfig } from '../src/voice/live.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';

const offer = 'v=0\r\nm=audio 9 test\r\n';
const config = { apiKey: 'fake-server-only-key', model: 'gpt-live-1.1', backendModel: 'gpt-6-sol', scenarioTime: '2026-11-20T11:00:00-07:00' };

test('Live opens JSON WebRTC with separate prompts, scoped Luna tools and no recording', async (t) => {
  const requests = [];
  const provider = createLiveProvider({ ...config, fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return url.endsWith('/hangup') ? new Response(null, { status: 200 }) : Response.json({ session: { id: 'live_fixture-v2' }, transport: { type: 'webrtc', sdp: offer } }, { status: 201 });
  } });
  const sessions = createSessionService({ provider, luna: createLuna({ catalog: await loadFixtureCatalog() }) });
  t.after(() => sessions.close());
  const session = await sessions.start(offer);
  assert.equal(requests[0].url, 'https://api.openai.com/v1/live/sessions');
  const body = JSON.parse(requests[0].options.body);
  assert.deepEqual(body.transport, { type: 'webrtc', sdp: offer });
  assert.equal(body.session.model, 'gpt-live-1.1');
  assert.equal(body.session.delegation.responses.model, 'gpt-6-sol');
  assert.equal(body.session.store, false);
  assert.equal(body.session.audio.output.voice, 'marin');
  assert.equal(body.session.safety_identifier.length, 64);
  assert.match(body.session.instructions, /Delegate to the backend/);
  assert.match(body.session.delegation.responses.instructions, /Do not invent providers/);
  assert.deepEqual(body.session.delegation.responses.tools.map((tool) => tool.name), ['luna_search_resources']);
  assert(!body.session.client.data_channel.allowed_client_events.includes('session.update'));
  assert.equal(session.protocol, 'live');
  assert(!JSON.stringify(session).includes(config.apiKey));
  assert(!JSON.stringify(session).includes('live_fixture'));
  const output = await sessions.execute(session.id, session.token, { name: 'luna_search_resources', call_id: 'test_lookup', arguments: { needs: ['food'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35, has_photo_id: false } } });
  assert.equal(output.output.primary.record_id, 'demo-meal-a');
  assert.equal((await sessions.end(session.id, session.token)).provider_ended, true);
  assert.equal(requests.at(-1).url, 'https://api.openai.com/v1/live/sessions/live_fixture-v2/hangup');
  assert.equal(sessions.diagnostics().active_sessions, 0);
});

test('Live backend retains real source, assignment and transit confirmation policies', () => {
  const session = liveSessionConfig({ ...config, fictional: false, transitEnabled: true }, 'safe-id');
  assert.deepEqual(session.delegation.responses.tools.map((tool) => tool.name), ['luna_search_resources', 'luna_plan_journey']);
  assert.match(session.delegation.responses.instructions, /confirmed physical office|confirm the assigned physical office/);
  assert.match(session.delegation.responses.instructions, /confirm_locations=false/);
  assert.match(session.instructions, /caller-confirmed intake deadline/);
  assert(!session.input[0].content[0].text.includes('fictional'));
  assert.equal(liveSessionConfig({ ...config, fictional: false }).delegation.responses.tools.length, 1);
  assert.match(session.instructions, /Speak all address parts aloud, expand AZ to Arizona, and read the ZIP digits individually/);
  assert.match(session.delegation.responses.instructions, /Include the complete address field verbatim/);
});

test('Live failures are sanitized and a malformed connection is hung up when possible', async () => {
  await assert.rejects(createLiveProvider({ apiKey: '' }).open(offer), (error) => error.status === 503);
  const rejected = createLiveProvider({ ...config, fetchImpl: async () => new Response('private upstream content', { status: 401 }) });
  await assert.rejects(rejected.open(offer), (error) => error.code === 'provider_rejected' && !error.message.includes('private'));
  const offline = createLiveProvider({ ...config, fetchImpl: async () => { throw new Error('private error'); } });
  await assert.rejects(offline.open(offer), (error) => error.code === 'provider_unreachable' && !error.message.includes('private'));
  const urls = [];
  const malformed = createLiveProvider({ ...config, fetchImpl: async (url) => {
    urls.push(url);
    return url.endsWith('/hangup') ? new Response(null, { status: 200 }) : Response.json({ session: { id: 'live_orphan' }, transport: { type: 'webrtc', sdp: 'invalid' } });
  } });
  await assert.rejects(malformed.open(offer), (error) => error.code === 'invalid_provider_response');
  assert(urls.at(-1).endsWith('/live_orphan/hangup'));
  assert.equal(await malformed.hangup('../unsafe'), false);
});

test('initial listening context distinguishes a spoken station from city alone only for real transit', () => {
  const opening = options => liveSessionConfig(options,'safe-id').input[0].content[0].text;
  const real = opening({ fictional:false, transitEnabled:true });
  assert.match(real,/Greyhound in Phoenix/);
  assert.match(real,/only a city/);
  assert.match(real,/Wait for the answer/);
  assert.match(real,/unless the caller names or confirms it/);
  assert.match(real,/Never supply an unheard landmark/);
  assert.doesNotMatch(opening({ fictional:true, transitEnabled:true }),/Greyhound/);
  assert.doesNotMatch(opening({ fictional:false, transitEnabled:false }),/Greyhound/);
});
