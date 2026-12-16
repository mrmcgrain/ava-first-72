import { canRefer } from './luna/shelter.mjs';
import { z } from 'zod';
import { resourceAccess, review211Resource } from './resources/211-policy.mjs';
import { catalogSummary } from './resources/211-contracts.mjs';
import { channelCatalog } from './resources/channel-gates.mjs';
import { scopeFeatures } from './scope.mjs';
import { PublicError } from './voice/realtime.mjs';
import { contactGroups, contactAccess } from './resources/public-contacts.mjs';

const browseQuery = z.object({
  q: z.string().trim().max(160).default(''),
  gate: z.string().max(160).default(''),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(10),
}).strict();
const normalize = (value) => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const contactQuery = z.object({ q: z.string().trim().max(160).default(''), group: z.enum(['', ...contactGroups.map((g) => g.key)]).default('') }).strict();
const contactsFor = (catalog) => catalog.contactInventory
  ? catalog.contactInventory().catch(() => ({ status: 'unavailable', records: [] }))
  : Promise.resolve({ status: 'unavailable', records: [] });
const meetingLabels = {
  'phoenix-aa': ['Phoenix / Salt River AA', 'AA'], 'tucson-aa': ['Tucson AA', 'AA'],
  'arizona-na': ['Arizona NA', 'NA'], 'arizona-cma': ['Arizona CMA', 'CMA'], 'arizona-ma': ['Arizona MA', 'MA'],
};

function accessTo(snapshot) {
  if (!snapshot.fictional) return resourceAccess(snapshot);
  const enabled = new Set(snapshot.categories.map((c) => c.key));
  const allowed = new Map(snapshot.resources.filter((r) => r.review.status === 'reviewed' && !r.review.disputed).map((r) => [r.id, new Set(r.categories)]));
  return { enabled, allowed };
}

function gatesFor(snapshot, access) {
  if (snapshot.fictional) return snapshot.categories.map((c) => ({ key: c.key, label: c.label, enabled: true, stored: snapshot.resources.filter((r) => r.categories.includes(c.key)).length, available: [...access.allowed.values()].filter((keys) => keys.has(c.key)).length }));
  return snapshot.gates.map((gate) => {
    const ids = new Set(snapshot.resource_gates.filter((row) => row.gate_key === gate.key).map((row) => row.resource_id));
    return { key: gate.key, label: gate.label, enabled: access.enabled.has(gate.key), stored: ids.size, available: [...ids].filter((id) => access.allowed.get(id)?.has(gate.key)).length };
  }).sort((a,b) => Number(b.enabled) - Number(a.enabled) || a.label.localeCompare(b.label));
}

function displayResource(record, snapshot, access) {
  record = review211Resource(record, access.allowed.get(record.id));
  const services = [...access.allowed.get(record.id)];
  if (snapshot.fictional) return {
    id: record.id, name: record.name, address: record.address, description: 'Synthetic practice record. Do not call or travel to this site.',
    hours: `${record.intake.opens} to ${record.intake.cutoff} MST, fixed scenario date only`,
    eligibility: `Age ${record.eligibility.min_age}+; ${record.eligibility.photo_id_required ? 'photo ID required' : 'no photo ID required'}`,
    intake: record.appointment_required ? 'Appointment required' : 'No appointment required',
    phone: record.contact.phone, website: null, fictional: true, services,
    source: { name: 'Authored practice fixture', date: record.review.reviewed_at, groups: ['Synthetic scenario'] }, review_status: 'synthetic_scenario_only',
  };
  const exportIds = new Set(snapshot.memberships.filter((m) => m.resource_id === record.id).map((m) => m.export_id));
  return {
    id: record.id, name: record.name, address: record.address, description: record.description,
    eligibility: record.eligibility_text, intake: record.intake_text, hours: record.hours_text,
    phone: record.contact.phone, website: record.contact.website, fictional: false, services,
    source: { name: '211 Arizona', date: snapshot.downloaded_at, groups: snapshot.exports.filter((e) => exportIds.has(e.id)).map((e) => e.label), provider: record.provider_review },
    review_status: record.review_status,
  };
}

function displayContact(record) {
  return { id:record.id,name:record.name,address:record.address,description:record.first_contact_note,
    hours:record.published_hours,eligibility:record.jurisdiction,intake:record.cautions.join(' '),
    phone:record.phones.map((p) => `${p.number} · ${p.label}`).join('; '),website:record.sources[0].url,
    fictional:false,services:[record.group],review_status:record.review_status,
    source:{name:record.agency,date:record.sources[0].checked_at,groups:[contactGroups.find((g) => g.key===record.group).label],references:record.sources},
  };
}

export function createKnowledgeService({ catalog, config, sipConfigured = false, channelGates, now = () => new Date().toISOString() }) {
  const baseCatalog = catalog;
  if (channelGates) catalog = channelCatalog(catalog, () => channelGates.current().web);
  return Object.freeze({
    async overview() {
      const [snapshot, meetings, contacts] = await Promise.all([
        catalog.snapshot(),
        catalog.meetingInventory ? catalog.meetingInventory().catch(() => ({ status: 'unavailable', sources: [] })) : Promise.resolve({ status: 'unavailable', sources: [] }),
        contactsFor(catalog),
      ]);
      const access = accessTo(snapshot);
      const allowedContacts = contactAccess(contacts);
      const contactsKnown = contacts.status === 'available';
      const contactGates = contactGroups.map((group) => ({ ...group, kind: 'contact',
        enabled:contactsKnown ? contacts.gates?.some((g) => g.key === group.key && g.enabled) || false : null,
        stored:contacts.status === 'available' ? contacts.records.filter((r) => r.group === group.key).length : null,
        available:contactsKnown ? allowedContacts.filter((r) => r.group === group.key).length : null,
      }));
      let gates = [...gatesFor(snapshot, access), ...contactGates];
      if (channelGates) {
        const sipCatalog = channelCatalog(baseCatalog, () => channelGates.current().sip);
        const [sipSnapshot, sipContacts] = await Promise.all([sipCatalog.snapshot(), contactsFor(sipCatalog)]);
        const sipGates = new Map(gatesFor(sipSnapshot, accessTo(sipSnapshot)).map((gate) => [gate.key, gate]));
        const sipContactAccess = contactAccess(sipContacts);
        gates = gates.map((gate) => {
          const phone = sipGates.get(gate.key);
          return { ...gate,
            sip_enabled: gate.kind === 'contact' ? sipContacts.status === 'available' ? Boolean(sipContacts.gates?.find((entry) => entry.key === gate.key)?.enabled) : null : phone.enabled,
            sip_available: gate.kind === 'contact' ? sipContactAccess.filter((record) => record.group === gate.key).length : phone.available,
          };
        });
      }
      const pilotSources = config.meetingSearch?.summary() || [];
      const sources = meetings.sources.map((row) => ({
        key: row.source_key, label: meetingLabels[row.source_key]?.[0] || row.source_name || row.source_key,
        program: meetingLabels[row.source_key]?.[1] || row.programs?.join(', ') || 'Recovery',
        stored: row.record_count, available: 0, status: row.status,
        fetched_at: row.fetched_at, last_attempt_at: row.last_attempt_at, rejected: row.rejected_count,
      }));
      const pilotAvailable = pilotSources.reduce((sum, source) => sum + source.available, 0);
      const summary = snapshot.fictional
        ? { resource_count: snapshot.resources.length, enabled_resource_count: access.allowed.size, enabled_gates: [...access.enabled], downloaded_at: null }
        : { ...(snapshot.imported_summary || catalogSummary(snapshot)), enabled_resource_count: access.allowed.size, enabled_gates: [...access.enabled] };
      return {
        checked_at: now(), instance: config.publicOrigin ? 'hosted' : 'local', fictional: snapshot.fictional,
        channel_controls: Boolean(channelGates), overrides: channelGates?.current(),
        channels: { web_configured: Boolean(config.apiKey), sip_configured: sipConfigured, sip_sms: Boolean(sipConfigured && config.summarySms) },
        catalog_summary: summary, enabled_listing_count: catalog.contactInventory && !contactsKnown ? null : access.allowed.size + allowedContacts.length, gates,
        meetings: { status: meetings.status, stored: meetings.status === 'available' ? sources.reduce((sum,s) => sum+s.stored,0) : null, available: pilotAvailable, search_enabled: pilotAvailable > 0, sources, pilot_sources: pilotSources },
        public_contacts: {
          status: contacts.status, stored: contacts.status === 'available' ? contacts.records.length : null,
          available: contactsKnown ? allowedContacts.length : null, search_enabled: contactsKnown ? contactGates.some((g) => g.enabled) : null, scope: 'operator_review',
          review_required: contacts.status === 'available' ? contacts.records.filter((r) => r.review_status === 'review_required').length : null,
          groups: contactGates,
        },
        sources: snapshot.fictional ? [] : snapshot.exports.map((e) => ({ id: e.id, label: e.label, source_rows: e.source_rows, downloaded_at: e.downloaded_at, url: e.url })),
        scope: {
          service_labels: gates.filter((g) => g.enabled).map((g) => g.label), features: scopeFeatures(config),
          limits: { session_seconds: config.sessionTtlMs / 1000, lookups: config.maxTools, responses: config.maxResponses },
          context: [
            { label: 'What the caller shares', detail: 'The current need, city or ZIP, landmark and relevant constraints supplied in this conversation.' },
            { label: 'What Luna returns', detail: 'Matching listings from enabled gates, with source details and facts that still need confirmation.' },
            { label: 'How Ava should respond', detail: 'Use the returned source facts, explain unknowns, keep answers brief and respect the priorities the caller states.' },
          ],
          knowledge_note: 'Ava retrieves matching listings through Luna during a conversation. The entire stored catalog is not sent to Ava.',
          verification_note: snapshot.fictional ? 'Synthetic practice records only. Do not call or travel to the fictional sites.' : 'Published listings are call-first leads. Confirm current details, availability and any assigned testing or reporting location with the provider or agency.',
          coverage_note: snapshot.fictional ? 'This instance is using the fictional fixture catalog.' : snapshot.coverage,
          gates_note: 'Category counts overlap. Meals is a subset of Food Resources. Importing a record does not enable its service.',
        },
      };
    },
    async contacts(query = {}) {
      const parsed = contactQuery.safeParse(query);
      if (!parsed.success) throw new PublicError(400, 'invalid_contact_query', 'Choose a contact category and a search of at most 160 characters.');
      const inventory = await contactsFor(catalog);
      if (inventory.status !== 'available') throw new PublicError(503, 'contacts_unavailable', 'Public contacts could not be loaded.');
      const { q, group } = parsed.data;
      const words = normalize(q).split(/\s+/).filter(Boolean);
      const rows = inventory.records.filter((record) => (!group || record.group === group)
        && words.every((word) => normalize([record.id,record.name,record.agency,record.address,record.city,...record.phones.map((p) => p.number)].join(' ')).includes(word)))
        .sort((a,b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
      return { scope: 'operator_review', available: rows.filter((r) => r.luna_enabled).length, checked_at: now(), total: rows.length, items: rows };
    },
    async resources(query = {}) {
      const parsed = browseQuery.safeParse(query);
      if (!parsed.success) throw new PublicError(400, 'invalid_knowledge_query', 'Use a search of at most 160 characters and a page size from 1 to 50.');
      const { q, gate, offset, limit } = parsed.data;
      const [snapshot,contacts] = await Promise.all([catalog.snapshot(),contactsFor(catalog)]);
      const access = accessTo(snapshot);
      const words = normalize(q).split(/\s+/).filter(Boolean);
      const resourceRows = snapshot.resources.filter((record) => {
        if (!access.allowed.has(record.id)) return false;
        if (!snapshot.fictional && !canRefer(record, access.allowed.get(record.id))) return false;
        if (gate && !access.allowed.get(record.id).has(gate)) return false;
        const reviewed = review211Resource(record, access.allowed.get(record.id));
        const haystack = normalize([reviewed.id,reviewed.name,reviewed.address,reviewed.description,reviewed.provider_review?.locality].join(' '));
        return words.every((word) => haystack.includes(word));
      }).map((record) => displayResource(record,snapshot,access));
      const allowedContacts = contactAccess(contacts);
      const rows = [...resourceRows,...allowedContacts.filter((record) => (!gate || gate === record.group)
        && words.every((word) => normalize([record.id,record.name,record.address,record.first_contact_note].join(' ')).includes(word))).map(displayContact)]
        .sort((a,b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
      return { scope: 'enabled_only', checked_at: now(), total: rows.length, available_total: access.allowed.size+allowedContacts.length, offset, limit,
        items: rows.slice(offset,offset+limit),
      };
    },
  });
}
