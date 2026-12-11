import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { readSummarySmsConfig } from './phone/summary-sms.mjs';
import { readTwilioVoiceConfig } from './phone/twilio.mjs';

export function readConfig(env = process.env) {
  let apiKey = env.OPENAI_API_KEY?.trim() || '';
  if (!apiKey && env.OPENAI_API_KEY_FILE) {
    try {
      // Read exactly one approved value. Never import other settings or copy the file.
      apiKey = parseEnv(readFileSync(env.OPENAI_API_KEY_FILE, 'utf8')).OPENAI_API_KEY?.trim() || '';
    } catch { throw new Error('Unable to read the authorized OpenAI credential file.'); }
  }
  const port = Number(env.PORT || 3072);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid local port.');
  const voiceApi = env.OPENAI_VOICE_API || 'live';
  if (!['live', 'realtime'].includes(voiceApi)) throw new Error('OPENAI_VOICE_API must be live or realtime.');
  const catalogBackend = env.CATALOG_BACKEND || 'fixture';
  if (!['fixture', 'postgres', '211-postgres'].includes(catalogBackend)) throw new Error('CATALOG_BACKEND must be fixture, postgres or 211-postgres.');
  let publicOrigin = '';
  if (env.AVA_PUBLIC_ORIGIN) {
    let parsed;
    try { parsed = new URL(env.AVA_PUBLIC_ORIGIN); } catch { throw new Error('AVA_PUBLIC_ORIGIN must be an HTTPS origin.'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error('AVA_PUBLIC_ORIGIN must be an HTTPS origin without a path or credentials.');
    }
    publicOrigin = parsed.origin;
  }
  const releaseSha = env.AVA_RELEASE_SHA || '';
  if (releaseSha && !/^[a-f0-9]{40}$/.test(releaseSha)) throw new Error('AVA_RELEASE_SHA must be a full Git commit SHA.');
  const transitEnabled = env.AVA_TRANSIT_ENABLED === '1';
  if (transitEnabled && catalogBackend !== '211-postgres') throw new Error('Transit planning requires the real gated resource catalog.');
  const transitUrl = env.AVA_TRANSIT_URL || 'http://127.0.0.1:3082';
  const engine = new URL(transitUrl);
  if (engine.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(engine.hostname) || engine.username || engine.password || engine.pathname !== '/' || engine.search || engine.hash) throw new Error('AVA_TRANSIT_URL must be a loopback HTTP origin.');
  const geocoderUrl = new URL(env.AVA_GEOCODER_URL || 'https://nominatim.openstreetmap.org/search');
  if ((geocoderUrl.protocol !== 'https:' && !(geocoderUrl.protocol === 'http:' && ['127.0.0.1','localhost','[::1]'].includes(geocoderUrl.hostname))) || geocoderUrl.username || geocoderUrl.password || geocoderUrl.search || geocoderUrl.hash) throw new Error('AVA_GEOCODER_URL must be an HTTPS or loopback Nominatim-compatible endpoint without credentials.');
  const liveSipSecret = env.AVA_OPENAI_LIVE_SIP_WEBHOOK_SECRET?.trim() || '';
  if (liveSipSecret && (!apiKey || !publicOrigin || !/^whsec_[A-Za-z0-9+/_-]{24,}={0,2}$/.test(liveSipSecret))) {
    throw new Error('OpenAI Live SIP requires the inbound webhook signing secret, public origin and model access.');
  }
  const debugHistoryPath = env.AVA_DEBUG_HISTORY_PATH || '';
  const debugAdminToken = env.AVA_DEBUG_ADMIN_TOKEN || '';
  if (Boolean(debugHistoryPath) !== Boolean(debugAdminToken) || (debugAdminToken && debugAdminToken.length < 32)) {
    throw new Error('Debug history requires AVA_DEBUG_HISTORY_PATH and an admin token of at least 32 characters.');
  }
  return {
    debugHistoryPath,
    debugAdminToken,
    apiKey,
    liveSipSecret,
    summarySms: readSummarySmsConfig(env, { liveSipSecret, catalogBackend }),
    port,
    voiceApi,
    model: voiceApi === 'live' ? env.OPENAI_LIVE_MODEL || 'gpt-live-1.1' : env.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1',
    backendModel: env.OPENAI_BACKEND_MODEL || 'gpt-6-sol',
    catalogBackend,
    databaseUrl: env.DATABASE_URL,
    fictional: catalogBackend !== '211-postgres',
    scenarioTime: catalogBackend === '211-postgres' ? null : '2026-11-20T11:00:00-07:00',
    sessionTtlMs: 300_000,
    maxSessions: 2,
    maxTools: 8,
    maxResponses: 20,
    devOrigin: env.AVA_DEV_ORIGIN || '',
    publicOrigin,
    twilioVoice: readTwilioVoiceConfig(env, publicOrigin, apiKey),
    releaseSha,
    transitEnabled,
    transitUrl: engine.origin,
    transitDataDirectory: env.AVA_TRANSIT_DATA_DIR || '',
    geocoderUrl: geocoderUrl.toString(),
  };
}
