import assert from 'node:assert/strict';
import test from 'node:test';
import { VoiceClient } from '../web/src/voice-client.mjs';

function setup({ mediaDevices, fetchImpl } = {}) {
  const sent = []; const states = []; const errors = []; const transcripts = []; const results = [];
  const channels = []; const tracks = []; const requests = [];
  class Channel extends EventTarget {
    readyState = 'open';
    send(value) { sent.push(JSON.parse(value)); }
    close() { this.readyState = 'closed'; this.dispatchEvent(new Event('close')); }
    emit(event) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(event) })); }
  }
  class Peer {
    connectionState = 'new';
    createDataChannel() { this.channel = new Channel(); channels.push(this.channel); return this.channel; }
    addTrack() {}
    async createOffer() { return { type: 'offer', sdp: 'v=0\r\nm=audio 9 test\r\n' }; }
    async setLocalDescription(offer) { this.localDescription = offer; }
    async setRemoteDescription(answer) { assert.equal(answer.type, 'answer'); this.channel.dispatchEvent(new Event('open')); }
    close() { this.connectionState = 'closed'; this.onconnectionstatechange?.(); }
  }
  const session = { id: 'guest-1', token: 'ephemeral-test-capability', answerSdp: 'v=0\r\n', greeting: 'What can I help you with today?', expiresAt: Date.now() + 300_000, maxResponses: 20 };
  const defaultFetch = async (url, options) => {
    requests.push({ url, options });
    if (options.method === 'DELETE') return Response.json({ ended: true, provider_ended: true });
    if (url.endsWith('/tools')) return Response.json({ output: { status: 'partial', fictional: true, primary: { record_id: 'demo-meal-a' }, candidates: [], sources: [{ record_id: 'demo-meal-a', source_id: 'fixture-meal-a-v1' }] } });
    return Response.json(session, { status: 201 });
  };
  const client = new VoiceClient({
    onState: (s) => states.push(s), onError: (e) => errors.push(e), onTranscript: (t) => transcripts.push(t), onResult: (r) => results.push(r), onResearch() {}, onAudioBlocked() {},
    audioElement: { autoplay: false, srcObject: null, play: async () => {}, pause() {} },
    fetchImpl: fetchImpl || defaultFetch,
    mediaDevices: mediaDevices || { async getUserMedia() { const track = { stopped: false, stop() { this.stopped = true; } }; tracks.push(track); return { getTracks: () => [track], getAudioTracks: () => [track] }; } },
    PeerConnection: Peer,
  });
  return { client, session, sent, states, errors, transcripts, results, channels, tracks, requests, defaultFetch };
}

const toolCall = { type: 'function_call', name: 'luna_search_resources', call_id: 'call-1', arguments: JSON.stringify({ needs: ['food'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35 } }) };
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('default fetch keeps the global receiver required by browser fetch', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = function () { assert.equal(this, globalThis); return Promise.resolve(Response.json({ ok: true })); };
    const client = new VoiceClient({});
    assert.deepEqual(await client.api('/api/health'), { ok: true });
  } finally { globalThis.fetch = original; }
});

test('subpath requests keep private HTTP login credentials separate from guest capabilities', async () => {
  const requests = [];
  const client = new VoiceClient({ basePath: '/ava-first-72/', fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return Response.json({ ended: true });
  } });
  await client.api('/api/voice/sessions/guest-1', { method: 'DELETE', session: { token: 'private-guest-capability' } });
  assert.equal(requests[0].url, '/ava-first-72/api/voice/sessions/guest-1');
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.equal(requests[0].options.headers['X-Ava-Session-Token'], 'private-guest-capability');
  assert.equal(requests[0].options.headers.Authorization, undefined);
});

test('microphone protocol greets, relays Luna results exactly once, and continues after response done', async (t) => {
  const s = setup(); t.after(() => s.client.stop());
  await s.client.start();
  assert.deepEqual(s.states, ['connecting', 'live']);
  assert.equal(s.requests[0].options.headers['Content-Type'], 'application/sdp');
  assert.equal(s.sent[0].type, 'response.create');
  const channel = s.channels[0];
  channel.emit({ type: 'response.created' });
  channel.emit({ type: 'response.function_call_arguments.done', ...toolCall });
  assert.equal(s.requests.filter((r) => r.url.endsWith('/tools')).length, 0);
  channel.emit({ type: 'response.done', response: { output: [toolCall] } });
  await tick();
  const output = s.sent.find((e) => e.item?.type === 'function_call_output');
  assert.equal(output.item.call_id, 'call-1');
  assert.equal(JSON.parse(output.item.output).sources[0].source_id, 'fixture-meal-a-v1');
  assert.equal(s.sent.at(-1).type, 'response.create');
  channel.emit({ type: 'response.done', response: { output: [toolCall] } });
  await tick();
  assert.equal(s.requests.filter((r) => r.url.endsWith('/tools')).length, 1);
  channel.emit({ type: 'response.output_audio_transcript.done', transcript: 'This is a practice meal record.', item_id: 'ava-1' });
  channel.emit({ type: 'response.output_audio_transcript.done', transcript: 'This is a practice meal record.', item_id: 'ava-1' });
  assert.equal(s.transcripts.length, 1);
  assert.equal(s.requests.some((r) => r.url.includes('transcript')), false);
  await s.client.stop();
  assert(s.tracks.every((track) => track.stopped));
  assert.equal(s.results.at(-1), null);
});

test('microphone permission denial returns an actionable error without opening a paid session', async () => {
  const s = setup({ mediaDevices: { async getUserMedia() { throw Object.assign(new Error('denied'), { name: 'NotAllowedError' }); } } });
  await s.client.start();
  assert.equal(s.states.at(-1), 'error');
  assert(s.errors.some((error) => error.includes('Microphone permission was denied')));
  assert.equal(s.requests.length, 0);
});

test('cancel during permission prompt stops a late microphone stream', async () => {
  let resolve;
  const permission = new Promise((r) => { resolve = r; });
  const track = { stopped: false, stop() { this.stopped = true; } };
  const s = setup({ mediaDevices: { getUserMedia: () => permission } });
  const start = s.client.start();
  await s.client.stop();
  resolve({ getTracks: () => [track] });
  await start;
  assert.equal(track.stopped, true);
  assert.equal(s.requests.length, 0);
  assert.equal(s.states.at(-1), 'ended');
});

test('cancel during pending SDP setup closes a late-created remote session', async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let s;
  s = setup({ fetchImpl: async (url, options) => options.method === 'DELETE' ? s.defaultFetch(url, options) : pending });
  const start = s.client.start();
  await tick();
  await s.client.stop();
  release(Response.json(s.session));
  await start;
  assert.equal(s.requests.filter((r) => r.options.method === 'DELETE').length, 1);
  assert(s.tracks.every((track) => track.stopped));
  assert.equal(s.states.includes('live'), false);
});

test('tool network errors return explicit failure to Ava without fabricated findings', async (t) => {
  let s;
  s = setup({ fetchImpl: async (url, options) => url.endsWith('/tools') ? Promise.reject(new Error('offline')) : s.defaultFetch(url, options) });
  t.after(() => s.client.stop());
  await s.client.start();
  s.channels[0].emit({ type: 'response.done', response: { output: [toolCall] } });
  await tick();
  const output = JSON.parse(s.sent.find((e) => e.item?.type === 'function_call_output').item.output);
  assert.equal(output.status, 'error');
  assert.equal(output.primary, null);
  assert.deepEqual(output.candidates, []);
});

test('tool continuation waits when a new speech response is active', async (t) => {
  let release; const pending = new Promise((resolve) => { release = resolve; });
  let s;
  s = setup({ fetchImpl: async (url, options) => url.endsWith('/tools') ? pending : s.defaultFetch(url, options) });
  t.after(() => s.client.stop());
  await s.client.start();
  s.channels[0].emit({ type: 'response.done', response: { output: [toolCall] } });
  s.channels[0].emit({ type: 'response.created' });
  release(Response.json({ output: { status: 'no_match', primary: null, candidates: [], sources: [] } }));
  await tick();
  assert.equal(s.sent.filter((e) => e.type === 'response.create').length, 1);
  s.channels[0].emit({ type: 'response.done', response: { output: [] } });
  assert.equal(s.sent.filter((e) => e.type === 'response.create').length, 2);
});
