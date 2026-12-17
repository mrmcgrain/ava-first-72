import { shelterRule } from '../luna/shelter.mjs';
import substanceUseReviews from '../../catalog/211-substance-use-reviewed.json' with { type: 'json' };

import shelterReviews from '../../catalog/211-shelter-reviewed.json' with { type: 'json' };

export const gateDefinitions = [
  { key: 'meals', label: 'Meals', exports: ['E04'], aliases: ['meals','meal','food','hot food','hot meal','hungry','hunger','soup kitchen','breakfast','lunch','dinner'] },
  { key: 'housing', label: 'Housing Resources', exports: ['E01'], aliases: ['housing'] },
  { key: 'shelter', label: 'Emergency Shelter', exports: ['E01'], aliases: ['shelters','homeless','homelessness','place to sleep','somewhere to stay'] },
  { key: 'rent', label: 'Rental Assistance', exports: ['E02'], aliases: ['rent','rental assistance','rent assistance','mortgage','eviction'] },
  { key: 'utilities', label: 'Utility Assistance', exports: ['E03'], aliases: ['utilities','utility','utility assistance','electric bill','electricity','water bill','gas bill'] },
  { key: 'food', label: 'Food Resources', exports: ['E04'], aliases: ['food','food bank','groceries','pantry','food delivery','wic'] },
  { key: 'mental-health', label: 'Mental Health Resources', exports: ['E05'], aliases: ['mental health','counseling','counselling','therapy','emotional support'] },
  { key: 'substance-use', label: 'Substance Use Resources', exports: ['E06'], aliases: ['substance use','substance abuse','recovery','addiction','detox','detoxification','sobriety','alcohol','drug treatment','alcohol treatment','rehab','opioid','opioids','fentanyl','tobacco','nicotine','quit smoking','substance use treatment','outpatient treatment','outpatient','iop','residential treatment','residential rehab','withdrawal management'] },
  { key: 'transportation', label: 'Transportation', exports: ['E07'], aliases: ['transportation','transport','bus','bus pass','bus passes','ride','rides','transit'] },
  { key: 'heat-relief', label: 'Heat Relief', exports: ['E08'], aliases: ['heat relief','cooling','cooling center','heat','hydration'] },
];

export function gateAssignments(data, gateKey) {
  const rows = [];
  const definitions = gateKey ? gateDefinitions.filter(({ key }) => key === gateKey) : gateDefinitions;
  for (const resource of data.resources) {
    const groups = new Set(data.memberships.filter((m) => m.resource_id === resource.id).map((m) => m.export_id));
    for (const gate of definitions) {
      if (!gate.exports.some((id) => groups.has(id))) continue;
      // Candidate service scope only. This never marks a provider as verified.
      if (gate.key === 'meals' && !/\b(meals?|breakfast|lunch|dinner|soup kitchen)\b/i.test(`${resource.name} ${resource.description}`)) continue;
      if (gate.key === 'shelter' && !shelterRule(resource)) continue;
      rows.push({ resource_id: resource.id, gate_key: gate.key });
    }
  }
  return rows;
}

// Both Luna and the read-only knowledge browser use this exact access policy.
export function resourceAccess(snapshot) {
  const enabled = new Set((snapshot.gates || []).filter((g) => g.enabled).map((g) => g.key));
  const allowed = new Map();
  const records = new Map((snapshot.resources || []).map((record) => [record.id, record]));
  for (const row of snapshot.resource_gates || []) {
    if (!enabled.has(row.gate_key)) continue;
    const record = records.get(row.resource_id);
    if (row.gate_key === 'substance-use' && !record?.provider_review?.directory && !matchingReview(substanceUseReviews, record)) continue;
    if (row.gate_key === 'shelter' && !shelterRule(record)) continue;
    if (!allowed.has(row.resource_id)) allowed.set(row.resource_id, new Set());
    allowed.get(row.resource_id).add(row.gate_key);
  }
  return { enabled, allowed };
}

// This overlay leaves the original 211 import available for provenance and audit.
function matchingReview(reviews, record) {
  if (!record || !Object.hasOwn(reviews, record.id)) return null;
  const { import_name, ...review } = reviews[record.id];
  return record.name === import_name ? review : null;
}

export function review211Resource(record, serviceScope) {
  let review = null;
  if (serviceScope?.has('substance-use')) review = matchingReview(substanceUseReviews, record);
  if (serviceScope?.has('shelter')) review = matchingReview(shelterReviews, record) ?? review;
  return review ? { ...record, ...review } : record;
}
