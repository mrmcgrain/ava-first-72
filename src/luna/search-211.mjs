import { canRefer, screeningQuestion } from './shelter.mjs';
import { gateDefinitions, resourceAccess, review211Resource } from '../resources/211-policy.mjs';
const normalize = (s = '') => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const contains = (text, phrase) => Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
const ignored = new Set(['i','a','an','the','need','needs','help','with','for','to','in','near','me','my','please','some','at','and','of','can','get','find','would','like','am','im','today']);
const tokens = (s) => normalize(s).split(' ').filter((w) => w && !ignored.has(w));

function addressLocality(address) {
  // Imported addresses end in City, County, AZ, ZIP (optionally ZIP+4).
  const match = String(address || '').match(/,\s*([^,]+),\s*([^,]+),\s*AZ,?\s+(\d{5})(?:-\d{4})?\s*$/i);
  return match ? { city: normalize(match[1]), county: normalize(match[2]), zip: match[3] } : {};
}

const levels = {
  detox: /\b(detox(?:ification)?|withdrawal management)\b/,
  outpatient: /\b(outpatient|iop)\b/,
  residential: /\b(residential)\b/,
};
const topics = {
  tobacco: /\b(tobacco|nicotine|smok(?:e|ing|ers)|vaping|vape)\b/,
  opioid: /\b(opioids?|opiates?|fentanyl|heroin|naloxone|oarline)\b/,
  family: /\b(pregnan\w*|postpartum|newborn|shift)\b/,
  support: /\b(hopi|native|prevention|peer|wellness|sobriety|community support)\b/,
};

function ageRequirement(record) {
  const eligibility = record.eligibility_text || '';
  const minimums = [...eligibility.matchAll(/\b(\d{2,3})\s*(?:\+|(?:years?(?: of age| old)?\s*)?(?:and|or)\s+(?:older|over|up)\b)/gi)]
    .map((match) => Number(match[1]))
    .filter((age) => age >= 50);
  if (minimums.length) return Math.min(...minimums);
  const senior = /\b(?:seniors?|older adults?)\b/i.test(eligibility)
    || /\b(?:senior (?:center|services|help line|program)|aging seniors)\b/i.test(record.name);
  // Without a published minimum, age alone cannot establish this screening.
  return senior ? Infinity : undefined;
}

export async function search211({ snapshot, request, routePlanner, at, destinationLookup = false }) {
  const exportsById = new Map(snapshot.exports.map((e) => [e.id, e]));
  const memberships = new Map(snapshot.resources.map((r) => [r.id, []]));
  for (const m of snapshot.memberships) memberships.get(m.resource_id).push(m);
  const { enabled, allowed } = resourceAccess(snapshot);
  const searches = request.needs.map((need) => {
    const normalized = normalize(need);
    const matches = gateDefinitions.map((g) => ({ g, specificity: Math.max(0, ...[g.key,g.label,...g.aliases].filter((term) => contains(normalized,normalize(term))).map((term) => normalize(term).split(' ').length)) }));
    const specificity = Math.max(0, ...matches.map((m) => m.specificity));
    const matched = matches.filter((m) => m.specificity > 0 && m.specificity === specificity).map((m) => m.g);
    const gates = matched.filter((g) => enabled.has(g.key)).map((g) => g.key);
    return { need, normalized, words: tokens(need), gates, blocked: matched.length > 0 && gates.length === 0, categories: [...new Set(matched.filter((g) => enabled.has(g.key)).flatMap((g) => g.exports))] };
  });
  const names = new Map(snapshot.resources.map((record) => [record.id, normalize(record.name)]));
  const namedIds = new Set();
  for (const search of searches) {
    const isCategory = gateDefinitions.some((gate) =>
      [gate.key, gate.label, ...gate.aliases].some((term) => normalize(term) === search.normalized));
    for (const [id, name] of names) {
      if (normalize(id) === search.normalized
        || (!isCategory && (name === search.normalized
          || (search.words.length > 1 && contains(name, search.normalized))))) {
        namedIds.add(id);
      }
    }
  }
  const localities = new Map(snapshot.resources.map((record) => [record.id, addressLocality(record.address)]));
  const origin = request.origin.confidence === 'caller_reported' ? normalize(request.origin.description) : '';
  const originZip = origin.split(' ').find((word) => /^\d{5}$/.test(word));
  const originCities = [...new Set([...localities.values()].map(({ city }) => city))]
    .filter((city) => contains(origin, city))
    .sort((a, b) => b.length - a.length);
  const originCity = originCities[0];
  const metroPhoenix = !originZip && /\b(metro phoenix|phoenix metro|greater phoenix)\b/.test(origin);
  const originCounties = new Set([...localities.values()].filter(({ city, zip }) =>
    originZip ? zip === originZip : originCity && city === originCity).map(({ county }) => county));
  const question = screeningQuestion(request, namedIds.size > 0 && snapshot.resources.some(r =>
    namedIds.has(r.id) && allowed.has(r.id) && !canRefer(r, allowed.get(r.id))));
  const matchedNeeds = new Set();
  const ranked = [];
  for (const original of snapshot.resources) {
    if (!allowed.has(original.id) || original.id === request.alternative_to) continue;
    if (!canRefer(original, allowed.get(original.id), request.constraints)) continue;
    const record = review211Resource(original, allowed.get(original.id));
    const review = record.provider_review;
    if (!destinationLookup) {
      if (namedIds.size && !namedIds.has(record.id)) continue;
      const minimumAge = ageRequirement(record);
      if (minimumAge !== undefined && !(request.constraints.age >= minimumAge)) continue;
    }
    const groups = [...new Set(memberships.get(record.id).map((m) => m.export_id))];
    const name = normalize(record.name);
    const content = normalize([record.name, record.description, record.eligibility_text, record.intake_text].join(' '));
    const { city, zip } = addressLocality(record.address);
    const zipMatches = Boolean(originZip && originZip === zip);
    const cityMatches = Boolean(originCity && originCity === city);
    let score = 0;
    for (const search of searches) {
      if (search.blocked) continue;
      const exactId = normalize(record.id) === search.normalized;
      const categoryMatch = search.gates.some((key) => allowed.get(record.id).has(key));
      if (search.gates.includes('shelter') && !allowed.get(record.id).has('shelter')) continue;
      if (allowed.get(record.id).has('shelter') && !search.gates.includes('shelter')
        && !exactId && name !== search.normalized) continue;
      const textMatch = search.gates.length > 0 && search.words.length > 0 && search.words.every((w) => contains(content, w));
      const nameLookup = name === search.normalized || search.words.length > 1 && contains(name, search.normalized);
      if (!exactId && !categoryMatch && !textMatch && !nameLookup) continue;
      if (review && !destinationLookup && !exactId && !nameLookup && review.topic !== 'general'
        && !topics[review.topic]?.test(search.normalized)) continue;
      const requestedLevels = Object.keys(levels).filter((level) => levels[level].test(search.normalized));
      const detoxSetting = requestedLevels.includes('detox')
        ? /\b(inpatient|hospital|overnight)\b/.test(search.normalized) ? 'inpatient'
          : /\b(outpatient|ambulatory)\b/.test(search.normalized) ? 'ambulatory' : null
        : null;
      if (search.gates.includes('substance-use') && detoxSetting && !exactId && !nameLookup
        && (!review?.levels?.includes('detox') || review.detox_setting !== detoxSetting)) continue;
      if (search.gates.includes('substance-use') && requestedLevels.length && !exactId && !nameLookup
        && !requestedLevels.some((level) => review?.levels?.includes(level))) continue;
      const reviewedCoverage = review && (
        (metroPhoenix && review.directory) ||
        (review.scope === 'statewide' && (originCities.length > 0 || originCounties.size > 0)) ||
        (review.scope === 'county' && originCounties.has(normalize(review.locality))) ||
        (review.scope === 'local' && review.locality && (originZip ? localities.get(record.id).zip === originZip : originCity === normalize(review.locality)))
      );
      if (destinationLookup ? !exactId : !(reviewedCoverage || (originZip ? zipMatches : cityMatches))) continue;
      matchedNeeds.add(search.need);
      score += exactId ? 100000 : 0;
      score += nameLookup ? 10000 : 0;
      score += categoryMatch ? 20 : 0;
      score += search.words.reduce((sum, word) => sum + (contains(name, word) ? 40 : 0) + (contains(content, word) ? 8 : 0), 0);
    }
    if (!score) continue;
    const locationScore = zipMatches ? 4000 : cityMatches ? 500 : 0;
    ranked.push({ record, groups, score: score + locationScore, locationMatch: zipMatches ? 'address_zip_text' : cityMatches ? 'address_text' : metroPhoenix && review?.directory ? 'metro_directory_area' : 'unconfirmed' });
  }
  ranked.sort((a,b) => b.score - a.score || a.record.id.localeCompare(b.record.id));
  // Keep each voice tool result bounded while searching every imported row.
  const candidates = ranked.slice(0, 5).map(({ record, groups, locationMatch }) => {
    const refs = memberships.get(record.id).map((m) => ({ ...m, url: exportsById.get(m.export_id).url, label: exportsById.get(m.export_id).label, downloaded_at: exportsById.get(m.export_id).downloaded_at }));
    const first = refs.find((m) => m.export_id === record.first_export_id);
    return { ...record, record_id: record.id, categories: groups, enabled_service_scope: [...allowed.get(record.id)], source: { id: record.provider_review?.directory ? record.id : `211-arizona:${record.id}`, kind: record.provider_review?.directory ? 'official_treatment_directory' : '211_arizona_export', locator: record.provider_review?.directory_url || first.url, downloaded_at: snapshot.downloaded_at, workbook_sha256: snapshot.workbook_sha256, references: refs, ...(record.provider_review ? { provider: record.provider_review } : {}) }, screening: { status: 'call_first_unverified', eligibility_status: 'unverified', intake_status: 'unknown', reachability: 'unknown', location_match: locationMatch, questions: [] }, unknowns: ['Current hours and intake cutoff need confirmation.', 'Eligibility, required documents and service area need confirmation.', 'Current capacity, funding and availability are unknown.'] };
  });
  const routing = await routePlanner.route({ origin: request.origin, destinations: candidates.map((c) => ({ resource_id: c.id, address: c.address })), departAt: at, modes: request.constraints.mobility, constraints: request.constraints });
  const callable = candidates.filter((c) => c.contact.phone);
  return {
    status: candidates.length ? 'partial' : 'no_match', fictional: false,
    catalog: '211-arizona', current_time: at, downloaded_at: snapshot.downloaded_at,
    needs: request.needs, origin: request.origin,
    matched_categories: [...new Set(searches.flatMap((s) => s.categories))],
    available_categories: gateDefinitions.filter((g) => enabled.has(g.key)).map((g) => g.label),
    enabled_gates: [...enabled],
    gated_needs: searches.filter((s) => s.blocked || !matchedNeeds.has(s.need)).map((s) => s.need),
    unmatched_needs: request.needs.filter((need) => !matchedNeeds.has(need)),
    search_summary: { catalog_resources: snapshot.resources.length, enabled_resources: allowed.size, matching_resources: ranked.length, returned_resources: candidates.length, limit: 5, ranking: 'Enabled service gates first. Local matching uses the caller’s ZIP or city. Explicit metro Phoenix searches include the reviewed metro treatment directory. No distance calculation.' },
    sources: candidates.map((c) => ({ record_id: c.id, source_id: c.source.id, ...c.source, review_status: c.review_status, reviewed_at: null })),
    candidates, excluded: [], primary: null, backup: null,
    call_first: callable[0] ? { record_id: callable[0].id, source_id: callable[0].source.id, basis: 'Imported listing to contact for confirmation. Eligibility, availability and travel are unverified.' } : null,
    alternate_call_first: callable[1] ? { record_id: callable[1].id, source_id: callable[1].source.id } : null,
    routing,
    verification: candidates.map((c) => ({ record_id: c.id, phone: c.contact.phone, fictional: false, facts_to_confirm: c.unknowns })),
    directory_searches: [],
    ...(question ? { screening_question: question } : {}),
    uncertainties: [
      ...(question ? [question] : []),
      ...(!destinationLookup && !originCity && !originZip ? ['Ask the caller for their city or five-digit ZIP before returning 211 listings.'] : []),
      `The 211 listings were downloaded ${snapshot.downloaded_at}. A provider source is included where the listing details were reviewed. Confirm service fit and availability directly.`,
      'Published hours are quoted text. Open-now status, eligibility and current availability have not been verified.',
      'Location matching uses the listed city and ZIP. Service area and travel feasibility are unverified.',
      `Only these service gates are enabled: ${[...enabled].join(', ') || 'none'}. Other stored services are unavailable through Luna until their gate is enabled. Mixed-service listings may only be discussed for the enabled service scope.`,
      snapshot.coverage, routing.reason,
      ...(!candidates.length ? ['No matching listing was found in the enabled catalog. Coverage is limited to the imported guides and reviewed directory listings.'] : []),
    ],
  };
}
