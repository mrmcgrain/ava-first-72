import { readFile } from 'node:fs/promises';
import { catalogSchema } from '../luna/contracts.mjs';

export const fixturePath = new URL('../../fixtures/resources.json', import.meta.url);

export function createFixtureCatalog(input) {
  const catalog = catalogSchema.parse(input);
  return Object.freeze({
    kind: 'fictional_fixture',
    async snapshot() { return structuredClone(catalog); },
    async close() {},
  });
}

export async function loadFixtureCatalog() {
  return createFixtureCatalog(JSON.parse(await readFile(fixturePath, 'utf8')));
}
