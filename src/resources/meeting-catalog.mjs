import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import { installKnowledgeInventory } from './knowledge-inventory.mjs';

const text = z.string().nullable();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const meeting = z.object({
  sourceMeetingId: z.string().min(1).max(200), fellowship: z.enum(['AA','NA','CMA','MA']), name: z.string().min(1).max(300),
  dayOfWeek: z.number().int().min(0).max(6), startTime: clock, endTime: clock.nullable(),
  timezone: z.string().refine((v) => { try { new Intl.DateTimeFormat('en',{timeZone:v}); return true; } catch { return false; } }),
  format: z.enum(['in_person','online','hybrid']), venueName: text, address: text, city: text, state: z.literal('AZ'), postalCode: text,
  latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(),
  onlineUrl: z.url().nullable().refine((value) => {
    if (!value) return true;
    const url = new URL(value);
    let decoded;
    try { decoded=decodeURIComponent(value); } catch { return false; }
    return !/password|passcode|\bpwd\b/i.test(decoded) && ['http:','https:'].includes(url.protocol) && !url.username && !url.password && !url.hash && ![...url.searchParams.keys()].some((key) => /pwd|pass|token|secret|auth|key/i.test(key));
  }),
  onlineNotes: z.null(), service_area_id: z.string().regex(/^\d{1,12}$/).optional(), characteristics: z.array(z.string()), sourceUpdatedAt: z.iso.datetime().nullable(),
  timezone_assumption_note: text, timezone_resolution: z.record(z.string(),z.unknown()).nullable(),
}).strict().refine((m) => (m.latitude === null) === (m.longitude === null));

export const meetingCatalogSchema = z.object({
  schema_version: z.literal(1), region: z.literal('Arizona'), source_project: z.string(),
  adapter_provenance: z.array(z.object({file:z.string(),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict()),
  sources: z.array(z.object({
    key: z.enum(['phoenix-aa','tucson-aa','arizona-na','arizona-cma','arizona-ma']), name: z.string(), directory_url: z.url(), attribution: z.string(),
    fetched_at: z.iso.datetime(), luna_enabled: z.literal(false), status: z.enum(['success','partial','failed']),
    normalized_count: z.number().int().nonnegative(), rejected_count: z.number().int().nonnegative(), meetings: z.array(meeting), error: z.string().optional(),
  }).strict()),
}).strict().superRefine((c, ctx) => {
  const fail = (message) => ctx.addIssue({code:'custom',message});
  if (new Set(c.sources.map((s)=>s.key)).size !== c.sources.length) fail('Duplicate meeting source.');
  for (const s of c.sources) {
    if (s.status !== 'failed' && !s.meetings.length) fail('Empty meeting source cannot replace prior records.');
    if (s.status === 'failed' && s.meetings.length) fail('Failed sources cannot update meeting records.');
    if (s.status === 'success' && s.rejected_count) fail('Rejected meetings require partial status.');
    if (s.normalized_count !== s.meetings.length + s.rejected_count) fail('Meeting source counts do not match.');
    if (new Set(s.meetings.map((m)=>m.sourceMeetingId)).size !== s.meetings.length) fail('Duplicate source meeting ID.');
  }
});

export async function readMeetingFile() {
  return meetingCatalogSchema.parse(JSON.parse(await readFile(new URL('../../catalog/meetings.json',import.meta.url),'utf8')));
}

export async function importMeetings(pool, input) {
  const catalog = meetingCatalogSchema.parse(input);
  const client = await pool.connect();
  const counts = [];
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ava-first-72-catalog-import'))");
    await client.query(`CREATE SCHEMA IF NOT EXISTS luna_meetings;
      CREATE TABLE IF NOT EXISTS luna_meetings.sources (key text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false, record jsonb NOT NULL);
      CREATE TABLE IF NOT EXISTS luna_meetings.meetings (source_key text NOT NULL REFERENCES luna_meetings.sources(key), source_meeting_id text NOT NULL, enabled boolean NOT NULL DEFAULT false, record jsonb NOT NULL, PRIMARY KEY(source_key,source_meeting_id));
      CREATE TABLE IF NOT EXISTS luna_meetings.imports (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, imported_at timestamptz NOT NULL DEFAULT now(), provenance jsonb NOT NULL);`);
    for (const source of catalog.sources) {
      if (source.status === 'failed') { counts.push({source:source.key,status:'failed_preserved',imported:0}); continue; }
      const {meetings,...metadata}=source;
      await client.query('INSERT INTO luna_meetings.sources (key, record) VALUES ($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET record=excluded.record',[source.key,JSON.stringify(metadata)]);
      await client.query("INSERT INTO luna_meetings.meetings (source_key,source_meeting_id,record) SELECT $1,value->>'sourceMeetingId',value FROM jsonb_array_elements($2::jsonb) ON CONFLICT(source_key,source_meeting_id) DO UPDATE SET record=excluded.record",[source.key,JSON.stringify(meetings)]);
      counts.push({source:source.key,status:source.status,imported:meetings.length,rejected:source.rejected_count});
    }
    await client.query('INSERT INTO luna_meetings.imports (provenance) VALUES ($1::jsonb)',[JSON.stringify({region:catalog.region,source_project:catalog.source_project,adapters:catalog.adapter_provenance,counts})]);
    await installKnowledgeInventory(client);
    await client.query('COMMIT');
    return {sources:counts,imported:counts.reduce((sum,c)=>sum+c.imported,0),activation:'disabled; a separate meeting search gate is required'};
  } catch(error) { await client.query('ROLLBACK').catch(()=>{}); throw error; }
  finally { client.release(); }
}
