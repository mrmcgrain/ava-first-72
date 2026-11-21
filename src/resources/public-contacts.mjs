import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

export const contactGroups = Object.freeze([
  { key: 'ua-testing', label: 'Averhealth UA testing' },
  { key: 'adult-probation', label: 'Maricopa County adult probation' },
  { key: 'state-parole', label: 'Arizona parole / community supervision' },
]);
const groupKey = z.enum(contactGroups.map((group) => group.key));
const text = z.string().trim().min(1).max(2000);
const officialUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.hash
    && ['averhealth.com', 'superiorcourt.maricopa.gov', 'corrections.az.gov', 'az.gov'].includes(url.hostname);
}, 'Use a public URL from the owning provider or government agency.');
const source = z.object({
  title: text, url: officialUrl, checked_at: z.iso.datetime(), published_year: z.number().int().min(2000).max(2100).nullable(),
  access: z.enum(['direct_page', 'search_index']), note: text.nullable(),
}).strict();
export const contactRecordSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,100}$/), group: groupKey, name: text, agency: text,
  jurisdiction: text, kind: z.enum(['testing_site', 'probation_office', 'community_supervision_office', 'department_contact']),
  address: text.nullable(), mailing_address: text.nullable(), city: text, state: z.literal('AZ'), county: z.literal('Maricopa'),
  phones: z.array(z.object({ number: z.string().regex(/^\d{3}-\d{3}-\d{4}$/), label: text,
    kind: z.enum(['site', 'department_main', 'assistance', 'alternate_needs_review']), source_url: officialUrl }).strict()).min(1),
  published_hours: text.nullable(), first_contact_note: text, cautions: z.array(text).min(1),
  review_status: z.enum(['source_checked_call_first', 'review_required']), review_note: text.nullable(),
  sources: z.array(source).min(1),
}).strict().superRefine((record, ctx) => {
  const fail = (message) => ctx.addIssue({ code: 'custom', message });
  if (record.kind === 'department_contact' && record.address !== null) fail('Department assistance must not imply a reporting location.');
  if (record.kind !== 'department_contact' && record.address === null) fail('A physical site requires a published address.');
  if (record.review_status === 'review_required' && !record.review_note) fail('A review flag requires an explanation.');
  if (record.phones.some((phone) => !record.sources.some((s) => s.url === phone.source_url))) fail('Every phone must cite a record source.');
});
export const contactCatalogSchema = z.object({
  schema_version: z.literal(1), region: z.literal('Phoenix / Maricopa County, Arizona'),
  checked_at: z.iso.datetime(), default_enabled: z.literal(false), coverage: text, records: z.array(contactRecordSchema).min(1),
}).strict().superRefine((catalog, ctx) => {
  if (new Set(catalog.records.map((r) => r.id)).size !== catalog.records.length) ctx.addIssue({ code: 'custom', message: 'Duplicate public contact ID.' });
});

export async function readContactFile() {
  return contactCatalogSchema.parse(JSON.parse(await readFile(new URL('../../catalog/public-contacts.json', import.meta.url), 'utf8')));
}

export async function importPublicContacts(pool, input) {
  const catalog = contactCatalogSchema.parse(input);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ava-first-72-catalog-import'))");
    await client.query(await readFile(new URL('./public-contacts.sql', import.meta.url), 'utf8'));
    await client.query("INSERT INTO luna_contacts.gates (key,label) SELECT value->>'key',value->>'label' FROM jsonb_array_elements($1::jsonb) ON CONFLICT(key) DO NOTHING", [JSON.stringify(contactGroups)]);
    await client.query("INSERT INTO luna_contacts.records (id,record) SELECT value->>'id',value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET record=excluded.record", [JSON.stringify(catalog.records)]);
    const { records, ...manifest } = catalog;
    await client.query("INSERT INTO luna_contacts.manifest (id,record) VALUES ('maricopa-public-contacts',$1::jsonb) ON CONFLICT(id) DO UPDATE SET record=excluded.record", [JSON.stringify(manifest)]);
    const stored = (await client.query('SELECT record FROM luna_contacts.records ORDER BY id')).rows.map((r) => contactRecordSchema.parse(r.record));
    if (!isDeepStrictEqual(stored, [...records].sort((a,b) => a.id.localeCompare(b.id)))) throw new Error('Public contact snapshot differs from stored records. Reconcile explicitly before removing contacts.');
    await client.query("DO $$ BEGIN IF EXISTS(SELECT FROM pg_roles WHERE rolname='ava_luna') THEN GRANT USAGE ON SCHEMA luna211 TO ava_luna; GRANT SELECT ON luna211.public_contacts_preview,luna211.public_contact_gates TO ava_luna; END IF; END $$");
    await client.query('COMMIT');
    return { stored: stored.length, status: 'imported; gate choices preserved', review_required: stored.filter((r) => r.review_status === 'review_required').length };
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

export async function readContactInventory(pool) {
  try {
    const { rows } = await pool.query('SELECT record,gate_enabled,luna_enabled FROM luna211.public_contacts_preview ORDER BY id');
    return { status: 'available', records: rows.map((r) => ({ ...contactRecordSchema.parse(r.record), luna_enabled:r.luna_enabled })),
      gates: contactGroups.map((group) => ({ ...group, enabled:rows.some((row) => row.record.group === group.key && row.gate_enabled) })) };
  } catch (error) {
    if (['42P01', '42703', '42501', '3F000'].includes(error.code)) return { status: 'unavailable', records: [], gates: [] };
    throw error;
  }
}

// Shared by Luna and the enabled dashboard browser. Review holds always win.
export function contactAccess(inventory) {
  const enabled = new Set((inventory.gates || []).filter((g) => g.enabled).map((g) => g.key));
  return inventory.status === 'available' ? inventory.records.filter((record) => enabled.has(record.group) && record.luna_enabled && record.review_status === 'source_checked_call_first') : [];
}
