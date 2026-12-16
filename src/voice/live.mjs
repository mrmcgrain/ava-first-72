import { PublicError } from './realtime.mjs';
import { smsInstructions, smsTools } from '../phone/summary-sms.mjs';
import { searchTool } from './tools.mjs';
import { journeyTool } from '../routing/contracts.mjs';
import { GREETING } from './prompt.mjs';
import { buildLiveInstructions, buildLiveBackendInstructions } from './live-prompt.mjs';

const SESSIONS_URL = 'https://api.openai.com/v1/live/sessions';
export const validLiveId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,256}$/.test(id);

export function liveSessionConfig({ model = 'gpt-live-1.1', backendModel = 'gpt-6-sol', scenarioTime, fictional = true, transitEnabled = false, greeting = GREETING }, safetyId) {
  const options = { fictional, transitEnabled };
  // Supply listening context before the first turn, before any tool runs.
  const listening = !fictional && transitEnabled
    ? ' Listen from the first syllable. A short place name before a pause can be the entire origin. Preserve it with the following request. Local transit phrases include “Greyhound in Phoenix”, “at Greyhound”, “André House” and “East Javelina Avenue”. The first word can be the bus station name Greyhound, pronounced GRAY-hound. Never supply an unheard landmark. If you get only a city for a trip from Phoenix, ask right away: “Are you starting at Greyhound or somewhere else in Phoenix?” Wait for the answer. Do not use the station unless the caller names or confirms it.'
    : '';
  return {
    model,
    store: false,
    safety_identifier: safetyId,
    instructions: buildLiveInstructions(options),
    input: [{ type: 'message', role: 'developer', content: [{ type: 'input_text', text: `Speak first. Say exactly: "${greeting}" Then listen to the caller.${listening}` }] }],
    audio: { output: { voice: 'marin' } },
    client: { data_channel: { allowed_client_events: ['response.item.create', 'response.create', 'session.close'] } },
    delegation: {
      type: 'responses',
      responses: {
        model: backendModel,
        instructions: buildLiveBackendInstructions(scenarioTime, options),
        tools: [searchTool, ...(!fictional && transitEnabled ? [journeyTool] : [])].map((tool) => ({ ...tool, strict: false })),
        tool_choice: 'auto',
        parallel_tool_calls: false,
        max_output_tokens: 3000,
        reasoning: { effort: 'low' },
      },
    },
  };
}

export function createLiveProvider({ apiKey, fetchImpl = fetch, setupTimeoutMs = 20_000, ...config }) {
  async function sipDecision(action, callId, body) {
    if (!apiKey || !validLiveId(callId)) throw new PublicError(503, 'sip_not_configured', 'OpenAI SIP is unavailable.');
    const response = await fetchImpl(`${SESSIONS_URL}/${encodeURIComponent(callId)}/${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(setupTimeoutMs),
    });
    if (!response.ok) {
      const error = new PublicError(502, 'sip_decision_failed', 'OpenAI could not apply the SIP call decision.');
      error.providerStatus = response.status;
      const body = await response.json().catch(() => null);
      const code = body?.error?.code;
      if (typeof code === 'string' && /^[a-z][a-z_]{1,60}$/.test(code)) error.providerCode = code;
      throw error;
    }
    await response.body?.cancel().catch(() => {});
  }

  return Object.freeze({
    async open(sdp, safetyId) {
      if (!apiKey) throw new PublicError(503, 'voice_not_configured', 'OpenAI voice is not configured on this server.');
      let response;
      try {
        response = await fetchImpl(SESSIONS_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ session: liveSessionConfig(config, safetyId), transport: { type: 'webrtc', sdp } }),
          signal: AbortSignal.timeout(setupTimeoutMs),
        });
      } catch { throw new PublicError(502, 'provider_unreachable', 'The voice service could not be reached. Try again.'); }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new PublicError(502, 'provider_rejected', 'The voice service could not start this test. Check server configuration or API access.');
      }
      let result;
      try { result = await response.json(); } catch { /* Expose no upstream body. */ }
      const callId = result?.session?.id;
      const answerSdp = result?.transport?.sdp;
      if (!validLiveId(callId) || result?.transport?.type !== 'webrtc' || typeof answerSdp !== 'string' || !answerSdp.startsWith('v=0') || answerSdp.length > 65536) {
        if (validLiveId(callId)) await this.hangup(callId);
        throw new PublicError(502, 'invalid_provider_response', 'The voice service returned an incomplete connection.');
      }
      return { answerSdp, callId, protocol: 'live' };
    },
    async acceptSip(callId, safetyId) {
      const { client, ...session } = liveSessionConfig({
        ...config,
        model: 'gpt-live-1.1',
        greeting: 'Hi, this is Ava First 72. I’m an AI assistant for finding local resources. ' +
          (config.debugHistoryPath ? 'This call is transcribed and saved for debugging. ' : '') +
          'What can I help you find today?',
      }, safetyId);
      session.instructions = session.instructions.replace('browser test', 'phone pilot');
      if (config.summarySms) {
        session.instructions = session.instructions.replace('book appointments, text, call or transfer',
          'book appointments, place calls or transfer');
        session.instructions += `
${smsInstructions}`;
        session.delegation.responses.instructions = session.delegation.responses.instructions
          .replace('appointment booking, SMS and phone transfers are unavailable',
            'appointment booking and phone transfers are unavailable');
        session.delegation.responses.instructions += `
${smsInstructions} Return the disclosure verbatim and relay the tool outcome accurately.`;
        session.delegation.responses.tools.push(...smsTools.map((tool) => ({ ...tool, strict: false })));
      }
      await sipDecision('accept', callId, { session: { ...session, type: 'live' } });
      return { callId, protocol: 'live' };
    },
    async rejectSip(callId, statusCode) {
      await sipDecision('reject', callId, { status_code: statusCode });
    },
    async hangup(callId) {
      if (!validLiveId(callId)) return false;
      try {
        const response = await fetchImpl(`${SESSIONS_URL}/${encodeURIComponent(callId)}/hangup`, {
          method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(5000),
        });
        await response.body?.cancel().catch(() => {});
        return response.ok || response.status === 404;
      } catch { return false; }
    },
  });
}
