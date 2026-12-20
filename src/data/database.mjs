import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** @param {string} path */
export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  return db;
}

/**
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} operation
 */
export function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** @param {DatabaseSync} db */
export function migrate(db) {
  const dir = new URL('../../migrations/', import.meta.url);
  transaction(db, () => {
    db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY) STRICT');
    for (const name of readdirSync(dir)
      .filter((file) => file.endsWith('.sql'))
      .sort()) {
      if (db.prepare('SELECT 1 FROM migrations WHERE name = ?').get(name)) continue;
      db.exec(readFileSync(new URL(name, dir), 'utf8'));
      db.prepare('INSERT INTO migrations VALUES (?)').run(name);
    }
  });
}
