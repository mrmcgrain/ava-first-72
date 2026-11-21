// One request per second across this process, as required by Nominatim's policy.
// Caller locations are cached only in the caller's short-lived session context.
let nextRequestAt = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

export function withinBounds(point, bounds) {
  return Number.isFinite(point.lat) && Number.isFinite(point.lon)
    && point.lon >= bounds[0] && point.lat >= bounds[1] && point.lon <= bounds[2] && point.lat <= bounds[3];
}

export function createGeocoder({ bounds, fetchImpl = fetch, throttle = true, endpoint = NOMINATIM }) {
  const service = new URL(endpoint);
  const publicService = service.origin === new URL(NOMINATIM).origin;
  const publicDestinations = new Map();
  return {
    async locate(description, context = new Map(), { purpose = 'origin' } = {}) {
      const key = description.trim().toLowerCase();
      if (context.has(key)) return context.get(key);
      if (publicService && purpose === 'origin' && /^\d+[a-z]?\s+\S/i.test(key)) return { status:'needs_clarification',reason:'For this pilot, give a nearby public landmark or intersection instead of a home or private street address. Private-address geocoding requires a privately hosted mapping provider.' };
      const known = purpose === 'destination' ? publicDestinations.get(key) : null;
      if (known && Date.now()-known.at < 86_400_000) { context.set(key,known.value); return known.value; }
      // A ZIP/city is adequate for resource search, but never for boarding directions.
      if (/^\d{5}(?:-\d{4})?$/.test(key)) return { status: 'needs_clarification', reason: 'Please give a street address, cross streets or a specific landmark. A ZIP code is too broad for boarding directions.' };
      if (throttle) {
        const wait = Math.max(0, nextRequestAt - Date.now());
        nextRequestAt = Date.now() + wait + 1100;
        if (wait) await sleep(wait);
      }
      const url = new URL(service);
      url.search = new URLSearchParams({ q: description, format: 'jsonv2', addressdetails: '1', limit: '3', countrycodes: 'us', bounded: '1', viewbox: `${bounds[0]},${bounds[3]},${bounds[2]},${bounds[1]}` }).toString();
      const response = await fetchImpl(url, { headers: { 'User-Agent': 'AvaFirst72-PrivatePilot/0.1 (+https://receptionist.nullcorp.dev/ava-first-72/)', Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('Location lookup is unavailable.');
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('Invalid location lookup.');
      const matches = rows.map((r) => ({ label: String(r.display_name || '').slice(0, 500), lat: Number(r.lat), lon: Number(r.lon), precision: Number(r.place_rank), source: 'OpenStreetMap Nominatim' }))
        .filter((p) => withinBounds(p, bounds) && p.precision > 20 && p.label);
      const distance = (a, b) => Math.hypot((a.lat - b.lat) * 111000, (a.lon - b.lon) * 93000);
      const distinct = matches.filter((p, i) => matches.findIndex((other) => distance(p, other) < 120) === i);
      const result = !distinct.length
        ? { status: 'needs_clarification', reason: 'No precise location was found in the loaded transit area. Ask for an exact address or specific landmark and city.' }
        : distinct.length > 1
          ? { status: 'needs_clarification', reason: 'More than one location matches. Ask which exact place the caller means.', matches: distinct }
          : { status: 'matched', ...distinct[0] };
      context.set(key, result);
      if (purpose === 'destination') {
        if (publicDestinations.size >= 256) publicDestinations.delete(publicDestinations.keys().next().value);
        publicDestinations.set(key,{at:Date.now(),value:result});
      }
      return result;
    },
  };
}
