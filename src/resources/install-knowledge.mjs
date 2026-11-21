import { create211Pool } from './211-postgres.mjs';
import { installKnowledgeInventory } from './knowledge-inventory.mjs';

const pool = create211Pool(process.env.DATABASE_URL);
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('ava-first-72-catalog-import'))");
  const installed = await installKnowledgeInventory(client);
  await client.query('COMMIT');
  console.log(JSON.stringify({ meeting_summary_installed: installed, scope: 'aggregate counts only; no data or gate changes' }));
} catch {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Knowledge summary setup failed. No transaction was committed.');
  process.exitCode = 1;
} finally { client.release(); await pool.end(); }
