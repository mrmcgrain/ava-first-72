import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { searchRequestSchema, toolEnvelopeSchema } from '../luna/contracts.mjs';
import { GREETING } from './prompt.mjs';
import { guidanceFor } from './tools.mjs';
import { PublicError } from './realtime.mjs';
import { journeyRequestSchema } from '../routing/contracts.mjs';

const digest = (input) => createHash('sha256').update(input).digest();
const notFound = () => new PublicError(404, 'session_not_found', 'This guest session has ended or could not be found.');

export function createSessionService({ provider, textProvider, luna, journeyPlanner, transitEnabled = false, fictional = true, sessionTtlMs = 300_000, maxSessions = 2, maxTools = 8, maxResponses = 20, now = Date.now, creationLimit = 4, creationWindowMs = 900_000 }) {
  const sessions = new Map();
  let starting = 0;
  let creationTimes = [];

  function requireSession(id, token) {
    const entry = sessions.get(id);
    const hash = digest(typeof token === 'string' ? token : '');
    if (!entry || !timingSafeEqual(hash, entry.tokenHash) || now() >= entry.expiresAt) throw notFound();
    return entry;
  }

  async function discard(entry) {
    clearTimeout(entry.timer);
    sessions.delete(entry.id);
    entry.toolCalls.clear();
    entry.journeyContext.allowedResourceIds.clear();
    entry.journeyContext.locations?.clear();
    entry.journeyContext.confirmation = null;
    entry.chat?.abort.abort();
    if (entry.chat) entry.chat.history = [];
    return entry.chat ? true : provider.hangup(entry.callId);
  }

  async function startSession(connect) {
    creationTimes = creationTimes.filter((at) => now() - at < creationWindowMs);
    if (creationTimes.length >= creationLimit || sessions.size + starting >= maxSessions) throw new PublicError(429, 'session_limit', 'The guest test limit has been reached. End an active test or wait before trying again.');
    creationTimes.push(now());
    starting += 1;
    try {
      const id = randomUUID();
      const token = randomBytes(32).toString('base64url');
      const safetyId = digest(id).toString('hex');
      const connection = connect ? await connect(safetyId) : null;
      const chat = connection ? null : { history: [], responses: 0, pending: false, abort: new AbortController() };
      const expiresAt = now() + sessionTtlMs;
      const entry = { id, tokenHash: digest(token), callId: connection?.callId, chat, safetyId, expiresAt, toolCalls: new Map(), journeyContext: { allowedResourceIds: new Set() } };
      entry.timer = setTimeout(() => { discard(entry).catch(() => {}); }, sessionTtlMs);
      entry.timer.unref?.();
      sessions.set(id, entry);
      const session = { id, token, fictional, greeting: GREETING, expiresAt, maxResponses };
      return connection ? { ...session, answerSdp: connection.answerSdp, protocol: connection.protocol || 'realtime' } : session;
    } finally { starting -= 1; }
  }

  return Object.freeze({
    async start(sdp) {
      if (typeof sdp !== 'string' || !sdp.startsWith('v=0\r\n') || !sdp.includes('m=audio ') || sdp.length > 65536) throw new PublicError(400, 'invalid_sdp', 'A valid browser audio connection offer is required.');
      return startSession((safetyId) => provider.open(sdp, safetyId));
    },

    async startSip(callId) {
      return startSession((safetyId) => provider.acceptSip(callId, safetyId));
    },

    async startText() {
      if (!textProvider) throw new PublicError(503, 'text_not_configured', 'Text chat is unavailable on this server.');
      return startSession();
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
      try {
        const turn = await textProvider.reply({
          input: [...chat.history, { role: 'user', content: message.trim() }],
          safetyId: entry.safetyId,
          signal: chat.abort.signal,
          execute: (call) => executeTool(id, token, call),
        });
        requireSession(id, token);
        chat.history = turn.history;
        return { reply: turn.reply, result: turn.result };
      } finally {
        chat.pending = false;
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
