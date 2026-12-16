import { isPhoenixStation } from '../routing/greyhound.mjs';
import { searchRequestSchema } from './contracts.mjs';
import { unavailableRoutePlanner } from '../routing/provider.mjs';
import { search211 } from './search-211.mjs';
import { searchPublicContacts, combineContactResults } from './search-contacts.mjs';

import { meetingIntent } from './search-meetings.mjs';

const normalize = (value) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const phoenix = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });

function localTime(at) {
  const p = Object.fromEntries(phoenix.formatToParts(new Date(at)).map(({ type, value }) => [type, value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

export function screenResource(record, constraints, at) {
  const { date, time, weekday } = localTime(at);
  const reasons = [];
  const questions = [];
  if (record.review.status !== 'reviewed') reasons.push('not_reviewed');
  if (record.review.disputed) reasons.push('disputed_pending_review');
  if (new Date(record.review.reviewed_at).getTime() > new Date(at).getTime()) reasons.push('review_after_scenario');
  if (date < record.intake.valid_from || date > record.intake.valid_through) reasons.push('outside_reviewed_service_dates');
  if (!record.intake.weekdays.includes(weekday) || time >= record.intake.cutoff) reasons.push('intake_closed');
  if (constraints.age === undefined) questions.push(`Is the caller at least ${record.eligibility.min_age}?`);
  else if (constraints.age < record.eligibility.min_age) reasons.push('age_ineligible');
  if (record.eligibility.photo_id_required && constraints.has_photo_id === undefined) questions.push('Does the caller have photo ID?');
  if (record.eligibility.photo_id_required && constraints.has_photo_id === false) reasons.push('required_id_missing');
  return {
    status: reasons.length ? 'excluded' : questions.length ? 'unknown' : 'eligible_by_record',
    reasons, questions,
    intake_status: time < record.intake.opens ? 'not_yet_open' : time >= record.intake.cutoff ? 'closed' : 'open_by_fixture',
    reachability: 'unknown',
  };
}

export function createLuna({ catalog, meetingSearch, scenarioTime = '2026-11-20T11:00:00-07:00', routePlanner = unavailableRoutePlanner, now = () => new Date().toISOString() }) {
  if (scenarioTime !== null && !Number.isFinite(new Date(scenarioTime).getTime())) throw new Error('Invalid scenario clock.');
  return Object.freeze({
    async resolveJourneyDestination(id) {
      if (id.startsWith('meeting:')) return meetingSearch?.resolve(id) || null;
      // Reapply the current gates and review holds instead of trusting a model
      // address or an earlier snapshot. Fictional destinations never route.
      const request = searchRequestSchema.parse({ needs: [id], origin: { description: 'unknown', confidence: 'unknown' }, constraints: {} });
      const snapshot = await catalog.snapshot();
      if (snapshot.fictional !== false) return null;
      const result = await search211({ snapshot, request, routePlanner, at: now(), destinationLookup: true });
      const resource = result.candidates.find((record) => record.id === id);
      if (resource?.provider_review?.intake_address) return { ...resource, address: resource.provider_review.intake_address };
      if (resource || !catalog.contactInventory) return resource || null;
      const inventory = await catalog.contactInventory().catch(() => ({status:'unavailable',records:[],gates:[]}));
      return searchPublicContacts(inventory, request).candidates.find((record) => record.id === id) || null;
    },
    /** @param {import('./contracts.mjs').ResourceSearchRequest} input */
    async searchResources(input) {
      const request = searchRequestSchema.parse(input);
      if (request.origin.confidence === 'caller_reported' && isPhoenixStation(request.origin.description)) {
        // City search keeps nearby providers outside the station ZIP in scope.
        request.origin.description = 'Phoenix';
      }
      const meetings = meetingIntent(request.needs);
      if (meetingSearch && meetings.size) return meetingSearch.search(request, meetings);
      const snapshot = await catalog.snapshot();
      if (snapshot.fictional === false) {
        const result = await search211({ snapshot, request, routePlanner, at: now() });
        if (!catalog.contactInventory) return result;
        const inventory = await catalog.contactInventory().catch(() => ({status:'unavailable',records:[],gates:[]}));
        return combineContactResults(result,searchPublicContacts(inventory,request),request);
      }
      const wanted = new Set(request.needs.map(normalize));
      const matching = snapshot.categories.filter((category) => [category.key, category.label, ...category.aliases].some((term) => wanted.has(normalize(term))));
      const categoryKeys = new Set(matching.map((category) => category.key));
      const candidates = [];
      const excluded = [];
      for (const record of snapshot.resources.filter((r) => r.categories.some((key) => categoryKeys.has(key)))) {
        const screening = screenResource(record, request.constraints, scenarioTime);
        if (screening.status === 'excluded') {
          excluded.push({ record_id: record.id, source_id: record.source.id, reasons: screening.reasons });
          continue;
        }
        candidates.push({ ...record, record_id: record.id, screening });
      }
      candidates.sort((a, b) => (a.screening.status === 'unknown') - (b.screening.status === 'unknown') || a.intake.cutoff.localeCompare(b.intake.cutoff) || a.id.localeCompare(b.id));
      const eligible = candidates.filter((c) => c.screening.status === 'eligible_by_record');
      // Route computation is deliberately unavailable until a real engine is validated.
      const routing = await routePlanner.route({ origin: request.origin, destinations: candidates.map((c) => ({ resource_id: c.id, address: c.address })), departAt: scenarioTime, modes: request.constraints.mobility, constraints: request.constraints });
      const sources = candidates.map((c) => ({ record_id: c.id, source_id: c.source.id, kind: c.source.kind, locator: c.source.locator, reviewed_at: c.review.reviewed_at, review_scope: c.review.scope }));
      return {
        status: candidates.length ? 'partial' : 'no_match',
        fictional: true,
        scenario_time: scenarioTime,
        needs: request.needs,
        matched_categories: matching.map((c) => c.key),
        unmatched_needs: request.needs.filter((need) => !matching.some((c) => [c.key, c.label, ...c.aliases].some((term) => normalize(need) === normalize(term)))),
        origin: request.origin,
        sources,
        candidates,
        excluded,
        primary: eligible[0] ? { record_id: eligible[0].id, source_id: eligible[0].source.id, basis: 'Eligibility and intake window only; earliest intake cutoff. Travel and supply unverified.' } : null,
        backup: eligible[1] ? { record_id: eligible[1].id, source_id: eligible[1].source.id, basis: 'Second eligible synthetic record; travel and supply unverified.' } : null,
        routing,
        verification: candidates.map((c) => ({ record_id: c.id, phone: c.contact.phone, fictional: true, facts_to_confirm: c.unknowns })),
        uncertainties: [
          'All provider details and contacts are fictional. Do not call or travel to these sites.',
          routing.reason,
          ...new Set(candidates.flatMap((c) => [...c.unknowns, ...c.screening.questions])),
          ...(!eligible[1] ? ['No eligible reviewed backup is available in the loaded catalog.'] : []),
          ...(!candidates.length ? ['No reviewed matching record passed screening. No provider recommendation is available.'] : []),
        ],
      };
    },
  });
}
