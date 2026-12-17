import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { assertIsolatedDatabase } from './prisma-catalog.mjs';
import { importedCatalogSchema, catalogSummary } from './211-contracts.mjs';
import { gateDefinitions, gateAssignments, resourceAccess } from './211-policy.mjs';
import { includeTreatmentDirectory } from './treatment-directory.mjs';
import { readMeetingInventory } from './knowledge-inventory.mjs';
import { readContactInventory, contactAccess } from './public-contacts.mjs';

export const importedCatalogPath = new URL('../../catalog/211-arizona.json', import.meta.url);

export function create211Pool(url) {
  assertIsolatedDatabase(url);
  return new Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
}

export async function read211File(path = importedCatalogPath) {
  return importedCatalogSchema.parse(JSON.parse(await readFile(path, 'utf8')));
}

export async function import211Catalog(pool, input) {
  // Validate every field and reference before opening a write transaction.
  const data = importedCatalogSchema.parse(input);
  const { resources, topics, subtopics, exports, topic_exports, memberships, ...manifest } = data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ava-first-72-catalog-import'))");
    await client.query(await readFile(new URL('./211-schema.sql', import.meta.url), 'utf8'));
    // Stable IDs are upserted. No unrelated schemas, catalogs or callers are touched.
    for (const [table, rows] of [['topics', topics], ['exports', exports]]) {
      await client.query(`INSERT INTO luna211.${table} (id, record) SELECT value->>'id', value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET record=excluded.record`, [JSON.stringify(rows)]);
    }
    await client.query("INSERT INTO luna211.subtopics (id, topic_id, record) SELECT value->>'id', value->>'topic_id', value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET topic_id=excluded.topic_id, record=excluded.record", [JSON.stringify(subtopics)]);
    await client.query("INSERT INTO luna211.resources (id, review_status, record) SELECT value->>'id', value->>'review_status', value FROM jsonb_array_elements($1::jsonb) ON CONFLICT(id) DO UPDATE SET review_status=excluded.review_status, record=excluded.record", [JSON.stringify(resources)]);
    await client.query("INSERT INTO luna211.topic_exports (topic_id, export_id, relationship) SELECT value->>'topic_id', value->>'export_id', value->>'relationship' FROM jsonb_array_elements($1::jsonb) ON CONFLICT(topic_id, export_id) DO UPDATE SET relationship=excluded.relationship", [JSON.stringify(topic_exports)]);
    await client.query("INSERT INTO luna211.resource_exports (resource_id, export_id, original_row) SELECT value->>'resource_id', value->>'export_id', (value->>'original_row')::integer FROM jsonb_array_elements($1::jsonb) ON CONFLICT DO NOTHING", [JSON.stringify(memberships)]);
    await client.query("INSERT INTO luna211.manifest (id, record) VALUES ('211-arizona', $1::jsonb) ON CONFLICT(id) DO UPDATE SET record=excluded.record", [JSON.stringify(manifest)]);
    await client.query("INSERT INTO luna211.gates (key, label) SELECT value->>'key', value->>'label' FROM jsonb_array_elements($1::jsonb) ON CONFLICT(key) DO NOTHING", [JSON.stringify(gateDefinitions)]);
    await client.query("INSERT INTO luna211.resource_gates (resource_id, gate_key) SELECT value->>'resource_id', value->>'gate_key' FROM jsonb_array_elements($1::jsonb) ON CONFLICT DO NOTHING", [JSON.stringify(gateAssignments(data))]);
    const stored = await snapshot211(client);
    // Reject stale extra records as well as missing records. Roll back on any mismatch.
    const canonical = (c) => JSON.stringify({ ...c, resources: [...c.resources].sort((a,b) => a.id.localeCompare(b.id)), topics: [...c.topics].sort((a,b) => a.id.localeCompare(b.id)), subtopics: [...c.subtopics].sort((a,b) => a.id.localeCompare(b.id)), exports: [...c.exports].sort((a,b) => a.id.localeCompare(b.id)), memberships: [...c.memberships].sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), topic_exports: [...c.topic_exports].sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) });
    // JSONB reorders object keys. Compare parsed values with deep equality instead.
    const { isDeepStrictEqual } = await import('node:util');
    if (!isDeepStrictEqual(JSON.parse(canonical(stored)), JSON.parse(canonical(data)))) throw new Error('Imported database does not match the complete workbook. Transaction rolled back.');
    await client.query('COMMIT');
    return catalogSummary(stored);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

async function snapshot211(client) {
  const manifest = await client.query("SELECT record FROM luna211.manifest WHERE id='211-arizona'");
  if (!manifest.rowCount) throw new Error('211 catalog has not been imported.');
  const data = { ...manifest.rows[0].record };
  for (const table of ['topics', 'subtopics', 'exports', 'resources']) data[table] = (await client.query(`SELECT id, record FROM luna211.${table} ORDER BY id`)).rows.map(({id,record}) => {
    if (record.id !== id) throw new Error('211 catalog record identity mismatch.');
    return record;
  });
  data.topic_exports = (await client.query('SELECT topic_id, export_id, relationship FROM luna211.topic_exports ORDER BY topic_id, export_id')).rows;
  data.memberships = (await client.query('SELECT resource_id, export_id, original_row FROM luna211.resource_exports ORDER BY resource_id, export_id, original_row')).rows;
  return importedCatalogSchema.parse(data);
}

export async function load211PostgresCatalog(url, { shelterPilot = false } = {}) {
  const pool = create211Pool(url);
  const snapshot = async (gateOverrides = {}) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const data = await snapshot211(client);
      const gates = (await client.query('SELECT key, label, enabled FROM luna211.gates ORDER BY key')).rows;
      const resource_gates = (await client.query('SELECT resource_id, gate_key FROM luna211.resource_gates ORDER BY resource_id, gate_key')).rows;
      await client.query('COMMIT');
      if (shelterPilot && !gates.some(({ key }) => key === 'shelter')) {
        const { key, label } = gateDefinitions.find(({ key }) => key === 'shelter');
        gates.push({ key, label, enabled: true });
      }
      // Existing pilot imports may still have only the two original mappings.
      if (shelterPilot && gates.some(g => g.key === 'shelter' && g.enabled)) {
        const assigned = new Set(resource_gates.filter(row => row.gate_key === 'shelter').map(row => row.resource_id));
        resource_gates.push(...gateAssignments(data, 'shelter').filter(row => !assigned.has(row.resource_id)));
      }
      return includeTreatmentDirectory({ ...data, gates: gates.map((gate) => ({ ...gate, enabled: gateOverrides[gate.key] ?? gate.enabled })), resource_gates });
    } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
    finally { client.release(); }
  };
  try {
    const initial = await snapshot();
    const enabled = new Set(initial.gates.filter((g) => g.enabled).map((g) => g.key));
    const summary = { ...initial.imported_summary, enabled_gates: [...enabled], enabled_resource_count: resourceAccess(initial).allowed.size };
    const contacts = await readContactInventory(pool);
    summary.enabled_contact_count = contactAccess(contacts).length;
    summary.enabled_listing_count = summary.enabled_resource_count + summary.enabled_contact_count;
    return Object.freeze({ kind: 'postgres_211_arizona', fictional: false, summary, snapshot, meetingInventory: () => readMeetingInventory(pool), contactInventory: () => readContactInventory(pool), async close() { await pool.end(); } });
  } catch (error) { await pool.end(); throw error; }
}
