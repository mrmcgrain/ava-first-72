import { readConfig } from './config.mjs';
import { createApp } from './app.mjs';
import { createLuna } from './luna/search.mjs';
import { loadFixtureCatalog } from './resources/catalog.mjs';
import { createRealtimeProvider } from './voice/realtime.mjs';
import { createSessionService } from './voice/sessions.mjs';
import { createKnowledgeService } from './knowledge.mjs';

const config = readConfig();
const catalog = config.catalogBackend === '211-postgres'
  ? await (await import('./resources/211-postgres.mjs')).load211PostgresCatalog(config.databaseUrl)
  : config.catalogBackend === 'postgres'
  ? await (await import('./resources/prisma-catalog.mjs')).loadPrismaCatalog(config.databaseUrl)
  : await loadFixtureCatalog();
const luna = createLuna({ catalog, scenarioTime: config.scenarioTime });
const provider = createRealtimeProvider(config);
const sessions = createSessionService({ ...config, provider, luna });
const knowledge = createKnowledgeService({ catalog, config });
const app = createApp({ sessions, config, catalogKind: catalog.kind, catalogSummary: catalog.summary, knowledge });
const server = app.listen(config.port, '127.0.0.1', () => {
  console.log(`Ava First 72: http://localhost:${config.port}. Catalog: ${catalog.kind}.`);
  console.log(`Guest mode. Voice ${config.apiKey ? 'configured' : 'not configured'}. Routing and saves unavailable.`);
});
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  server.close();
  await sessions.close();
  await catalog.close();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
