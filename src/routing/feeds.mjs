import { createServer } from 'node:http';
import gtfs from 'gtfs-realtime-bindings';

const CATALOG = 'https://www.phoenixopendata.com/api/3/action/package_show?id=general-transit-feed-specification';
const IDS = { trips: '800ab03c-05a0-4a03-9e79-b52be3120df7', alerts: 'cdc8d86f-5bf1-4d0e-a92c-690847af64e7' };
const TYPES = { trips: 'tripUpdate', alerts: 'alert' };
const encoder = gtfs.transit_realtime.FeedMessage;
const stamp = (value) => Number(value?.toString?.() ?? value);
const datedTrip = (trip) => `${trip?.tripId || ''}|${trip?.startDate || ''}|${trip?.startTime || ''}`;
export { datedTrip };

export function createTransitFeeds({ fetchImpl = fetch, now = Date.now } = {}) {
  let catalogPromise;
  const cache = new Map();
  const pending = new Map();
  async function json(url) {
    const r = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('Transit feed unavailable.');
    const text = await r.text();
    if (text.length > 8_000_000) throw new Error('Transit feed too large.');
    return JSON.parse(text);
  }
  async function urls() {
    if (!catalogPromise) catalogPromise = json(CATALOG).then((j) => {
      if (!j.success) throw new Error('Transit catalog unavailable.');
      return Object.fromEntries(Object.entries(IDS).map(([kind, id]) => {
        const u = new URL(j.result.resources.find((r) => r.id === id)?.url);
        if (u.protocol !== 'https:' || !['mna.mecatran.com', 'app.mecatran.com'].includes(u.hostname) || u.username || u.password || !u.pathname.startsWith('/utw/ws/gtfsfeed/')) throw new Error('Invalid transit catalog origin.');
        u.searchParams.set('asJson', 'true');
        return [kind, u.toString()];
      }));
    }).catch(() => { catalogPromise = undefined; throw new Error('Transit source lookup unavailable.'); });
    return catalogPromise;
  }
  return Object.freeze({
    async get(kind) {
      if (!IDS[kind]) throw new Error('Unknown feed.');
      const cached = cache.get(kind);
      if (cached && now() - cached.fetchedAt < 20_000 && now() - cached.publishedAt <= (kind === 'trips' ? 90_000 : 600_000)) return cached;
      if (pending.has(kind)) return pending.get(kind);
      const work = (async () => {
        const j = await json((await urls())[kind]);
        const publishedAt = stamp(j.header?.timestamp) * 1000;
        const age = now() - publishedAt;
        if (!Number.isFinite(publishedAt) || age < -15_000 || age > (kind === 'trips' ? 90_000 : 600_000) || !Array.isArray(j.entity)) throw new Error('Live feed is stale or invalid.');
        const freshTrips = new Set();
        const canceledTrips = new Set();
        const tripTimestamps = new Map();
        const entities = j.entity.filter((e) => {
          if (!e[TYPES[kind]]) return false;
          if (kind !== 'trips') return true;
          const t = e.tripUpdate;
          const timestamp = stamp(t.timestamp) * 1000;
          if (!Number.isFinite(timestamp) || now() - timestamp > 90_000 || timestamp > now() + 15_000) return false;
          freshTrips.add(datedTrip(t.trip));
          tripTimestamps.set(datedTrip(t.trip), timestamp);
          if (['CANCELED', 'DELETED', 3, 7].includes(t.trip?.scheduleRelationship)) canceledTrips.add(datedTrip(t.trip));
          return true;
        });
        const message = encoder.fromObject({ ...j, entity: entities });
        const value = { protobuf: encoder.encode(message).finish(), publishedAt, fetchedAt: now(), freshTrips, canceledTrips, tripTimestamps, received: j.entity.length, accepted: entities.length };
        cache.set(kind, value);
        return value;
      })();
      pending.set(kind, work);
      try { return await work; } finally { pending.delete(kind); }
    },
    summary() {
      return Object.fromEntries([...cache].map(([kind, s]) => [kind, { published_at: new Date(s.publishedAt).toISOString(), fetched_at: new Date(s.fetchedAt).toISOString(), received: s.received, accepted: s.accepted }]));
    },
  });
}

// Separate loopback listener, never exposed through the public app/Nginx path.
// OTP sees only local URLs. Upstream credential-bearing URLs never enter its logs.
export async function startTransitFeedBridge(feeds, port = 3083) {
  const server = createServer(async (req, res) => {
    const kind = req.url === '/trips.pb' ? 'trips' : req.url === '/alerts.pb' ? 'alerts' : null;
    if (req.method !== 'GET' || !kind) { res.writeHead(404).end(); return; }
    try {
      const value = await feeds.get(kind);
      res.writeHead(200, { 'Content-Type': 'application/x-protobuf', 'Cache-Control': 'no-store' }).end(value.protobuf);
    } catch { res.writeHead(503, { 'Cache-Control': 'no-store' }).end('Transit data is unavailable.'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return { close: () => new Promise((resolve) => server.close(resolve)), server };
}
