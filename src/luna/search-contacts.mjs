import { contactAccess, contactGroups } from '../resources/public-contacts.mjs';

const normalize = (value = '') => String(value).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const contains = (text, phrase) => phrase && ` ${text} `.includes(` ${phrase} `);
function named(record, query) {
  const short = record.name.replace(/\s*\/\s*Adult Probation$/,'');
  const aliases = [record.id,record.name,short];
  if (/^(Southport|Sunnyslope|Luhrs)\b/.test(short)) aliases.push(short.split(' ')[0]);
  return aliases.some((alias) => contains(query,normalize(alias)));
}

export function searchPublicContacts(inventory, request) {
  const allowed = contactAccess(inventory);
  const selected = new Map();
  const matchedNeeds = new Set();
  const requestedNeeds = new Set();
  const clarifications = new Set();
  for (const need of request.needs) {
    const query = normalize(need);
    const names = (inventory.records || []).filter((record) => named(record,query));
    const groups = new Set(names.map((r) => r.group));
    if (/\b(averhealth|avery health|ua|urinalysis)\b|drug test|testing (site|location)/.test(query)) groups.add('ua-testing');
    if (/\bprobation\b/.test(query)) groups.add('adult-probation');
    if (/\b(parole|adcrr)\b|community (supervision|reentry)/.test(query)) groups.add('state-parole');
    const ambiguous = /\bpo\b|reporting office|supervision office/.test(query) && !groups.size;
    if (ambiguous) { groups.add('adult-probation');groups.add('state-parole'); }
    if (!groups.size) continue;
    requestedNeeds.add(need);
    if (/\b(federal|juvenile)\b/.test(query)) {
      clarifications.add('This contact directory covers Maricopa County adult probation and Arizona adult state community supervision. Juvenile and federal offices are outside this scope.');
      continue;
    }
    const both = groups.has('adult-probation') && groups.has('state-parole');
    if (ambiguous || both) clarifications.add('Ask whether the caller needs Maricopa County adult probation, Arizona state parole/community supervision, or another jurisdiction before giving a physical office.');
    const city = ['phoenix','mesa','avondale','glendale','scottsdale','tempe','peoria','chandler','gilbert','surprise'].find((value) => contains(query,value));
    const mesaUaLookup = city === 'mesa' && groups.size === 1 && groups.has('ua-testing');
    const assignedUnknown = !mesaUaLookup && (/\bmy\b|assigned|where (do|should) i report/.test(query) && !names.length);
    if (assignedUnknown) clarifications.add(groups.has('ua-testing') && groups.size===1
      ? 'Ask which Averhealth site is named on the caller\'s testing notice. Published sites do not establish their assigned provider, location or schedule.'
      : 'Ask for the office name on the caller\'s instructions, if known. Use department assistance to confirm the assignment. Do not ask for a case number, DOC number or birth date to provide public contacts.');
    const matchingNames = new Set(names.map((r) => r.id));
    let rows = allowed.filter((record) => groups.has(record.group));
    if (ambiguous || both || (assignedUnknown && !groups.has('ua-testing'))) rows = rows.filter((r) => r.kind === 'department_contact');
    else if (names.length) {
      const direct = rows.filter((r) => matchingNames.has(r.id));
      rows = direct.length ? direct : rows.filter((r) => r.kind === 'department_contact');
    } else if (city) rows = rows.filter((r) => r.kind === 'department_contact' || normalize(r.city) === city);
    else if (!groups.has('ua-testing') && !/\boffices\b|\blocations\b|\baddresses\b/.test(query)) rows = rows.filter((r) => r.kind === 'department_contact');
    for (const record of rows) {
      matchedNeeds.add(need);
      const location = normalize(request.origin.description);
      const score = (matchingNames.has(record.id) ? 1000 : 0) + (city && normalize(record.city) === city ? 200 : 0)
        + (record.kind === 'department_contact' ? 100 : 0)
        + (contains(location,normalize(record.city)) ? 50 : 0);
      const previous = selected.get(record.id);
      if (!previous || score > previous.score) selected.set(record.id,{record,score});
    }
  }
  const candidates = [...selected.values()].sort((a,b) => b.score-a.score || a.record.name.localeCompare(b.record.name)).slice(0,5).map(({record}) => ({
    ...record,record_id:record.id,fictional:false,enabled_service_scope:[record.group],
    description:record.first_contact_note,hours_text:record.published_hours,eligibility_text:record.jurisdiction,intake_text:record.cautions.join(' '),
    contact:{phone:record.phones[0].number,website:record.sources[0].url},
    source:{id:`official-contact:${record.id}`,kind:'official_public_contact',locator:record.sources[0].url,checked_at:record.sources[0].checked_at,references:record.sources},
    screening:{status:'public_contact_only',eligibility_status:'not_assessed',intake_status:'unknown',reachability:'unknown',assignment_status:'unconfirmed',questions:[]},
    unknowns:record.cautions,
  }));
  return { candidates, matchedNeeds, requestedNeeds, clarifications:[...clarifications],
    gates:(inventory.gates || []).filter((g) => g.enabled).map((g) => g.key),
    available:allowed.length, labels:contactGroups.filter((g) => inventory.gates?.some((gate) => gate.key === g.key && gate.enabled)).map((g) => g.label),
    status:inventory.status,
  };
}

export function combineContactResults(result, contacts, request) {
  // Preserve at least one lead for each data source on a mixed request.
  const pairs = [];
  for (let i=0;i<5;i++) { if (result.candidates[i]) pairs.push(result.candidates[i]);if (contacts.candidates[i]) pairs.push(contacts.candidates[i]); }
  const candidates = pairs.slice(0,5);
  const ids = new Set(candidates.map((c) => c.id));
  const unmatched = result.unmatched_needs.filter((need) => !contacts.matchedNeeds.has(need));
  const sources = candidates.map((c) => ({record_id:c.id,source_id:c.source.id,...c.source,review_status:c.review_status}));
  const call = (record) => record ? {record_id:record.id,source_id:record.source.id,basis:record.source.kind === 'official_public_contact' ? 'Published public contact only. Confirm current details and the assigned provider or reporting office.' : 'Imported listing to contact for confirmation. Eligibility, availability and travel are unverified.'} : null;
  return {...result,status:candidates.length ? 'partial' : 'no_match',catalog:'211-arizona-and-official-contacts',
    candidates,sources,enabled_gates:[...result.enabled_gates,...contacts.gates],available_categories:[...result.available_categories,...contacts.labels],
    unmatched_needs:unmatched,gated_needs:result.gated_needs.filter((need) => !contacts.matchedNeeds.has(need)),clarifications:contacts.clarifications,
    primary:null,backup:null,call_first:call(candidates.find((c) => c.contact.phone)),alternate_call_first:call(candidates.filter((c) => c.contact.phone)[1]),
    search_summary:{...result.search_summary,enabled_public_contacts:contacts.available,matching_public_contacts:contacts.candidates.length,
      enabled_listing_count:result.search_summary.enabled_resources+contacts.available,returned_resources:candidates.length,
      contact_ranking:'Exact named contact, then department assistance and caller-reported city text. No office assignment or distance calculation.'},
    verification:candidates.map((c) => ({record_id:c.id,phone:c.contact.phone,fictional:false,facts_to_confirm:c.unknowns})),
    routing:result.routing,
    uncertainties:[...result.uncertainties.filter((note) => !note.startsWith('Only these service gates are enabled:')
      && !(contacts.candidates.length && (note.startsWith('No matching listing was found') || (!result.candidates.length && note.startsWith('These are real 211 Arizona listings'))))),
      `Enabled gates: ${[...result.enabled_gates,...contacts.gates].join(', ') || 'none'}. Respect each record's enabled_service_scope.`,
      ...(contacts.requestedNeeds.size ? ['Official public contacts are directory information, not assigned reporting instructions. Confirm the assigned agency, provider, location and schedule. No universal monthly UA schedule is recorded.',
        'Review-held contacts are excluded, including entries with unresolved conflicting official phone numbers.',
        ...(contacts.status !== 'available' ? ['The public contact directory could not be read. Do not substitute office details from memory.'] : [])] : []),
    ],
    // Keep only references for records actually returned within the shared limit.
    excluded:result.excluded.filter((record) => ids.has(record.record_id)),needs:request.needs,
  };
}
