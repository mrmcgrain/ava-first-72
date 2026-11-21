// Node's built-in TypeScript stripping avoids rebuilding the migrated project's
// Windows-only node_modules. Remap only relative .js imports with a real .ts peer.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sourceRoot = process.env.MEETING_AGGREGATOR_ROOT || '/mnt/dev/23/nextChapter/NextChapterAssignments/ReEntryApp/meetAggergator';

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === '@recovery/shared') return nextResolve(pathToFileURL(resolve(sourceRoot, 'packages/shared/src/index.ts')).href, context);
  if (context.parentURL && specifier.startsWith('.') && specifier.endsWith('.js')) {
    const url = new URL(specifier, context.parentURL);
    const ts = new URL(specifier.slice(0,-3) + '.ts', context.parentURL);
    if (url.protocol === 'file:' && !existsSync(fileURLToPath(url)) && existsSync(fileURLToPath(ts))) return nextResolve(ts.href, context);
  }
  return nextResolve(specifier, context);
} });
