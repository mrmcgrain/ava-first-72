import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { searchRequestSchema, toolEnvelopeSchema } from '../luna/contracts.mjs';
import { callGreeting } from './prompt.mjs';
import { guidanceFor } from './tools.mjs';
import { PublicError } from './realtime.mjs';
import { journeyRequestSchema } from '../routing/contracts.mjs';

const digest = (input) => createHash('sha256').update(input).digest();
const notFound = () => new PublicError(404, 'session_not_found', 'This guest session has ended or could not be found.');

export function createSessionService({ provider, textProvider, luna, journeyPlanner, transitEnabled = false, fictional = true, sessionTtlMs = 300_000, callTtlMs = sessionTtlMs, history, now = Date.now, maxSessions = 2, maxTools = 8, maxResponses = 20, creationLimit = 4, creationWindowMs = 900_000 }) {
  const sessions = new Map();
  let starting = 0;
  let creationTimes = [];

  function requireSession(id, token) {
    const entry = sessions.get(id);
    const hash = digest(typeof token === 'string' ? token : '');
    if (!entry || !timingSafeEqual(hash, entry.tokenHash) || (entry.expiresAt !== null && now() >= entry.expiresAt)) throw notFound();
    return entry;
  }

  async function discard(entry) {
    if (!sessions.delete(entry.id)) return true;
    clearTimeout(entry.timer);
    entry.record?.finish();
    entry.toolCalls.clear();
    entry.journeyContext.allowedResourceIds.clear();
    entry.journeyContext.locations?.clear();
    entry.journeyContext.confirmation = null;
    entry.chat?.abort.abort();
    if (entry.chat) entry.chat.history = [];
    return entry.chat ? true : provider.hangup(entry.callId);
  }

  async function startSession(connect, channel, record, ttl = sessionTtlMs) {
    if (channel === 'sip' || channel === 'twilio') {
      creationTimes = creationTimes.filter((at) => now() - at < creationWindowMs);
      if (creationTimes.length >= creationLimit || sessions.size + starting >= maxSessions) throw new PublicError(429, 'session_limit', 'Phone capacity reached. Please try again later.');
      creationTimes.push(now());
    }
    starting += 1;
    try {
      const id = randomUUID();
      const token = randomBytes(32).toString('base64url');
      const safetyId = digest(id).toString('hex');
      const connection = connect ? await connect(safetyId) : null;
      const chat = connection ? null : { history: [], responses: 0, pending: false, abort: new AbortController() };
      const expiresAt = ttl === null ? null : now() + ttl;
      record ??= history?.start(channel);
      record?.active();
      const entry = { id, tokenHash: digest(token), callId: connection?.callId, chat, record, safetyId, expiresAt, toolCalls: new Map(), journeyContext: { allowedResourceIds: new Set() } };
      if (ttl !== null) {
        entry.timer = setTimeout(() => { discard(entry).catch(() => {}); }, ttl);
        entry.timer.unref();
      }
      sessions.set(id, entry);
      if (channel === 'browser_voice' && ttl === null) refreshBrowserLease(entry);
      const session = { id, token, fictional, greeting: callGreeting(Boolean(connection && record)), expiresAt, maxResponses };
      return connection ? { ...session, debugHistory: Boolean(record), answerSdp: connection.answerSdp, protocol: connection.protocol || 'realtime' } : session;
    } finally { starting -= 1; }
  }

  return Object.freeze({
    async start(sdp) {
      if (typeof sdp !== 'string' || !sdp.startsWith('v=0\r\n') || !sdp.includes('m=audio ') || sdp.length > 65536) throw new PublicError(400, 'invalid_sdp', 'A valid browser audio connection offer is required.');
      return startSession((safetyId) => provider.open(sdp, safetyId), 'browser_voice', undefined, callTtlMs);
    },

    async startSip(callId, record) {
      return startSession((safetyId) => provider.acceptSip(callId, safetyId), 'sip', record, callTtlMs);
    },

    async startText(record, phone = false) {
      if (!textProvider) throw new PublicError(503, 'text_not_configured', 'Text chat is unavailable on this server.');
      return startSession(undefined, phone ? 'twilio' : 'text', record, phone ? callTtlMs : sessionTtlMs);
    },

    async sendText(id, token, message) {
      const entry = requireSession(id, token);
      const { chat } = entry;
      if (!chat) throw notFound();
      if (typeof message !== 'string' || !message.trim() || message.length > 2000) throw new PublicError(400, 'invalid_message', 'Enter a message of 1 to 2,000 characters.');
      if (chat.pending) throw new PublicError(409, 'turn_pending', 'Wait for Ava to finish replying.');
      if (chat.responses >= maxResponses) throw new PublicError(429, 'response_limit', 'This chat reached its reply limit. End it to start over.');
      chat.pending = true;
      chat.responses += 1;
      entry.record?.turn('caller', message.trim());
      try {
        const turn = await textProvider.reply({
          input: [...chat.history, { role: 'user', content: message.trim() }],
          safetyId: entry.safetyId,
          signal: chat.abort.signal,
          execute: (call) => executeTool(id, token, call),
        });
        requireSession(id, token);
        chat.history = turn.history;
        entry.record?.turn('ava', turn.reply);
        return { reply: turn.reply, result: turn.result };
      } finally {
        chat.pending = false;
      }
    },

    keepVoiceAlive(id, token) {
      const entry = requireSession(id, token);
      if (entry.chat) throw notFound();
      if (entry.expiresAt === null) refreshBrowserLease(entry);
    },

    saveVoiceTurn(id, token, { speaker, text, key } = {}) {
      const entry = requireSession(id, token);
      if (entry.chat) throw notFound();
      if (!['caller', 'ava'].includes(speaker) || typeof text !== 'string' || !text ||
          text.length > 4000 || typeof key !== 'string' || !key || key.length > 256) {
        throw new PublicError(400, 'invalid_transcript', 'Invalid voice transcript event.');
      }
      if (entry.record?.turn(speaker, text, key) === undefined) {
        throw new PublicError(503, 'transcript_unavailable', 'Voice transcript storage is unavailable.');
      }
    },

    async execute(id, token, input) {
      if (requireSession(id, token).chat) throw notFound();
      return executeTool(id, token, input);
    },

    async end(id, token, mode) {
      const entry = requireSession(id, token);
      if (mode && mode !== (entry.chat ? 'text' : 'voice')) throw notFound();
      const providerEnded = await discard(entry);
      return entry.chat ? { ended: true } : { ended: true, provider_ended: providerEnded };
    },
    async close() { await Promise.allSettled([...sessions.values()].map(discard)); },
    diagnostics() { return { active_sessions: sessions.size, starting_sessions: starting, cached_tool_calls: [...sessions.values()].reduce((sum, entry) => sum + entry.toolCalls.size, 0), stored_transcripts: 0, stored_plans: 0 }; },
  });

  // Clean up abandoned tabs without capping the length of a connected call.
  function refreshBrowserLease(entry) {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => { discard(entry).catch(() => {}); }, 120_000);
    entry.timer.unref();
  }

  async function executeTool(id, token, input) {
    const entry = requireSession(id, token);
    const envelope = toolEnvelopeSchema.safeParse(input);
    if (!envelope.success || (input.name === 'luna_plan_journey' && (!transitEnabled || fictional || !journeyPlanner))) throw new PublicError(400, 'invalid_tool_call', 'Only an enabled Luna lookup is allowed.');
    let args;
    try { args = (input.name === 'luna_plan_journey' ? journeyRequestSchema : searchRequestSchema).parse(typeof input.arguments === 'string' ? JSON.parse(input.arguments) : input.arguments); }
    catch { throw new PublicError(400, 'invalid_tool_arguments', 'Luna needs valid needs, origin and caller constraints.'); }
    const fingerprint = digest(JSON.stringify({ name: input.name, arguments: args })).toString('hex');
    const existing = entry.toolCalls.get(input.call_id);
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new PublicError(409, 'conflicting_tool_call', 'A tool call ID cannot be reused with different arguments.');
      return existing.promise;
    }
    if (entry.toolCalls.size >= maxTools) throw new PublicError(429, 'tool_limit', 'The resource lookup limit for this test has been reached.');
    const promise = (async () => {
      let output;
      try { output = input.name === 'luna_plan_journey' ? await journeyPlanner.plan(args, entry.journeyContext) : await luna.searchResources(args); }
      catch { output = input.name === 'luna_plan_journey'
        ? { kind:'transit_journey', status:'unavailable', fictional:false, itineraries:[], reason:'The journey lookup failed. No directions or arrival estimate are available.' }
        : { status: 'error', fictional, candidates: [], sources: [], primary: null, backup: null, uncertainties: ['The resource lookup failed. No recommendation is available.'] }; }
      requireSession(id, token);
      if (input.name === 'luna_search_resources' && output.fictional === false) for (const record of output.candidates || []) entry.journeyContext.allowedResourceIds.add(record.id);
      return { output, responseInstructions: guidanceFor(output) };
    })();
    entry.toolCalls.set(input.call_id, { fingerprint, promise });
    return promise;
  }
}
