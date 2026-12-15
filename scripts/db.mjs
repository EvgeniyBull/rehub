import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { migrate, openDatabase } from '../src/data/database.mjs';
import { seed } from '../src/data/seed.mjs';

const path = process.env.DB_PATH ?? 'data/rehub.sqlite';
const [action, argument] = process.argv.slice(2);
if (action === 'restore') {
  if (!argument || !existsSync(argument) || existsSync(path)) {
    throw new Error('Укажіть наявну резервну копію та новий шлях DB_PATH.');
  }
  const source = new DatabaseSync(argument, { readOnly: true });
  assert.equal(source.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok');
  openDatabase(path).close();
  await backup(source, resolve(path));
  source.close();
  const restored = new DatabaseSync(path, { readOnly: true });
  assert.equal(restored.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok');
  console.log('Відновлено:', path, restored.prepare('SELECT count(*) AS listings FROM listings').get());
  restored.close();
} else {
  const db = openDatabase(path);
  try {
    migrate(db);
    if (action === 'seed') {
      await seed(db);
      console.log(db.prepare('SELECT count(*) AS listings FROM listings').get());
    } else if (action === 'backup') {
      if (!argument || existsSync(argument)) throw new Error('Укажіть новий файл для резервної копії.');
      await backup(db, resolve(argument));
      console.log('Копію створено:', argument);
    } else if (action === 'plan') {
      const query =
        "EXPLAIN QUERY PLAN SELECT id,title FROM listings WHERE status='open' AND category_id=? AND id<? ORDER BY id DESC LIMIT 13";
      db.exec('BEGIN');
      try {
        db.exec('DROP INDEX ix_listings_status_category; DROP INDEX ix_listings_status_id');
        console.log('BEFORE', db.prepare(query).all('home', 180));
      } finally {
        db.exec('ROLLBACK');
      }
      console.log('AFTER', db.prepare(query).all('home', 180));
    } else if (action !== 'migrate') {
      throw new Error('Використайте migrate, seed, backup, restore або plan.');
    }
  } finally {
    db.close();
  }
}
