import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = (await Promise.all(['src', 'scripts', 'test', 'web/src'].map(async (dir) => (await readdir(`${root}${dir}`, { recursive: true })).filter((name) => name.endsWith('.mjs')).map((name) => `${root}${dir}/${name}`)))).flat();
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`Syntax checked ${files.length} JavaScript modules. JSX is checked by the Vite build.`);
