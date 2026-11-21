import { create211Pool } from './211-postgres.mjs';
import { importMeetings, readMeetingFile } from './meeting-catalog.mjs';

const pool=create211Pool(process.env.DATABASE_URL);
try { console.log(JSON.stringify(await importMeetings(pool,await readMeetingFile()),null,2)); }
catch { console.error('Meeting import failed. No transaction was committed. Check source validation and the isolated database.'); process.exitCode=1; }
finally { await pool.end(); }
