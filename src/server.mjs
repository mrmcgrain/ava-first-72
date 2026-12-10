import { readConfig } from './config.mjs';
import { createApp } from './app.mjs';
import { createLuna } from './luna/search.mjs';
import { loadFixtureCatalog } from './resources/catalog.mjs';
import { createRealtimeProvider } from './voice/realtime.mjs';
import { createLiveProvider } from './voice/live.mjs';
import { createTextProvider } from './voice/text.mjs';
import { createSessionService } from './voice/sessions.mjs';
import { createKnowledgeService } from './knowledge.mjs';
import { readFile } from 'node:fs/promises';
import { createTransitFeeds, startTransitFeedBridge } from './routing/feeds.mjs';
import { createJourneyPlanner } from './routing/journey.mjs';
import { createGeocoder } from './routing/geocode.mjs';
import { openDebugHistory } from './phone/debug-history.mjs';
import { createLiveSip } from './phone/live-sip.mjs';

import { openChannelGates, channelCatalog, channelMeetings } from './resources/channel-gates.mjs';
import { loadMeetingSearch } from './luna/search-meetings.mjs';

const config = readConfig();
const meetingSearch = await loadMeetingSearch(config);
const browserConfig = { ...config, meetingSearch };
const history = config.debugHistoryPath && openDebugHistory(config.debugHistoryPath);
const catalog = config.catalogBackend === '211-postgres'
  ? await (await import('./resources/211-postgres.mjs')).load211PostgresCatalog(config.databaseUrl, {
    shelterPilot: config.publicOrigin === 'https://projects.nullcorp.dev' && process.env.AVA_SHELTER_PILOT !== '0',
  })
  : config.catalogBackend === 'postgres'
  ? await (await import('./resources/prisma-catalog.mjs')).loadPrismaCatalog(config.databaseUrl)
  : await loadFixtureCatalog();
const channelGates = config.catalogBackend === '211-postgres'
  ? await openChannelGates(process.env.STATE_DIRECTORY, process.env.AVA_GATE_ADMIN_KEY_SHA256)
  : null;
const luna = createLuna({ catalog, scenarioTime: config.scenarioTime });
function pilotLuna(channel) {
  const current = () => channelGates.current()[channel];
  return createLuna({
    catalog: channelGates ? channelCatalog(catalog, current) : catalog,
    meetingSearch: channelGates ? channelMeetings(meetingSearch, current) : meetingSearch,
    scenarioTime: config.scenarioTime,
  });
}
const webLuna = channelGates || meetingSearch ? pilotLuna('web') : luna;
const sipLuna = channelGates ? pilotLuna('sip') : webLuna;
let journeyPlanner, webJourneyPlanner, sipJourneyPlanner, feedBridge;
if (config.transitEnabled) {
  const directory = config.transitDataDirectory || new URL('../.local/transit/graph/', import.meta.url).pathname;
  const manifest = JSON.parse(await readFile(`${directory}/manifest.json`, 'utf8'));
  const feeds = createTransitFeeds();
  const routing = { manifest, engineUrl: config.transitUrl, feeds, geocoder: createGeocoder({bounds:manifest.bounds,endpoint:config.geocoderUrl}) };
  journeyPlanner = createJourneyPlanner({ ...routing, luna });
  webJourneyPlanner = webLuna === luna ? journeyPlanner : createJourneyPlanner({ ...routing, luna: webLuna });
  sipJourneyPlanner = sipLuna === webLuna ? webJourneyPlanner : createJourneyPlanner({ ...routing, luna: sipLuna });
  feedBridge = await startTransitFeedBridge(feeds);
}
const provider = config.voiceApi === 'live' ? createLiveProvider(config) : createRealtimeProvider(config);
const textProvider = config.apiKey && createTextProvider(config);
const sessions = createSessionService({ ...config, callTtlMs: null, history, provider, textProvider, luna: webLuna, journeyPlanner: webJourneyPlanner });
const phoneSessions = config.twilioVoice && createSessionService({ ...config, callTtlMs: null, history, textProvider, luna, journeyPlanner });
const sipProvider = config.liveSipSecret && createLiveProvider(config);
const sipSessions = sipProvider && createSessionService({ ...config, callTtlMs: null, history, provider: sipProvider, luna: sipLuna, journeyPlanner: sipJourneyPlanner });
const liveSip = sipSessions && createLiveSip({ sessions: sipSessions, provider: sipProvider, config, history });
const knowledge = createKnowledgeService({ catalog, config: browserConfig, sipConfigured: Boolean(liveSip), channelGates });
const app = createApp({ sessions, config: browserConfig, catalogKind: catalog.kind, catalogSummary: catalog.summary, knowledge, phoneSessions, liveSip, channelGates, history });
const server = app.listen(config.port, '127.0.0.1', () => {
  console.log(`Ava First 72: http://localhost:${config.port}. Catalog: ${catalog.kind}.`);
  console.log(`Guest mode. Voice ${config.apiKey ? 'configured' : 'not configured'}. Transit ${config.transitEnabled ? 'configured' : 'disabled'}. Debug history ${history ? 'enabled' : 'disabled'}.`);
});
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  const drained = new Promise((resolve) => server.close(resolve));
  await sessions.close();
  await phoneSessions?.close();
  if (liveSip) { await liveSip.close(); await sipSessions.close(); }
  await feedBridge?.close();
  await catalog.close();
  await drained;
  history?.close?.();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
