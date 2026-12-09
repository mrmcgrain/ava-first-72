import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createMeetingSearch } from '../src/luna/search-meetings.mjs';
import { meetingCatalogSchema } from '../src/resources/meeting-catalog.mjs';

export async function publishMeetingSnapshot(output, candidate, now = Date.now()) {
  const previous = meetingCatalogSchema.parse(JSON.parse(await readFile(output, 'utf8')));
  const incoming = meetingCatalogSchema.parse(candidate);
  const knownCounts = new Map(createMeetingSearch(previous, () => now).summary()
    .map((record) => [record.key, record.stored]));
  const current = createMeetingSearch(incoming, () => now).summary();
  if (incoming.sources.length !== 2) throw new Error('Expected exactly the two Phoenix pilot sources.');

  for (const source of incoming.sources) {
    const count = current.find((record) => record.key === source.key)?.available ?? 0;
    const prior = previous.sources.find((record) => record.key === source.key);
    if (!prior || Date.parse(source.fetched_at) <= Date.parse(prior.fetched_at)
      || !count || count < Math.ceil(0.8 * knownCounts.get(source.key))
      || source.rejected_count > source.normalized_count * 0.05) {
      throw new Error(`Unsafe refresh for ${source.key}. The last good snapshot was retained.`);
    }
  }

  const temporary = `${output}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(incoming, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}
