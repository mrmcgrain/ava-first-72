import { readFile } from 'node:fs/promises';

export async function installKnowledgeInventory(client) {
  const exists = await client.query("SELECT to_regclass('luna_meetings.imports') IS NOT NULL AS ready");
  if (!exists.rows[0].ready) return false;
  await client.query('CREATE SCHEMA IF NOT EXISTS luna211');
  await client.query(await readFile(new URL('./knowledge-inventory.sql', import.meta.url), 'utf8'));
  // Grant access only to the aggregate view, never the underlying meeting tables.
  await client.query("DO $$ BEGIN IF EXISTS(SELECT FROM pg_roles WHERE rolname='ava_luna') THEN GRANT SELECT ON luna211.meeting_inventory TO ava_luna; END IF; END $$");
  return true;
}

export async function readMeetingInventory(pool) {
  try {
    const { rows } = await pool.query('SELECT * FROM luna211.meeting_inventory ORDER BY source_key');
    return { status: 'available', sources: rows };
  } catch (error) {
    if (['42P01', '42501', '3F000'].includes(error.code)) return { status: 'unavailable', sources: [] };
    throw error;
  }
}
