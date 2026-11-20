import { catalogSchema } from '../luna/contracts.mjs';

export function assertIsolatedDatabase(url) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('A separate Ava catalog DATABASE_URL is required.'); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !/^\/ava_first_72(?:_[a-z0-9_]+)?$/.test(parsed.pathname)) {
    throw new Error('Use a separate database named ava_first_72 or ava_first_72_<suffix>.');
  }
}

export async function createCatalogClient(url) {
  assertIsolatedDatabase(url);
  const [{ PrismaClient }, { PrismaPg }] = await Promise.all([import('@prisma/client'), import('@prisma/adapter-pg')]);
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 2, connectionTimeoutMillis: 3000 }), log: [] });
}

export async function loadPrismaCatalog(url) {
  const client = await createCatalogClient(url);
  const catalog = Object.freeze({
    kind: 'postgres_fictional_catalog',
    async snapshot() {
      const [categories, resources] = await client.$transaction([
        client.category.findMany({ orderBy: { key: 'asc' } }),
        client.resource.findMany({ orderBy: { id: 'asc' }, include: { categories: true } }),
      ]);
      const records = resources.map((row) => {
        const payload = row.record;
        if (!row.fictional || row.reviewState !== payload.review?.status || row.sourceId !== payload.source?.id || row.reviewedAt.toISOString() !== new Date(payload.review?.reviewed_at).toISOString() || row.id !== payload.id || JSON.stringify(row.categories.map((c) => c.categoryKey).sort()) !== JSON.stringify([...payload.categories].sort())) {
          throw new Error('Catalog metadata does not match its reviewed source record.');
        }
        return payload;
      });
      return catalogSchema.parse({ schema_version: 1, fictional: true, categories: categories.map(({ key, label, aliases }) => ({ key, label, aliases })), resources: records });
    },
    async close() { await client.$disconnect(); },
  });
  try { await catalog.snapshot(); } catch (error) { await catalog.close(); throw error; }
  return catalog;
}
