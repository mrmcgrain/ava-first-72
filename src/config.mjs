import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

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
  return {
    apiKey,
    port,
    model: env.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1-mini',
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
    releaseSha,
  };
}
