import { create211Pool } from './211-postgres.mjs';
import { gateDefinitions } from './211-policy.mjs';

const [gate, state] = process.argv.slice(2);
if (!gateDefinitions.some((g) => g.key === gate) || !['on','off'].includes(state)) {
  console.error('Usage: npm run catalog:gate -- <gate-key> on|off. Importing data never enables a gate.');
  process.exit(1);
}
const pool = create211Pool(process.env.DATABASE_URL);
try {
  const result = await pool.query('UPDATE luna211.gates SET enabled=$2 WHERE key=$1 RETURNING key, enabled', [gate, state === 'on']);
  if (!result.rowCount) throw new Error('Import required.');
  console.log(JSON.stringify(result.rows[0]));
} catch { console.error('Gate update failed. Check the isolated database.'); process.exitCode = 1; }
finally { await pool.end(); }
