import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig } from '../src/config.mjs';

test('Live is the default even with a leftover mini setting; Realtime rollback is explicit', () => {
  const config = readConfig({ OPENAI_REALTIME_MODEL: 'gpt-realtime-2.1-mini' });
  assert.equal(config.voiceApi, 'live');
  assert.equal(config.model, 'gpt-live-1.1');
  assert.equal(config.backendModel, 'gpt-6-sol');
  assert.equal(readConfig({ OPENAI_VOICE_API: 'realtime' }).model, 'gpt-realtime-2.1');
  assert.throws(() => readConfig({ OPENAI_VOICE_API: 'unknown' }), /OPENAI_VOICE_API/);
});

test('external credential is read without modifying its file or importing unrelated settings', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ava-credential-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, '.env');
  const original = 'OPENAI_API_KEY="fake-key-for-test"\nPORT=9999\nDATABASE_URL=do-not-import\n';
  await writeFile(path, original);
  const config = readConfig({ OPENAI_API_KEY_FILE: path });
  assert.equal(config.apiKey, 'fake-key-for-test');
  assert.equal(config.port, 3072);
  assert.equal(config.databaseUrl, undefined);
  assert.equal(await readFile(path, 'utf8'), original);
});

test('process credential takes precedence and unsafe settings fail without echoing secrets', () => {
  assert.equal(readConfig({ OPENAI_API_KEY: 'fake-existing', OPENAI_API_KEY_FILE: '/does/not/exist' }).apiKey, 'fake-existing');
  assert.throws(() => readConfig({ OPENAI_API_KEY_FILE: '/does/not/exist' }), /Unable to read/);
  assert.throws(() => readConfig({ PORT: 'not a port' }), /PORT/);
});

test('debug history requires only its private storage path', () => {
  assert.equal(readConfig({ AVA_DEBUG_HISTORY_PATH: '/private/history.sqlite' }).debugHistoryPath, '/private/history.sqlite');
  assert.equal(readConfig({}).debugHistoryPath, '');
});

test('remote origin requires HTTPS without credentials or a path and release IDs are immutable', () => {
  const sha = 'a'.repeat(40);
  const config = readConfig({ AVA_PUBLIC_ORIGIN: 'https://receptionist.nullcorp.dev', AVA_RELEASE_SHA: sha });
  assert.equal(config.publicOrigin, 'https://receptionist.nullcorp.dev');
  assert.equal(config.releaseSha, sha);
  assert.equal(readConfig({}).publicOrigin, '');
  for (const origin of ['http://example.com', 'https://example.com/path', 'https://user:password@example.com', 'https://example.com?test=1', 'https://example.com#fragment', 'not a URL']) {
    assert.throws(() => readConfig({ AVA_PUBLIC_ORIGIN: origin }), /AVA_PUBLIC_ORIGIN/);
  }
  assert.throws(() => readConfig({ AVA_RELEASE_SHA: 'main' }), /AVA_RELEASE_SHA/);
});
