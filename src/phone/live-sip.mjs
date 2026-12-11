import { createHmac, timingSafeEqual } from 'node:crypto';
import WebSocket from 'ws';
import { validLiveId } from '../voice/live.mjs';

import { createSummarySms, createSummarySmsFlow, smsTools } from './summary-sms.mjs';

export const LIVE_SIP_PATH = '/api/openai/live-sip';
const webhookWindowMs = 300_000;

function webhookIsValid(body, request, key, now) {
  const id = request.get('webhook-id');
  const timestamp = request.get('webhook-timestamp');
  const signatures = request.get('webhook-signature');
  if (!Buffer.isBuffer(body) || !id || !/^\d{10}$/.test(timestamp || '') || !signatures ||
      Math.abs(now() - Number(timestamp) * 1000) > webhookWindowMs) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(body).digest();
  return signatures.split(/\s+/).some((signature) => {
    const [version, encoded, extra] = signature.split(',');
    if (version !== 'v1' || !encoded || extra !== undefined) return false;
    const bytes = Buffer.from(encoded, 'base64');
    return bytes.length === expected.length && timingSafeEqual(bytes, expected);
  });
}

export function createLiveSip({ sessions, provider, config, history, Socket = WebSocket, now = Date.now, log = console,
  sendSms = config.summarySms && createSummarySms(config.summarySms) }) {
  const signingKey = Buffer.from(config.liveSipSecret.slice('whsec_'.length), 'base64');
  const seen = new Map();
  const active = new Map();
  let closing = false;

  function attach(callId, session, record) {
    const socket = new Socket(`wss://api.openai.com/v1/live/sessions/${encodeURIComponent(callId)}/attach`, {
      headers: { Authorization: `Bearer ${config.apiKey}` },
      handshakeTimeout: 8000,
      maxPayload: 1024 * 1024,
    });
    const sms = config.summarySms && createSummarySmsFlow(sendSms, log);
    const calls = new Map();
    const seenTools = new Set();
    let continuing = false;
    let responses = 0;

    function finish(state = 'ended') {
      if (!active.delete(callId)) return;
      clearTimeout(expiry);
      record?.finish(state);
      sms?.close();
      calls.clear();
      seenTools.clear();
      socket.close();
      return sessions.end(session.id, session.token, 'voice').catch(() => {});
    }

    function send(event) {
      if (!active.has(callId) || socket.readyState !== Socket.OPEN) return;
      socket.send(JSON.stringify(event), (error) => { if (error) finish(); });
    }

    async function continueWithTools() {
      if (!calls.size || continuing) return;
      continuing = true;
      const pending = [...calls.values()];
      calls.clear();
      try {
        const results = await Promise.all(pending.map(async (call) => {
          try {
            if (sms && smsTools.some((tool) => tool.name === call.name)) {
              if (pending.length !== 1) return { status: 'unavailable' };
              let args;
              try { args = JSON.parse(call.arguments); } catch { return { status: 'invalid_arguments' }; }
              return await sms.execute(call.name, args);
            }
            const { output } = await sessions.execute(session.id, session.token, call);
            if (call.name === 'luna_search_resources') sms?.updateFindings(output);
            const outcome = {
              partial: 'results',
              no_match: 'no_match',
              ok: 'results',
              unavailable: 'unavailable',
              error: 'error',
            };
            log.info('Ava Live SIP Luna executed', {
              tool: call.name,
              outcome: Object.hasOwn(outcome, output.status) ? outcome[output.status] : 'other',
            });
            return output;
          } catch {
            log.warn('Ava Live SIP Luna execution rejected');
            return { status: 'error', message: 'The Luna lookup could not be completed.' };
          }
        }));
        for (const [index, call] of pending.entries()) {
          send({ type: 'response.item.create', item: {
            type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(results[index]),
          } });
        }
        send({ type: 'response.create' });
      } finally {
        continuing = false;
      }
    }

    const expiry = session.expiresAt == null ? null : setTimeout(finish, Math.max(0, session.expiresAt - now()));
    expiry?.unref();
    active.set(callId, finish);
    socket.on('error', () => {
      log.warn('Ava Live SIP sideband connection failed.');
      finish('connection_error');
    });
    socket.on('close', () => finish());
    socket.on('message', (raw) => {
      let event;
      try { event = JSON.parse(raw.toString()); } catch { return; }
      if (event?.type === 'session.closed' || event?.type === 'transport.failed') {
        finish(event.type === 'transport.failed' ? 'connection_error' : 'ended');
        return;
      }
      if (event?.type === 'error') {
        log.warn('Ava Live SIP sideband reported a protocol error.');
        finish('connection_error');
        return;
      }
      if (record && ['session.input_transcript.delta', 'session.output_transcript.delta'].includes(event?.type)) {
        if (typeof event.delta === 'string' && event.delta.length) {
          const speaker = event.type === 'session.input_transcript.delta' ? 'caller' : 'ava';
          const key = event.event_id || `${event.type}:${event.start_ms}:${event.end_ms}:${event.delta}`;
          record.turn(speaker, event.delta, `delta:${key}`);
        }
        return;
      }
      if (event?.type !== 'response.event') return;
      const response = event.event;
      switch (response?.type) {
        case 'response.created':
          responses += 1;
          if (responses > session.maxResponses) finish('response_limit');
          break;
        case 'response.output_item.done': {
          const item = response.item;
          if (item?.type !== 'function_call' || !validLiveId(item.call_id) || seenTools.has(item.call_id)) break;
          seenTools.add(item.call_id);
          calls.set(item.call_id, { name: item.name, call_id: item.call_id, arguments: item.arguments });
          break;
        }
        case 'response.completed':
          void continueWithTools().catch(() => finish('application_error'));
          break;
        case 'response.failed':
        case 'response.incomplete':
          calls.clear();
          break;
      }
    });
  }

  return {
    handle(req, res) {
      if (!webhookIsValid(req.body, req, signingKey, now)) return res.sendStatus(403);
      let event;
      try { event = JSON.parse(req.body.toString()); } catch { return res.sendStatus(400); }
      if (event?.type !== 'live.transport.incoming' || event.data?.type !== 'sip') return res.sendStatus(204);
      const callId = event.data.session_id;
      if (!validLiveId(callId)) return res.sendStatus(400);
      const time = now();
      for (const [id, expiry] of seen) if (time >= expiry) seen.delete(id);
      if (active.has(callId) || seen.has(callId)) return res.sendStatus(204);
      if (closing) return res.sendStatus(503);
      if (seen.size >= 1000) return res.sendStatus(503);
      seen.set(callId, time + webhookWindowMs * 2);
      const record = history?.start('sip', callId);
      res.sendStatus(204);
      void (async () => {
        let session;
        try {
          session = await sessions.startSip(callId, record);
          if (closing) await sessions.end(session.id, session.token, 'voice');
          else attach(callId, session, record);
        } catch (error) {
          let status = session ? 'attach_failed' : 'setup_failed';
          if (error.code === 'session_limit') status = 'busy';
          if (error.code === 'sip_decision_failed') {
            status = ['provider', error.providerStatus, error.providerCode].filter(Boolean).join('_');
          }
          record?.finish(status);
          log.warn('Ava Live SIP call could not start.', { status });
          if (session) await sessions.end(session.id, session.token, 'voice').catch(() => {});
          else await provider.rejectSip(callId, error.code === 'session_limit' ? 486 : 503).catch(() => {});
        }
      })();
    },
    async close() {
      closing = true;
      await Promise.allSettled([...active.values()].map((finish) => finish()));
    },
  };
}
