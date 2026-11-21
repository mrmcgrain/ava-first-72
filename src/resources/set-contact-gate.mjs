import { create211Pool } from './211-postgres.mjs';
import { contactGroups } from './public-contacts.mjs';

const [key,state] = process.argv.slice(2);
if (!contactGroups.some((g) => g.key === key) || !['on','off'].includes(state)) {
  console.error('Usage: npm run catalog:contact-gate -- ua-testing|adult-probation|state-parole on|off. Review holds remain excluded.');process.exit(1);
}
const pool = create211Pool(process.env.DATABASE_URL);
try {
  const result = await pool.query('UPDATE luna_contacts.gates SET enabled=$2 WHERE key=$1 RETURNING key,enabled',[key,state==='on']);
  if (!result.rowCount) throw new Error('Import contacts first.');
  console.log(JSON.stringify(result.rows[0]));
} catch { console.error('Contact gate update failed. Check the isolated catalog.');process.exitCode=1; }
finally { await pool.end(); }
