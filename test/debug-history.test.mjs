import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../src/app.mjs';
import { openDebugHistory } from '../src/phone/debug-history.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';

test('debug history persists private call and text turns while only text keeps its five-minute limit', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ava-debug-'));
  const path = join(directory, 'history.sqlite');
  const adminToken = 'test-token-'.repeat(4);
  const history = openDebugHistory(path);
  let now = Date.now();
  const provider = {
    open: async () => ({ callId: 'browser', answerSdp: 'v=0' }),
    acceptSip: async (callId) => ({ callId }),
    hangup: async () => true,
  };
  const textProvider = { reply: async () => ({ history: [], reply: 'Ava reply' }) };
  const sessions = createSessionService({ callTtlMs: null, maxSessions: 3, now: () => now, history, provider, textProvider });
  const config = { debugAdminToken: adminToken, sessionTtlMs: 300_000 };
  const server = createApp({ config, history, sessions }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    const browser = await sessions.start('v=0\r\nm=audio test');
    const sipRecord = history.start('sip', 'mock-sip');
    const sip = await sessions.startSip('mock-sip', sipRecord);
    assert.equal(browser.debugHistory, true);
    assert.equal(browser.greeting, sip.greeting);
    assert.doesNotMatch(browser.greeting, /debug|transcrib/i);
    const chat = await sessions.startText();
    await sessions.sendText(chat.id, chat.token, 'Example chat');
    assert.equal(browser.expiresAt, null);
    assert.equal(sip.expiresAt, null);
    now += 301_000;
    await assert.rejects(sessions.sendText(chat.id, chat.token, 'Late'), { code: 'session_not_found' });
    const save = (token) => fetch(`${root}/api/voice/sessions/${browser.id}/transcript`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-ava-session-token': token },
      body: JSON.stringify({ key: 'caller-1', speaker: 'caller', text: 'Example browser call' }),
    });
    assert.equal((await save(chat.token)).status, 404);
    assert.equal((await save(browser.token)).status, 204);
    assert.equal((await save(browser.token)).status, 204);
    sipRecord.turn('caller', 'Example phone call');
    await sessions.end(sip.id, sip.token, 'voice');
    const url = `${root}/api/admin/conversations`;
    assert.equal((await fetch(url)).status, 401);
    const options = { headers: { 'x-ava-debug-admin-token': adminToken } };
    const { conversations } = await (await fetch(url, options)).json();
    assert.equal(conversations.length, 3);
    assert.equal((await fetch(`${url}/${conversations[0].id}`)).status, 401);
    const phoneId = conversations.find((row) => row.channel === 'sip').id;
    const phone = await (await fetch(`${url}/${phoneId}`, options)).json();
    assert.deepEqual(phone.transcript.map((turn) => turn.text), ['Example phone call']);
    const browserId = conversations.find((row) => row.channel === 'browser_voice').id;
    const detail = await (await fetch(`${url}/${browserId}`, options)).json();
    assert.deepEqual(detail.transcript.map((turn) => turn.text), ['Example browser call']);
    await sessions.close();
    history.close();
    const reopened = openDebugHistory(path);
    try {
      assert.equal(reopened.detail(browserId).status, 'ended');
      assert.equal(reopened.detail(browserId).transcript[0].text, 'Example browser call');
      assert.equal((await stat(path)).mode & 0o777, 0o600);
    } finally {
      reopened.close();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
