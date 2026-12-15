import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { migrate, openDatabase } from '../src/data/database.mjs';
import { createListing } from '../src/listings/service.mjs';
import { acceptRequest, submitRequest, withdrawRequest } from '../src/requests/service.mjs';
import { Problem } from '../src/domain/errors.mjs';

const fixture = {
  title: 'Книга для обміну',
  description: 'Детальний опис стану і умов зустрічі',
  city: 'Одеса',
  mode: 'swap',
  condition: 'good',
  categoryId: 'books',
  tags: ['pickup']
};

/** @param {string} [path] */
function setup(path = ':memory:') {
  const db = openDatabase(path);
  migrate(db);
  for (let i = 1; i <= 4; i++) {
    db.prepare('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)').run(
      i + '@example.test',
      'Користувач ' + i,
      'fixture'
    );
  }
  const listing = createListing(db, 1, fixture, 'unit-test-create-1').item;
  assert.ok(listing);
  const first = submitRequest(db, 2, listing.id, 'Пропоную атлас.').item;
  const second = submitRequest(db, 3, listing.id, 'Пропоную словник.').item;
  return { db, listing, first, second };
}

/** @param {number} status */
const fails = (status) => (/** @type {unknown} */ error) =>
  error instanceof Problem && error.status === status;

test('Confirm atomically and return the same request on repeat', () => {
  const { db, listing, first, second } = setup();
  try {
    const result = acceptRequest(db, 1, first.id, 'Зустрінемося біля бібліотеки.');
    assert.equal(result.status, 'accepted');
    assert.equal(result.listingStatus, 'reserved');
    assert.equal(db.prepare('SELECT status FROM requests WHERE id=?').get(second.id)?.status, 'closed');
    assert.deepEqual(acceptRequest(db, 1, first.id, 'Зустрінемося біля бібліотеки.'), result);
    assert.throws(() => acceptRequest(db, 1, second.id, 'Той самий час.'), fails(409));
    assert.throws(() => submitRequest(db, 4, listing.id, 'Ще одна заявка.'), fails(404));
  } finally {
    db.close();
  }
});

test('Scope ownership and retain unique request across retries', () => {
  const { db, listing, first } = setup();
  try {
    assert.throws(() => acceptRequest(db, 4, first.id, 'Стороння особа.'), fails(404));
    assert.equal(submitRequest(db, 2, listing.id, 'Пропоную атлас.').created, false);
    assert.throws(() => submitRequest(db, 2, listing.id, 'Пропоную іншу книгу.'), fails(409));
    assert.throws(() => submitRequest(db, 1, listing.id, 'Пропоную власну книгу.'), fails(409));
    assert.throws(() => withdrawRequest(db, 3, first.id), fails(404));
    assert.equal(withdrawRequest(db, 2, first.id).status, 'withdrawn');
  } finally {
    db.close();
  }
});

test('Rollback restores open listing and pending requests when a write fails', () => {
  const { db, listing, first } = setup();
  try {
    db.exec(
      "CREATE TRIGGER fail_close BEFORE UPDATE ON requests WHEN NEW.status='closed' BEGIN SELECT RAISE(ABORT,'test'); END;"
    );
    assert.throws(() => acceptRequest(db, 1, first.id, 'Зустрінемося біля бібліотеки.'));
    assert.equal(db.prepare('SELECT status FROM listings WHERE id=?').get(listing.id)?.status, 'open');
    const rows = db.prepare('SELECT status FROM requests ORDER BY id').all();
    assert.deepEqual(
      rows.map((row) => row.status),
      ['pending', 'pending']
    );
  } finally {
    db.close();
  }
});

test('Two separate workers race for the same listing with one winner', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rehub-race-'));
  const path = join(dir, 'race.sqlite');
  const { db, listing, first, second } = setup(path);
  try {
    const gate = new SharedArrayBuffer(4);
    const signal = new Int32Array(gate);
    /** @param {number} id */
    function competitor(id) {
      const worker = new Worker(new URL('./race-worker.mjs', import.meta.url), {
        workerData: { path, id, gate }
      });
      return new Promise((resolve, reject) => {
        worker.on('message', (message) => {
          if (message === 'ready') {
            if (Atomics.add(signal, 0, 1) === 1) Atomics.notify(signal, 0);
          } else resolve(message);
        });
        worker.once('error', reject);
        worker.once('exit', (code) => {
          if (code) reject(new Error('Worker exited: ' + code));
        });
      });
    }
    const outcomes = await Promise.all([competitor(first.id), competitor(second.id)]);
    assert.deepEqual(outcomes.sort(), [200, 409]);
    const rows = db.prepare('SELECT status FROM requests WHERE listing_id=? ORDER BY status').all(listing.id);
    assert.deepEqual(
      rows.map((row) => row.status),
      ['accepted', 'closed']
    );
    assert.equal(db.prepare('SELECT status FROM listings WHERE id=?').get(listing.id)?.status, 'reserved');
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
