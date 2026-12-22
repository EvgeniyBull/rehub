import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { photoSources } from '../public/catalog-photos.js';
import { migrate, openDatabase } from '../src/data/database.mjs';
import { seed } from '../src/data/seed.mjs';
import { getListing, listListings } from '../src/listings/repository.mjs';

test('Every seeded listing has a local WebP cover with attribution', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  migrate(db);
  await seed(db);
  await seed(db);
  const images = new Set(
    photoSources
      .filter(({ key }) => key !== 'hero')
      .map(({ key }) => {
        const path = '/assets/photos/' + key + '.webp';
        const bytes = readFileSync(new URL('../public' + path, import.meta.url));
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        return path;
      })
  );
  assert.equal(images.size, 25);

  const ids = new Set();
  const used = new Set();
  let result = listListings(db, { limit: 24 });
  for (;;) {
    for (const item of result.items) {
      assert.ok(!ids.has(item.id));
      ids.add(item.id);
      assert.ok(item.photo && images.has(item.photo), item.title);
      assert.equal(getListing(db, item.id)?.gallery[0], item.photo);
      assert.doesNotMatch(item.title, /undefined/i);
      used.add(item.photo);
    }
    if (result.next === null) break;
    result = listListings(db, { limit: 24, before: result.next });
  }
  assert.equal(ids.size, 246);
  assert.deepEqual(used, images);
});

test('Photo migration updates intact demo listings and preserves edited records and user photos', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE migrations (name TEXT PRIMARY KEY) STRICT');
  for (const name of ['001_base.sql', '002_photos_favorites_exchange.sql']) {
    db.exec(readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8'));
    db.prepare('INSERT INTO migrations VALUES (?)').run(name);
  }
  db.exec("INSERT INTO users(email, name, password_hash) VALUES ('fixture@example.test', 'Fixture', 'test')");
  const description = 'Зберігалося вдома. Деталі стану уточню в заявці.';
  const insert = db.prepare(`INSERT INTO listings(
    owner_id, category_id, title, description, city, condition, mode, status, search_text, creation_key, creation_hash
  ) VALUES (1, ?, ?, ?, 'Київ', 'fair', 'gift', 'reserved', 'old', ?, ?)`);
  insert.run('home', 'Ваза · світлий', description, 'demo-stock-0', 'seed');
  insert.run(
    'hobbies',
    'undefined · світлий',
    'Для щоденного користування. Переважно самовивіз.',
    'demo-stock-58',
    'seed'
  );
  insert.run('home', 'Власна назва', description, 'demo-stock-60', 'seed');
  insert.run('home', 'Ваза · класичний', description, 'demo-stock-120', 'seed');
  insert.run('home', 'Ваза · компактний', description, 'demo-stock-180', 'custom');
  db.exec("INSERT INTO listing_photos(id, listing_id, position, data) VALUES ('user-photo', 4, 0, X'AB')");

  migrate(db);
  migrate(db);
  const lookup = db.prepare(
    'SELECT id, title, photo, status, owner_id, search_text FROM listings WHERE id = ?'
  );
  assert.deepEqual(
    { ...lookup.get(1) },
    {
      id: 1,
      title: 'Керамічна ваза',
      photo: '/assets/photos/ceramicvase.webp',
      status: 'reserved',
      owner_id: 1,
      search_text: 'керамічна ваза ' + description.toLocaleLowerCase('uk')
    }
  );
  assert.equal(lookup.get(2)?.photo, '/assets/photos/sewingkit.webp');
  assert.equal(lookup.get(2)?.title, 'Кошик для шиття');
  assert.equal(lookup.get(3)?.title, 'Власна назва');
  assert.equal(lookup.get(4)?.title, 'Ваза · класичний');
  assert.equal(lookup.get(5)?.title, 'Ваза · компактний');
  for (const id of [3, 4, 5]) assert.equal(lookup.get(id)?.photo, null);
  assert.equal(
    db.prepare('SELECT listing_id FROM listing_photos WHERE id = ?').get('user-photo')?.listing_id,
    4
  );
});
