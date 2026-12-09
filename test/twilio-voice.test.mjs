import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createApp } from '../src/app.mjs';
import { readConfig } from '../src/config.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';

test('signed Twilio inbound calls reach the existing Ava session before the number is switched', async (t) => {
  const origin = 'https://ava.example';
  const account = 'AC' + 'a'.repeat(32);
  const token = 'b'.repeat(32);
  const number = '+16025550100';
  const fields = { CallSid: 'CA' + 'c'.repeat(32), AccountSid: account, To: number };
  const path = '/api/twilio/voice';
  const config = readConfig({
    AVA_PUBLIC_ORIGIN: origin, OPENAI_API_KEY: 'test-only',
    AVA_TWILIO_VOICE_ENABLED: '1', AVA_TWILIO_ACCOUNT_SID: account,
    AVA_TWILIO_AUTH_TOKEN: token, AVA_TWILIO_NUMBER: number,
  });
  const luna = createLuna({ catalog: await loadFixtureCatalog(), scenarioTime: config.scenarioTime });
  let lookupCount = 0;
  let findingName;
  const phoneSessions = createSessionService({ ...config, luna, textProvider: {
    async reply({ input, execute }) {
      lookupCount += 1;
      assert.equal(input.at(-1).content, 'Find a meal in Phoenix');
      const { output } = await execute({
        name: 'luna_search_resources', call_id: 'find-meal',
        arguments: { needs: ['meal'], origin: { description: 'Civic Space Park, Phoenix', confidence: 'caller_reported' }, constraints: { age: 35, has_photo_id: true } },
      });
      findingName = output.candidates[0]?.name;
      assert.ok(findingName);
      return { reply: `Try ${findingName} & call first.`, history: input };
    },
  } });
  const server = createApp({ config, phoneSessions }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    await phoneSessions.close();
    server.close();
  });
  async function request(query = '', changes = {}, signed = true) {
    const payload = { ...fields, ...changes };
    const canonical = origin + '/ava-first-72' + path + query;
    const mac = createHmac('sha1', token);
    mac.update(canonical + Object.keys(payload).sort().map((key) => key + payload[key]).join(''));
    return fetch(`http://127.0.0.1:${server.address().port}${path}${query}`, {
      method: 'POST', body: new URLSearchParams(payload),
      headers: signed ? { 'x-twilio-signature': mac.digest('base64') } : {},
    });
  }

  assert.equal((await request('', {}, false)).status, 403);
  assert.equal((await request('', { To: '+16025550101' })).status, 403);
  assert.equal(phoneSessions.diagnostics().active_sessions, 0);
  const start = await request();
  assert.equal(start.status, 200);
  assert.match(start.headers.get('content-type'), /xml/);
  const greeting = await start.text();
  assert.match(greeting, /practice call.*Ava First 72/);
  assert.match(greeting, /<Say voice="Google\.en-US-Chirp3-HD-Aoede" language="en-US">/);
  assert.match(greeting, /action="https:\/\/ava\.example\/ava-first-72\/api\/twilio\/voice\?turn=1"/);
  assert.equal(await (await request()).text(), greeting);
  const turn = { SpeechResult: 'Find a meal in Phoenix' };
  assert.match(await (await request('?turn=1', turn)).text(), /\?wait=1/);
  const answer = await (await request('?wait=1')).text();
  assert.ok(answer.includes(findingName));
  assert.match(answer, /<Say voice="Google\.en-US-Chirp3-HD-Aoede" language="en-US">/);
  assert.match(answer, /&amp; call first/);
  assert.match(answer, /\?turn=2/);
  assert.equal(await (await request('?wait=1')).text(), answer);
  assert.equal(lookupCount, 1);
  assert.equal((await request('?status', { CallStatus: 'completed' })).status, 204);
  assert.equal(phoneSessions.diagnostics().active_sessions, 0);
  assert.match(await (await request()).text(), /call has ended/);
});

test('Twilio Voice requires opt-in and deploy credentials', () => {
  assert.equal(readConfig({}).twilioVoice, null);
  assert.throws(() => readConfig({ AVA_TWILIO_VOICE_ENABLED: '1' }), /Twilio Voice requires/);
});
