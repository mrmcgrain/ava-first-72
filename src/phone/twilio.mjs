import { createHmac, timingSafeEqual } from 'node:crypto';

export const TWILIO_VOICE_PATH = '/api/twilio/voice';
const externalPrefix = '/ava-first-72';
const speakingVoice = 'Google.en-US-Chirp3-HD-Aoede';
const end = '<Hangup/>';
const escape = (value) => value.replace(/[<>&"']/g, (character) => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;',
})[character]);
const say = (text) => `<Say voice="${speakingVoice}" language="en-US">${escape(text)}</Say>`;
const expired = say('This call has ended. Please call again if you still need help.') + end;

export function readTwilioVoiceConfig(env, publicOrigin, apiKey) {
  if (env.AVA_TWILIO_VOICE_ENABLED !== '1') return null;
  const accountSid = env.AVA_TWILIO_ACCOUNT_SID;
  const authToken = env.AVA_TWILIO_AUTH_TOKEN;
  const number = env.AVA_TWILIO_NUMBER;
  if (!publicOrigin || !apiKey || !/^AC[a-f0-9]{32}$/i.test(accountSid || '') ||
      !/^[a-f0-9]{32}$/i.test(authToken || '') || !/^\+[1-9]\d{7,14}$/.test(number || '')) {
    throw new Error('Twilio Voice requires the public origin, model access, account SID, Auth Token and E.164 number.');
  }
  return { accountSid, authToken, number };
}

export function createTwilioVoice({ sessions, config, history }) {
  const { accountSid, authToken, number } = config.twilioVoice;
  const publicUrl = config.publicOrigin + externalPrefix + TWILIO_VOICE_PATH;
  const calls = new Map();

  function callback(operation, sequence) {
    return `${publicUrl}?${operation}=${sequence}`;
  }

  function gather(call, text, goodbye = 'I did not hear a response. Goodbye.') {
    call.sequence += 1;
    return `<Gather input="speech" language="en-US" timeout="7" speechTimeout="2" action="${escape(callback('turn', call.sequence))}" method="POST">${say(text)}</Gather>${say(goodbye)}${end}`;
  }

  function waiting(sequence) {
    return `<Pause length="2"/><Redirect method="POST">${escape(callback('wait', sequence))}</Redirect>`;
  }

  function validSignature(url, fields, signature) {
    if (!fields || !Object.values(fields).every((value) => typeof value === 'string') ||
        !signature || !/^[A-Za-z0-9+/]{27}=$/.test(signature)) return false;
    const signed = Object.keys(fields).sort().reduce((data, key) => data + key + fields[key], url);
    return timingSafeEqual(Buffer.from(signature, 'base64'), createHmac('sha1', authToken).update(signed).digest());
  }

  function finish(call) {
    if (call.closed) return;
    call.closed = true;
    clearTimeout(call.timer);
    call.forgetAt = Date.now() + 60_000;
    call.record?.finish();
    call.work = null;
    call.replies.clear();
    if (call.session) {
      const { id, token } = call.session;
      call.session = null;
      void sessions.end(id, token, 'text').catch(() => {});
    }
  }

  function renewLease(call) {
    if (!call.idleLease) return;
    clearTimeout(call.timer);
    call.timer = setTimeout(() => finish(call), 120_000);
    call.timer.unref();
  }

  return async (req, res) => {
    const query = req.originalUrl.slice(TWILIO_VOICE_PATH.length);
    const fields = req.body;
    if (!validSignature(publicUrl + query, fields, req.get('x-twilio-signature')) ||
        fields.AccountSid !== accountSid || fields.To !== number || !/^CA[a-f0-9]{32}$/i.test(fields.CallSid || '')) {
      return res.sendStatus(403);
    }
    const respond = (twiml) => res.type('text/xml').send(`<?xml version="1.0" encoding="UTF-8"?><Response>${twiml}</Response>`);
    const now = Date.now();
    for (const [sid, call] of calls) {
      if (now >= call.forgetAt) calls.delete(sid);
    }
    const sid = fields.CallSid;
    let call = calls.get(sid);

    if (query === '?status') {
      if (call && ['completed', 'canceled', 'busy', 'failed', 'no-answer'].includes(fields.CallStatus)) {
        call.record?.finish(fields.CallStatus);
        finish(call);
      }
      return res.sendStatus(204);
    }

    if (!query && !call) {
      // Reserve before creating a session, so concurrent retries share one greeting.
      const record = history?.start('twilio', sid);
      if (calls.size >= 100) {
        record?.finish('busy');
        return respond(say('Ava is busy. Please call back shortly.') + end);
      }
      call = { sequence: 0, replies: new Map(), forgetAt: Infinity, record };
      calls.set(sid, call);
      call.starting = (async () => {
        try {
          const session = await sessions.startText(record, true);
          if (call.closed) {
            await sessions.end(session.id, session.token, 'text');
            return expired;
          }
          call.session = session;
          if (session.expiresAt != null) {
            call.timer = setTimeout(() => finish(call), Math.max(0, session.expiresAt - Date.now()));
            call.timer.unref();
          } else {
            call.idleLease = true;
            renewLease(call);
          }
          const catalogNotice = session.fictional ? 'This is a practice call. The resources are fictional. ' : '';
          const greeting = `${catalogNotice}Hi, this is Ava First 72. I’m an AI assistant for finding local resources. ${history ? 'This call is transcribed and saved for debugging. ' : ''}What can I help you find today?`;
          record?.turn('ava', greeting);
          return gather(call, greeting);
        } catch {
          record?.finish('failed');
          finish(call);
          return say('Ava is unavailable right now. Please try again later.') + end;
        }
      })();
    }

    if (!call || call.closed) return respond(expired);
    if (!query) return respond(await call.starting);
    const match = /^\?(turn|wait)=([1-9]\d{0,14})$/.exec(query);
    if (!match) return res.sendStatus(404);
    const [, operation, sequenceText] = match;
    const sequence = Number(sequenceText);
    if (operation === 'wait' && call.replies.has(sequence)) return respond(call.replies.get(sequence));
    if (sequence !== call.sequence || !call.session) return respond(expired);
    renewLease(call);
    if (operation === 'wait') {
      if (!call.work) return respond(expired);
      if (call.work.reply === undefined) return respond(waiting(sequence));
      const reply = gather(call, call.work.reply);
      call.work = null;
      call.replies.clear();
      call.replies.set(sequence, reply);
      return respond(reply);
    }

    if (call.work) return respond(waiting(sequence));
    const speech = fields.SpeechResult?.trim();
    if (!speech) return respond(gather(call, 'I did not catch that. What resource are you looking for?'));
    const { id, token } = call.session;
    const work = {};
    call.work = work;
    void sessions.sendText(id, token, speech.slice(0, 2000)).then(({ reply }) => {
      work.reply = reply.trim().slice(0, 2500);
    }).catch((error) => {
      if (error.code === 'response_limit' || error.code === 'session_not_found') finish(call);
      else work.reply = 'I could not finish that lookup. What would you like me to check again?';
    });
    return respond(say('One moment.') + waiting(sequence));
  };
}
