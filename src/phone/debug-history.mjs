import { DatabaseSync } from 'node:sqlite';
import { chmodSync, closeSync, openSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

export function openDebugHistory(path, { now = Date.now, log = console } = {}) {
  closeSync(openSync(path, 'a', 0o600));
  chmodSync(path, 0o600);
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, channel TEXT NOT NULL, provider_id TEXT,
      started INTEGER NOT NULL, ended INTEGER, status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transcript (
      sequence INTEGER PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id),
      event_key TEXT NOT NULL, speaker TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL,
      UNIQUE(conversation_id, event_key)
    );
    CREATE INDEX IF NOT EXISTS conversations_started ON conversations(started DESC);
    UPDATE conversations SET status = 'interrupted', ended = unixepoch() * 1000 WHERE ended IS NULL;
  `);
  const insert = db.prepare('INSERT INTO conversations VALUES (?, ?, ?, ?, NULL, ?)');
  const status = db.prepare('UPDATE conversations SET status = ? WHERE id = ? AND ended IS NULL');
  const end = db.prepare('UPDATE conversations SET status = ?, ended = ? WHERE id = ? AND ended IS NULL');
  const turn = db.prepare('INSERT OR IGNORE INTO transcript (conversation_id, event_key, speaker, text, at) VALUES (?, ?, ?, ?, ?)');
  const get = db.prepare('SELECT * FROM conversations WHERE id = ?');
  const turns = db.prepare("SELECT speaker, text, at, sequence, substr(event_key, 1, 6) = 'delta:' AS fragment FROM transcript WHERE conversation_id = ? ORDER BY sequence");
  const list = db.prepare('SELECT * FROM conversations ORDER BY started DESC, rowid DESC LIMIT 51 OFFSET ?');

  function write(action) {
    try { return action(); }
    catch { log.error('Ava debug history write failed.'); }
  }

  return {
    start(channel, providerId = null) {
      const id = randomUUID();
      return write(() => {
        insert.run(id, channel, providerId, now(), 'starting');
        return {
          active: () => write(() => status.run('active', id)),
          finish: (state = 'ended') => write(() => end.run(state, now(), id)),
          turn: (speaker, text, key = randomUUID()) => write(() => turn.run(id, key, speaker, text, now())),
        };
      });
    },
    list(offset) {
      const rows = list.all(offset);
      return { conversations: rows.slice(0, 50), next: rows.length > 50 ? offset + 50 : null };
    },
    detail(id) {
      const conversation = get.get(id);
      return conversation && { ...conversation, transcript: turns.all(id) };
    },
    close: () => db.close(),
  };
}
