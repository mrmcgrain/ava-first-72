import { create211Pool } from './211-postgres.mjs';
import { importPublicContacts, readContactFile } from './public-contacts.mjs';

const pool = create211Pool(process.env.DATABASE_URL);
try { console.log(JSON.stringify(await importPublicContacts(pool, await readContactFile()), null, 2)); }
catch { console.error('Public contact import failed. No transaction was committed. Check source validation and the isolated database.'); process.exitCode = 1; }
finally { await pool.end(); }
