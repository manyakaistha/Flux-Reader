import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  pw_salt BLOB NOT NULL,
  pw_hash BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX auth_sessions_user ON auth_sessions(user_id);
-- One row per document per user. deleted_at != NULL is a tombstone (meta cleared, file removed).
CREATE TABLE docs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  meta TEXT NOT NULL,           -- JSON: DocMeta minus id/position
  format TEXT NOT NULL,
  pos_index INTEGER,
  pos_total INTEGER,
  pos_updated INTEGER,
  file_size INTEGER,            -- NULL = no file uploaded yet
  deleted_at INTEGER,
  PRIMARY KEY (user_id, id)
);
CREATE TABLE reading_sessions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  data TEXT NOT NULL,           -- JSON: ReadingSession
  PRIMARY KEY (user_id, id)
);
CREATE INDEX reading_sessions_doc ON reading_sessions(user_id, doc_id);
CREATE TABLE settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`;

export type Db = DatabaseSync;

export function openDb(dataDir: string): Db {
  mkdirSync(join(dataDir, 'files'), { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'flux.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (version < 1) {
    db.exec('BEGIN');
    try {
      db.exec(SCHEMA);
      db.exec('PRAGMA user_version = 1');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}
