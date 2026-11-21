import { create211Pool, import211Catalog, read211File } from './211-postgres.mjs';

const pool = create211Pool(process.env.DATABASE_URL);
try {
  console.log(JSON.stringify(await import211Catalog(pool, await read211File()), null, 2));
} catch {
  // Connection errors may include credentials or host settings. Never log them.
  console.error('211 import failed. The transaction was not committed. Check the isolated database and catalog validation.');
  process.exitCode = 1;
} finally { await pool.end(); }
