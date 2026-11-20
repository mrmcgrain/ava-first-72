import assert from 'node:assert/strict';
import test from 'node:test';
import { assertIsolatedDatabase, createCatalogClient, loadPrismaCatalog } from '../src/resources/prisma-catalog.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';
import { createLuna } from '../src/luna/search.mjs';

test('catalog connection guard refuses a receptionist or unspecified database', () => {
  for (const url of ['', 'postgresql://localhost/receptionist', 'postgresql://localhost/postgres', 'file:./catalog.db']) assert.throws(() => assertIsolatedDatabase(url));
  assert.doesNotThrow(() => assertIsolatedDatabase('postgresql://localhost/ava_first_72_test'));
});

test('isolated PostgreSQL/Prisma catalog matches fixtures and contains no guest-history tables', { skip: !process.env.AVA_TEST_DATABASE_URL }, async (t) => {
  const catalog = await loadPrismaCatalog(process.env.AVA_TEST_DATABASE_URL);
  const fixture = await loadFixtureCatalog();
  const client = await createCatalogClient(process.env.AVA_TEST_DATABASE_URL);
  t.after(async () => { await catalog.close(); await client.$disconnect(); });
  assert.deepEqual(await catalog.snapshot(), await fixture.snapshot());
  const args = { needs: ['meals'], origin: { description: 'Civic Space Park', confidence: 'caller_reported' }, constraints: { age: 35 } };
  assert.deepEqual(await createLuna({ catalog }).searchResources(args), await createLuna({ catalog: fixture }).searchResources(args));
  const tables = await client.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
  assert.deepEqual(tables.map((row) => row.tablename), ['Category', 'Resource', 'ResourceCategory']);
});
