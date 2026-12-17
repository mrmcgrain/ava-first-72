import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { EventEmitter, once } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';
import { readConfig } from '../src/config.mjs';
import { createMeetingSearch } from '../src/luna/search-meetings.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { gateAssignments, gateDefinitions } from '../src/resources/211-policy.mjs';
import { read211File } from '../src/resources/211-postgres.mjs';
import { createLiveProvider } from '../src/voice/live.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { createLiveSip, LIVE_SIP_PATH } from '../src/phone/live-sip.mjs';

for (const smsEnabled of [false, true]) test(`signed inbound GPT-Live SIP runs meal and AA/NA searches with SMS ${smsEnabled ? 'enabled' : 'disabled'}`, async (t) => {
  const key = Buffer.alloc(32, 7);
  const config = readConfig({
    OPENAI_API_KEY: 'test-only',
    AVA_OPENAI_LIVE_SIP_WEBHOOK_SECRET: 'whsec_' + key.toString('base64'),
    AVA_PUBLIC_ORIGIN: 'https://ava.example',
    CATALOG_BACKEND: '211-postgres',
    AVA_SUMMARY_SMS_ENABLED: smsEnabled ? '1' : '0',
    AVA_SMS_CAMPAIGN_APPROVED: '1',
    AVA_TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
    AVA_TWILIO_AUTH_TOKEN: 'b'.repeat(32),
    AVA_SMS_MESSAGING_SERVICE_SID: 'MG' + 'c'.repeat(32),
  });
  const source = await read211File();
  const snapshot = { ...source, gates: gateDefinitions.map((gate) => ({ ...gate, enabled: gate.key === 'meals' })), resource_gates: gateAssignments(source) };
  const meetings = JSON.parse(await readFile(new URL('../catalog/phoenix-meetings.json', import.meta.url), 'utf8'));
  const meetingSearch = createMeetingSearch(meetings, () => Math.max(...meetings.sources.map((source) => Date.parse(source.fetched_at))));
  const luna = createLuna({ catalog: { snapshot: async () => snapshot }, meetingSearch, scenarioTime: null });
  const decisions = [];
  const provider = createLiveProvider({ ...config, fetchImpl: async (url, options) => {
    decisions.push({ url, body: options.body && JSON.parse(options.body) });
    return new Response(null, { status: 200 });
  } });
  const sessions = createSessionService({ ...config, provider, luna });
  const socketCreated = new EventEmitter();
  class Socket extends EventEmitter {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url, options) {
      super();
      this.url = url;
      this.options = options;
      queueMicrotask(() => socketCreated.emit('socket', this));
    }
    send(raw, callback) {
      const event = JSON.parse(raw);
      this.sent.push(event);
      this.emit('sent', event);
      callback();
    }
    receive(event) { this.emit('message', Buffer.from(JSON.stringify(event))); }
    close() { this.emit('close'); }
  }
  const logs = [];
  const sentSms = [];
  const captured = [];
  const history = { start: () => ({
    active() {},
    turn: (...event) => captured.push(event),
    finish: () => captured.push('ended'),
  }) };
  const liveSip = createLiveSip({
    config, provider, sessions, Socket, history,
    sendSms: async (...message) => { sentSms.push(message); return true; },
    log: { info: (...entry) => logs.push(entry), warn: (...entry) => logs.push(entry) },
  });
  const server = createApp({ config, liveSip }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await liveSip.close();
    await sessions.close();
    server.close();
  });

  const callId = 'live_ava_phone_test';
  async function webhook({ signed = true, age = 0, id = 'hook_test' } = {}) {
    const body = JSON.stringify({ type: 'live.transport.incoming', data: { type: 'sip', session_id: callId } });
    const timestamp = String(Math.floor(Date.now() / 1000) - age);
    const digest = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
    return fetch(`http://127.0.0.1:${server.address().port}${LIVE_SIP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': timestamp,
        'webhook-signature': signed ? `v1,${digest}` : 'v1,invalid' },
      body,
    });
  }

  assert.equal((await webhook({ signed: false })).status, 403);
  assert.equal((await webhook({ age: 360 })).status, 403);
  assert.equal(decisions.length, 0);
  const connected = once(socketCreated, 'socket');
  assert.equal((await webhook()).status, 204);
  const [socket] = await connected;
  assert.equal((await webhook({ id: 'another_delivery' })).status, 204);
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].url, `https://api.openai.com/v1/live/sessions/${callId}/accept`);
  const setup = decisions[0].body.session;
  assert.equal(setup.model, 'gpt-live-1.1');
  assert.equal(setup.type, 'live');
  assert.deepEqual(setup.audio, { output: { voice: 'marin' } });
  assert.equal(setup.store, false);
  assert.match(setup.input[0].content[0].text, /Hi, you’ve reached Ava Connect/);
  assert.deepEqual(setup.delegation.responses.tools.map((tool) => tool.name), ['luna_search_resources', ...(smsEnabled ? ['ava_prepare_summary_sms', 'ava_finish_summary_sms'] : [])]);
  assert.equal(socket.url, `wss://api.openai.com/v1/live/sessions/${callId}/attach`);
  assert.equal(socket.options.headers.Authorization, 'Bearer test-only');
  assert.deepEqual(socket.sent, []); // Attaching does not start or overwrite the SIP conversation.

  function nested(event) { socket.receive({ type: 'response.event', event }); }
  nested({ type: 'response.created' });
  const tool = {
    type: 'function_call', call_id: 'call_meal', name: 'luna_search_resources',
    arguments: JSON.stringify({ needs: ['André House', 'meals'], origin: { description: 'Phoenix, Arizona', confidence: 'caller_reported' }, constraints: {} }),
  };
  nested({ type: 'response.output_item.done', item: tool });
  nested({ type: 'response.output_item.done', item: tool });
  const continued = new Promise((resolve) => socket.on('sent', (event) => {
    if (event.type === 'response.create') resolve();
  }));
  nested({ type: 'response.completed' });
  await continued;
  assert.deepEqual(logs, [
    ['Ava Live SIP Luna executed', { tool: 'luna_search_resources', outcome: 'results' }],
  ]);
  assert.equal(socket.sent.length, 2);
  assert.equal(socket.sent[0].item.call_id, 'call_meal');
  const findings = JSON.parse(socket.sent[0].item.output);
  assert.equal(findings.fictional, false);
  assert.equal(findings.candidates[0].id, 'R0592');
  assert.ok(findings.sources.length);
  if (smsEnabled) {
    const runTool = async (name, args) => {
      const call_id = `call_${socket.sent.length}`;
      const output = once(socket, 'sent');
      nested({ type: 'response.output_item.done', item: {
        type: 'function_call', call_id, name, arguments: JSON.stringify(args),
      } });
      nested({ type: 'response.completed' });
      const [event] = await output;
      return JSON.parse(event.item.output);
    };
    const offer = await runTool('ava_prepare_summary_sms', { mobile: '4805550123', resource_id: 'R0592' });
    assert.equal(offer.status, 'awaiting_explicit_yes');
    assert.equal(sentSms.length, 0);
    const outcome = await runTool('ava_finish_summary_sms', { consent_id: offer.consent_id, answer: 'yes' });
    assert.equal(outcome.status, 'queued');
    assert.equal(sentSms.length, 1);
    assert.equal(sentSms[0][0], '+14805550123');
    assert.match(sentSms[0][1], /Andr[eé] House/i);
  }
  for (const fellowship of ['AA', 'NA']) {
    const callId = `call_${fellowship}`;
    const response = new Promise((resolve) => socket.once('sent', resolve));
    nested({ type: 'response.created' });
    nested({
      type: 'response.output_item.done',
      item: {
        type: 'function_call', call_id: callId, name: 'luna_search_resources',
        arguments: JSON.stringify({ needs: [fellowship], origin: { description: 'Mesa, Arizona', confidence: 'caller_reported' }, constraints: {} }),
      },
    });
    nested({ type: 'response.completed' });
    const result = await response;
    assert.equal(result.item.call_id, callId);
    const lookup = JSON.parse(result.item.output);
    assert.equal(lookup.kind, 'recovery_meetings');
    assert.ok(lookup.candidates.length > 0);
    assert.ok(lookup.candidates.every((meeting) => meeting.fellowship === fellowship));
  }
  socket.receive({ type: 'session.input_transcript.delta', event_id: 'input-1', delta: 'Example caller.' });
  socket.receive({ type: 'session.output_transcript.delta', event_id: 'output-1', delta: 'Example reply.' });
  socket.receive({ type: 'session.closed' });
  assert.deepEqual(captured.slice(0, 3), [
    ['caller', 'Example caller.', 'delta:input-1'],
    ['ava', 'Example reply.', 'delta:output-1'],
    'ended',
  ]);
  assert.equal(sessions.diagnostics().active_sessions, 0);
  assert.match(decisions.at(-1).url, /\/hangup$/);
});

test('web and SIP send the same Ava Connect greeting regardless of admin history', async () => {
  for (const debugHistoryPath of [undefined, 'test-only']) {
    const openings = [];
    const provider = createLiveProvider({
      apiKey: 'test-only', fictional: false, transitEnabled: true, debugHistoryPath,
      fetchImpl: async (url, { body }) => {
        const { session } = JSON.parse(body);
        assert.equal(session.instructions.includes("saves call transcripts for private admin review"), Boolean(debugHistoryPath));
        openings.push(session.input[0].content[0].text);
        return Response.json({ session: { id: 'test-call' }, transport: { type: 'webrtc', sdp: 'v=0\r\n' } });
      },
    });
    await provider.open('v=0\r\n', 'test-web');
    await provider.acceptSip('test-call', 'test-phone');
    assert.equal(openings.length, 2);
    assert.equal(openings[0], openings[1]);
    assert.ok(openings[0].includes(`Say exactly: "Hi, you’ve reached Ava Connect. I’m Ava, your AI assistant for Ava 72. What local resources can I help you find today?"`));
  }
});
