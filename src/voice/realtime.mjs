import { buildInstructions, callGreeting } from './prompt.mjs';
import { searchTool } from './tools.mjs';
import { journeyTool } from '../routing/contracts.mjs';

export class PublicError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';

export function sessionConfig({ model, scenarioTime, debugHistoryPath, fictional = true, transitEnabled = false }) {
  return {
    type: 'realtime',
    model,
    output_modalities: ['audio'],
    instructions: buildInstructions(scenarioTime, { fictional, transitEnabled, greeting: callGreeting(Boolean(debugHistoryPath)) }),
    max_output_tokens: 1000,
    audio: {
      input: { transcription: { model: 'gpt-4o-mini-transcribe', language: 'en' }, turn_detection: { type: 'server_vad', create_response: true, interrupt_response: true, silence_duration_ms: 650 } },
      output: { voice: 'marin' },
    },
    tools: [searchTool, ...(!fictional && transitEnabled ? [journeyTool] : [])],
    tool_choice: 'auto',
  };
}

export function createRealtimeProvider({ apiKey, model, scenarioTime, debugHistoryPath, fictional = true, transitEnabled = false, fetchImpl = fetch, setupTimeoutMs = 20_000 }) {
  return Object.freeze({
    async open(sdp, safetyId) {
      if (!apiKey) throw new PublicError(503, 'voice_not_configured', 'OpenAI voice is not configured on this server.');
      const form = new FormData();
      form.set('sdp', sdp);
      form.set('session', JSON.stringify(sessionConfig({ model, scenarioTime, debugHistoryPath, fictional, transitEnabled })));
      let response;
      try {
        response = await fetchImpl(CALLS_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'OpenAI-Safety-Identifier': safetyId },
          body: form,
          signal: AbortSignal.timeout(setupTimeoutMs),
        });
      } catch { throw new PublicError(502, 'provider_unreachable', 'The voice service could not be reached. Try again.'); }
      if (!response.ok) {
        // Never read or log upstream error bodies, which can contain sensitive data.
        await response.body?.cancel().catch(() => {});
        throw new PublicError(502, 'provider_rejected', 'The voice service could not start this test. Check server configuration or API access.');
      }
      const location = response.headers.get('location') || '';
      const callId = location.match(/\/realtime\/calls\/(rtc_[a-zA-Z0-9_-]+)(?:\?|$)/)?.[1];
      const answerSdp = await response.text();
      if (!callId || !answerSdp.startsWith('v=0') || answerSdp.length > 65536) {
        if (callId) await this.hangup(callId);
        throw new PublicError(502, 'invalid_provider_response', 'The voice service returned an incomplete connection.');
      }
      return { answerSdp, callId };
    },
    async hangup(callId) {
      if (!/^rtc_[a-zA-Z0-9_-]+$/.test(callId)) return false;
      try {
        const result = await fetchImpl(`${CALLS_URL}/${callId}/hangup`, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(5000) });
        await result.body?.cancel().catch(() => {});
        return result.ok || result.status === 404;
      } catch { return false; }
    },
  });
}
