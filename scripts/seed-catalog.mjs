import { createCatalogClient } from '../src/resources/prisma-catalog.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';

const client = await createCatalogClient(process.env.DATABASE_URL);
try {
  const snapshot = await (await loadFixtureCatalog()).snapshot();
  await client.$transaction(async (tx) => {
    for (const category of snapshot.categories) await tx.category.upsert({ where: { key: category.key }, create: category, update: category });
    for (const record of snapshot.resources) {
      const data = { fictional: true, reviewState: record.review.status, reviewedAt: new Date(record.review.reviewed_at), sourceId: record.source.id, record };
      await tx.resource.upsert({ where: { id: record.id }, create: { id: record.id, ...data }, update: data });
      await tx.resourceCategory.deleteMany({ where: { resourceId: record.id } });
      await tx.resourceCategory.createMany({ data: record.categories.map((key) => ({ resourceId: record.id, categoryKey: key })) });
    }
  });
  console.log(`Seeded ${snapshot.resources.length} fictional resource records. No guest history was written.`);
} finally { await client.$disconnect(); }
