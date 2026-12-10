import express from 'express';
import { fileURLToPath } from 'node:url';
import { PublicError } from './voice/realtime.mjs';
import { capabilities } from './scope.mjs';
import { createTwilioVoice, TWILIO_VOICE_PATH } from './phone/twilio.mjs';
import { gateChange } from './resources/channel-gates.mjs';
import { LIVE_SIP_PATH } from './phone/live-sip.mjs';

export function createApp({ sessions, config, catalogKind, catalogSummary = null, knowledge, phoneSessions, liveSip, channelGates }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'microphone=(self), camera=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.openai.com wss://api.openai.com; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    const port = req.socket.localPort;
    const allowedHosts = [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`];
    const origin = req.get('origin');
    const allowedOrigins = allowedHosts.map((host) => `http://${host}`);
    if (config.publicOrigin) {
      allowedHosts.push(new URL(config.publicOrigin).host);
      allowedOrigins.push(config.publicOrigin);
    }
    if (config.devOrigin) allowedOrigins.push(config.devOrigin);
    // Opening an ordinary link from chat/email is a cross-site navigation.
    // Permit only the static landing document; API calls retain origin checks.
    const pageNavigation = req.method === 'GET' && req.path === '/'
      && req.get('sec-fetch-mode') === 'navigate' && req.get('sec-fetch-dest') === 'document';
    if (!allowedHosts.includes(req.get('host')) || (!pageNavigation && ((origin && !allowedOrigins.includes(origin)) || req.get('sec-fetch-site') === 'cross-site'))) {
      return next(new PublicError(403, 'origin_not_allowed', 'This demonstration accepts requests from its configured origin only.'));
    }
    next();
  });
  if (liveSip) app.post(LIVE_SIP_PATH, express.raw({ type: 'application/json', limit: '32kb' }), liveSip.handle);
  if (config.twilioVoice && phoneSessions) {
    app.post(TWILIO_VOICE_PATH, express.urlencoded({ extended: false, limit: '12kb', parameterLimit: 64 }), createTwilioVoice({ sessions: phoneSessions, config }));
  }
  app.get('/api/health', (req, res) => res.json({
    status: 'ok', project: 'ava-first-72', fictional: config.fictional !== false, voice_configured: Boolean(config.apiKey), text_configured: Boolean(config.apiKey),
    release: config.releaseSha || 'local',
    voice: { api: config.voiceApi || 'realtime', model: config.model, backend_model: config.voiceApi === 'live' ? config.backendModel : null },
    catalog: catalogKind, catalog_summary: catalogSummary, scenario_time: config.scenarioTime,
    capabilities: {...capabilities,meeting_search:config.meetingSearch?.available() || false, sip_meeting_search:Boolean(liveSip && config.meetingSearch?.available()),public_contacts:capabilities.public_contacts && config.fictional === false,routing:Boolean(config.transitEnabled) && config.fictional === false},
    limits: { session_seconds: config.sessionTtlMs / 1000, unique_tool_calls: config.maxTools, responses: config.maxResponses },
  }));
  if (channelGates) app.put('/api/knowledge/channel-gates', express.json({ limit: '1kb' }), async (req, res) => {
    if (!config.publicOrigin || req.get('origin') !== config.publicOrigin || !channelGates.authorized(req.get('x-ava-admin-key'))) {
      return res.sendStatus(403);
    }
    const change = gateChange.safeParse(req.body);
    if (!change.success) return res.sendStatus(400);
    res.json({ overrides: await channelGates.set(change.data) });
  });
  app.get('/api/knowledge', async (req, res) => {
    if (!knowledge) throw new PublicError(503, 'knowledge_unavailable', 'Knowledge status is unavailable.');
    res.json(await knowledge.overview());
  });
  app.get('/api/knowledge/resources', async (req, res) => {
    if (!knowledge) throw new PublicError(503, 'knowledge_unavailable', 'Knowledge status is unavailable.');
    res.json(await knowledge.resources(req.query));
  });
  app.get('/api/knowledge/contacts', async (req, res) => {
    if (!knowledge) throw new PublicError(503, 'knowledge_unavailable', 'Knowledge status is unavailable.');
    res.json(await knowledge.contacts(req.query));
  });
  app.post('/api/voice/sessions', express.text({ type: 'application/sdp', limit: '64kb' }), async (req, res) => {
    let disconnected = false;
    res.on('close', () => { if (!res.writableEnded) disconnected = true; });
    const session = await sessions.start(req.body);
    if (disconnected) { await sessions.end(session.id, session.token).catch(() => {}); return; }
    res.status(201).json(session);
  });
  // Keep Authorization available for the private VPS HTTP Basic login.
  const token = (req) => req.get('x-ava-session-token') || req.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1] || '';
  app.post('/api/text/sessions', async (req, res) => {
    const session = await sessions.startText();
    if (res.destroyed) { await sessions.end(session.id, session.token).catch(() => {}); return; }
    res.status(201).json(session);
  });
  app.post('/api/text/sessions/:id/messages', express.json({ limit: '12kb' }), async (req, res) => {
    res.json(await sessions.sendText(req.params.id, token(req), req.body?.message));
  });
  app.delete('/api/text/sessions/:id', async (req, res) => res.json(await sessions.end(req.params.id, token(req), 'text')));
  app.post('/api/voice/sessions/:id/tools', express.json({ limit: '12kb' }), async (req, res) => {
    res.json(await sessions.execute(req.params.id, token(req), req.body));
  });
  app.delete('/api/voice/sessions/:id', async (req, res) => res.json(await sessions.end(req.params.id, token(req), 'voice')));
  app.use('/api', (req, res) => res.status(404).json({ error: 'This feature is not enabled in the first slice.', code: 'not_available' }));
  app.use(express.static(fileURLToPath(new URL('../web/dist', import.meta.url))));
  app.use((req, res) => res.status(404).send('Build the browser client with npm run build, then open the root URL.'));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const known = error instanceof PublicError;
    const status = known ? error.status : error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 500;
    res.status(status).json({ error: known ? error.message : status === 413 ? 'Request is too large.' : status === 400 ? 'Invalid JSON request.' : 'This test request could not be completed.', code: known ? error.code : 'request_failed' });
  });
  return app;
}
