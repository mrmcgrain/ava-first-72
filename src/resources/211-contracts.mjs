import { z } from 'zod';

const id = z.string().min(1).max(160);
const raw = z.string().nullable();
export const importedResourceSchema = z.object({
  id, fictional: z.literal(false), name: z.string().min(1), description: raw,
  eligibility_text: raw, intake_text: raw, address: raw, hours_text: raw,
  contact: z.object({ phone: raw, website: raw, email: raw }).strict(),
  original_review_status: raw, first_export_id: id,
  review_status: z.literal('imported_unverified'),
}).strict();

export const importedCatalogSchema = z.object({
  schema_version: z.literal(1), fictional: z.literal(false), dataset: z.literal('211-arizona'),
  workbook_name: id, workbook_sha256: z.string().regex(/^[a-f0-9]{64}$/), downloaded_at: z.string(), coverage: z.string(),
  topics: z.array(z.object({ id, label: z.string(), subtopic_count: z.number().int().nonnegative() }).strict()),
  subtopics: z.array(z.object({ id, topic_id: id, label: z.string(), url: z.url() }).strict()),
  topic_exports: z.array(z.object({ topic_id: id, export_id: id, relationship: z.string() }).strict()),
  exports: z.array(z.object({ id, label: z.string(), source_rows: z.number().int().nonnegative(), url: z.url(), downloaded_at: z.string() }).strict()),
  resources: z.array(importedResourceSchema),
  memberships: z.array(z.object({ resource_id: id, export_id: id, original_row: z.number().int().positive() }).strict()),
}).strict().superRefine((c, ctx) => {
  const fail = (message) => ctx.addIssue({ code: 'custom', message });
  for (const field of ['topics', 'subtopics', 'exports', 'resources']) {
    if (new Set(c[field].map((r) => r.id)).size !== c[field].length) fail(`Duplicate ${field} ID.`);
  }
  const resources = new Map(c.resources.map((r) => [r.id, r]));
  const exports = new Set(c.exports.map((e) => e.id));
  const topics = new Set(c.topics.map((t) => t.id));
  const seen = new Set();
  const counts = new Map();
  const firstExports = new Map();
  for (const m of c.memberships) {
    const key = JSON.stringify([m.resource_id, m.export_id, m.original_row]);
    if (seen.has(key)) fail('Duplicate source-row membership.');
    seen.add(key);
    if (!resources.has(m.resource_id) || !exports.has(m.export_id)) fail('Unknown membership resource or export.');
    counts.set(m.export_id, (counts.get(m.export_id) || 0) + 1);
    if (resources.get(m.resource_id)?.first_export_id === m.export_id) firstExports.set(m.resource_id, true);
  }
  for (const r of c.resources) if (!firstExports.has(r.id)) fail('Resource is missing its first source export.');
  for (const e of c.exports) if ((counts.get(e.id) || 0) !== e.source_rows) fail('Source row count mismatch.');
  for (const s of c.subtopics) if (!topics.has(s.topic_id)) fail('Unknown parent topic.');
  for (const t of c.topics) if (c.subtopics.filter((s) => s.topic_id === t.id).length !== t.subtopic_count) fail('Subtopic count mismatch.');
  for (const x of c.topic_exports) if (!topics.has(x.topic_id) || !exports.has(x.export_id)) fail('Unknown topic/export crosswalk.');
});

export function catalogSummary(c) {
  return { dataset: c.dataset, resource_count: c.resources.length, export_count: c.exports.length, source_row_count: c.memberships.length, topic_count: c.topics.length, subtopic_count: c.subtopics.length, downloaded_at: c.downloaded_at, workbook_sha256: c.workbook_sha256, review_status: 'imported_unverified' };
}
