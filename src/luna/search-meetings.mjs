import { readFile } from 'node:fs/promises';
import { meetingCatalogSchema } from '../resources/meeting-catalog.mjs';

const pilotSources = new Map([['phoenix-aa', 'AA'], ['arizona-na', 'NA']]);
const cities = new Set([
  'avondale', 'buckeye', 'carefree', 'cave creek', 'chandler', 'el mirage', 'fountain hills',
  'gilbert', 'glendale', 'goodyear', 'laveen', 'litchfield park', 'mesa', 'paradise valley',
  'peoria', 'phoenix', 'queen creek', 'scottsdale', 'sun city', 'sun city west', 'surprise',
  'tempe', 'tolleson', 'youngtown',
]);
// Official metro Phoenix directory: Phoenix, East Valley, and West Valley.
const metroNaAreas = new Set(['1191', '1192', '1193']);
const tags = new Set(['open', 'closed', 'spanish', 'wheelchair_accessible', 'beginner', 'men', 'women', 'lgbtq', 'young_people']);
const freshnessMs = 7 * 24 * 60 * 60_000;
const normalize = (value) => value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/ +/g, ' ').trim();
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit' });
const aa = /^(aa|alcoholics anonymous)( meeting(s)?)?$/;
const na = /^(na|narcotics anonymous)( meeting(s)?)?$/;
const generic = /^(12 step|twelve step)( meetings?)?$|^(recovery|peer support) meetings?$/;

export function meetingIntent(needs) {
  const wanted = new Set();
  for (const raw of needs) {
    const need = normalize(raw);
    if (aa.test(need) || generic.test(need)) wanted.add('AA');
    if (na.test(need) || generic.test(need)) wanted.add('NA');
  }
  return wanted;
}

export function createMeetingSearch(raw, now = Date.now) {
  const catalog = meetingCatalogSchema.parse(raw);
  const sources = catalog.sources.filter((s) => pilotSources.has(s.key));
  if (sources.length !== pilotSources.size || sources.some((source) => source.status === 'failed')) {
    throw new Error('Both metro Phoenix meeting sources are required.');
  }
  const rows = sources.flatMap((source) => source.meetings
    .filter((row) => row.fellowship === pilotSources.get(source.key) && row.format !== 'online'
      && row.timezone === 'America/Phoenix' && row.address && /^\d+\s+\S/.test(row.address.trim())
      && !/\b(?:p\.?\s*o\.?\s*box|confidential|undisclosed)\b/i.test(row.address)
      && normalize(row.city || '')
      && (cities.has(normalize(row.city)) || (row.fellowship === 'NA' && metroNaAreas.has(row.service_area_id))))
    .map((row) => ({
      id: `meeting:${source.key}:${row.sourceMeetingId}`,
      name: row.name, venue: row.venueName,
      address: [row.address, row.city, `AZ ${row.postalCode || ''}`.trim()].join(', '),
      city: normalize(row.city), zip: row.postalCode?.match(/^\d{5}(?=-|$)/)?.[0],
      weekday: row.dayOfWeek, start: row.startTime, fellowship: row.fellowship,
      format: row.format, tags: row.characteristics.filter((tag) => tags.has(tag)),
      source: { kind: 'official_meeting_directory', name: source.name, url: source.directory_url, fetched_at: source.fetched_at },
    })));

  const isFresh = (source, at) => {
    const age = at - Date.parse(source.fetched_at);
    return age >= 0 && age <= freshnessMs;
  };
  const freshRows = (at) => rows.filter((row) => isFresh(row.source, at));
  function occurrences(row, at, window) {
    const startDate = day.format(new Date(at));
    const midnight = Date.parse(`${startDate}T00:00:00-07:00`);
    const days = window === 'tomorrow' ? [1] : window === 'next' ? [0, 1] : [0];
    return days.flatMap((offset) => {
      const date = day.format(new Date(midnight + offset * 86400_000));
      const start = Date.parse(`${date}T${row.start}:00-07:00`);
      if (new Date(`${date}T12:00:00Z`).getUTCDay() !== row.weekday || start <= at
        || (window === 'tonight' && row.start < '17:00')) return [];
      return [{ id: `${row.id}:${date}`, name: row.name, venue: row.venue, address: row.address,
        fellowship: row.fellowship, format: row.format, tags: row.tags,
        starts_at: new Date(start).toISOString(), local_date: date, local_time: row.start, source: row.source }];
    });
  }
  return {
    available: () => freshRows(now()).length > 0,
    summary: () => sources.map((source) => ({
      key: source.key, label: source.name, program: pilotSources.get(source.key),
      stored: rows.filter((row) => row.source.url === source.directory_url).length,
      available: freshRows(now()).filter((row) => row.source.url === source.directory_url).length,
      fetched_at: source.fetched_at, status: isFresh(source, now()) ? source.status : 'stale',
    })),
    search(request, wanted) {
      const at = now();
      const locality = normalize(request.origin.description);
      const zip = locality.match(/\b\d{5}\b/)?.[0];
      const cityName = locality.replace(/\b\d{5}\b/, '').trim().replace(/ (?:az|arizona)$/, '');
      const knownCity = cities.has(cityName) || rows.some((row) => row.city === cityName && wanted.has(row.fellowship));
      const city = knownCity ? cityName : null;
      const selected = sources.filter((source) => wanted.has(pilotSources.get(source.key)));
      const listed = selected.filter((source) => isFresh(source, at));
      const fallback = selected.map((source) => ({ name: source.name, url: source.directory_url }));
      const base = { kind: 'recovery_meetings', fictional: false, candidates: [], directories: fallback,
        uncertainties: ['Confirm the schedule, entrance and any accessibility needs with the source before leaving.'] };
      if (!listed.length) return { ...base, status: 'unavailable', reason: 'The saved meeting schedule has expired. Check the official directory for current options.' };
      if (request.origin.confidence !== 'caller_reported' || (!city && (!zip || cityName))) {
        return { ...base, status: 'needs_location', reason: 'What city or ZIP should I search in the Phoenix-area meeting directories?' };
      }
      const window = request.meeting_window || 'next';
      const candidates = freshRows(at)
        .filter((row) => wanted.has(row.fellowship) && (zip ? row.zip === zip && (!city || row.city === city) : row.city === city))
        .flatMap((row) => occurrences(row, at, window))
        .sort((a,b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id)).slice(0, 2);
      return { ...base, status: candidates.length ? 'partial' : 'no_match', candidates,
        sources: listed.map((source) => ({ name: source.name, url: source.directory_url, fetched_at: source.fetched_at })),
        ...(listed.length < selected.length ? { reason: 'One requested directory has expired. Check it directly for current listings.' }
          : candidates.length ? {} : { reason: 'No upcoming match was found for this city or ZIP and time window. Try a nearby city or check the official directory.' }) };
    },
    resolve(id) {
      const at = now();
      const date = id.slice(-10);
      const row = freshRows(at).find((entry) => id === `${entry.id}:${date}`);
      const occurrence = row && ['today', 'tomorrow'].flatMap((window) => occurrences(row, at, window)).find((entry) => entry.id === id);
      return occurrence ? { ...occurrence, kind: 'recovery_meeting' } : null;
    },
  };
}

export async function loadMeetingSearch(config) {
  // This release gate is restricted to the authenticated private browser deployment.
  if (config.catalogBackend !== '211-postgres' || config.publicOrigin !== 'https://projects.nullcorp.dev'
    || process.env.AVA_PHOENIX_MEETINGS === '0') return null;
  try {
    return createMeetingSearch(JSON.parse(await readFile(new URL('../../catalog/phoenix-meetings.json', import.meta.url), 'utf8')));
  } catch {
    console.warn('Phoenix recovery meetings unavailable: missing or invalid pilot snapshot.');
    return null;
  }
}
