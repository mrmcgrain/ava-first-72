import assert from 'node:assert/strict';
import test from 'node:test';
import { createSummarySms, createSummarySmsFlow, readSummarySmsConfig } from '../src/phone/summary-sms.mjs';

const accountSid = 'AC' + 'a'.repeat(32);
const serviceSid = 'MG' + 'b'.repeat(32);
const authToken = 'c'.repeat(32);
const mobile = '480-555-0123';
const resource_id = 'R0592';
const findings = {
  fictional: false, status: 'partial',
  candidates: [{ id: resource_id, name: 'André House', address: '213 S 11th Ave', constraints: 'private detail' }],
};

test('summary SMS requires both activation and approval', () => {
  const settings = { liveSipSecret: 'test', catalogBackend: '211-postgres' };
  const base = {
    AVA_TWILIO_ACCOUNT_SID: accountSid,
    AVA_TWILIO_AUTH_TOKEN: authToken,
    AVA_SMS_MESSAGING_SERVICE_SID: serviceSid,
  };
  assert.equal(readSummarySmsConfig(base, settings), null);
  assert.equal(readSummarySmsConfig({ ...base, AVA_SUMMARY_SMS_ENABLED: '1' }, settings), null);
  assert.equal(readSummarySmsConfig({ ...base, AVA_SMS_CAMPAIGN_APPROVED: '1' }, settings), null);
  assert.deepEqual(readSummarySmsConfig({
    ...base, AVA_SUMMARY_SMS_ENABLED: '1', AVA_SMS_CAMPAIGN_APPROVED: '1',
  }, settings), { accountSid, serviceSid, authToken });
});

test('one SMS uses a confirmed offer and a separate yes, even with duplicate tool calls', async () => {
  const sent = [];
  const logs = [];
  const send = createSummarySms({ accountSid, serviceSid, authToken }, async (url, options) => {
    sent.push({ url, fields: Object.fromEntries(options.body) });
    return new Response(null, { status: 201 });
  });
  const flow = createSummarySmsFlow(send, { info: (...entry) => logs.push(entry) });
  assert.equal((await flow.execute('ava_prepare_summary_sms', { mobile, resource_id })).status, 'invalid_offer');
  flow.updateFindings({ ...findings, fictional: true });
  assert.equal((await flow.execute('ava_prepare_summary_sms', { mobile, resource_id })).status, 'invalid_offer');
  flow.updateFindings(findings);
  assert.equal((await flow.execute('ava_finish_summary_sms', { answer: 'yes' })).status, 'no_active_consent');

  const prepare = () => flow.execute('ava_prepare_summary_sms', { mobile, resource_id });
  const decide = (offer, answer) => flow.execute('ava_finish_summary_sms', { consent_id: offer.consent_id, answer });
  const first = await prepare();
  assert.match(first.disclosure, /Message and data rates may apply/);
  assert.equal((await decide(first, 'no')).status, 'not_sent');
  const unclear = await prepare();
  assert.equal((await decide(unclear, 'maybe')).status, 'not_sent');
  const stale = await prepare();
  flow.updateFindings(findings);
  assert.equal((await decide(stale, 'yes')).status, 'no_active_consent');
  const offer = await prepare();
  assert.equal(sent.length, 0);
  const results = await Promise.all([decide(offer, 'yes'), decide(offer, 'yes')]);
  assert.deepEqual(results.map(({ status }) => status), ['queued', 'unavailable']);
  assert.equal(sent.length, 1);
  const [{ fields }] = sent;
  assert.equal(fields.To, '+14805550123');
  assert.equal(fields.MessagingServiceSid, serviceSid);
  assert.match(fields.Body, /André House/);
  assert.doesNotMatch(fields.Body, /private detail/);
  assert.deepEqual(logs, [['Ava Live SIP SMS consent accepted']]);
});

test('an unconfirmed send consumes the offer and is never retried', async () => {
  let attempts = 0;
  const flow = createSummarySmsFlow(async () => { attempts += 1; throw new Error('timeout'); }, { info() {} });
  flow.updateFindings(findings);
  const offer = await flow.execute('ava_prepare_summary_sms', { mobile, resource_id });
  const decision = { consent_id: offer.consent_id, answer: 'yes' };
  assert.equal((await flow.execute('ava_finish_summary_sms', decision)).status, 'send_unconfirmed');
  assert.equal((await flow.execute('ava_finish_summary_sms', decision)).status, 'unavailable');
  assert.equal(attempts, 1);
});
