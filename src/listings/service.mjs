import { createHash } from 'node:crypto';
import { transaction } from '../data/database.mjs';
import { conflict, invalid, notFound } from '../domain/errors.mjs';
import { getListing } from './repository.mjs';

/** @import { DatabaseSync } from 'node:sqlite' */
/** @typedef {{title:string,description:string,city:string,mode:string,condition:string,categoryId:string,tags:string[]}} ListingInput */

/** @param {DatabaseSync} db @param {number} ownerId @param {number} id */
function owned(db, ownerId, id) {
  const row = db.prepare('SELECT status FROM listings WHERE id=? AND owner_id=?').get(id, ownerId);
  if (!row || row.status === 'archived') throw notFound();
  return String(row.status);
}

/** @param {DatabaseSync} db @param {ListingInput} input */
function validateReferences(db, input) {
  if (!db.prepare('SELECT 1 FROM categories WHERE id=?').get(input.categoryId)) {
    throw invalid('Оберіть наявну категорію.');
  }
  for (const tag of input.tags) {
    if (!db.prepare('SELECT 1 FROM tags WHERE id=?').get(tag)) throw invalid('Оберіть наявні мітки.');
  }
}

/** @param {ListingInput} input */
const columns = (input) => [
  input.categoryId,
  input.title,
  input.description,
  input.city,
  input.condition,
  input.mode,
  (input.title + ' ' + input.description).toLocaleLowerCase('uk')
];

/** @param {DatabaseSync} db @param {number} id @param {string[]} tags */
function saveTags(db, id, tags) {
  db.prepare('DELETE FROM listing_tags WHERE listing_id=?').run(id);
  const insert = db.prepare('INSERT INTO listing_tags VALUES (?,?)');
  for (const tag of tags) insert.run(id, tag);
}

/** @param {DatabaseSync} db @param {number} ownerId @param {ListingInput} input @param {string} key */
export function createListing(db, ownerId, input, key) {
  const hash = createHash('sha256')
    .update(JSON.stringify([...columns(input), [...input.tags].sort()]))
    .digest('hex');
  return transaction(db, () => {
    const previous = db
      .prepare('SELECT id,creation_hash FROM listings WHERE owner_id=? AND creation_key=?')
      .get(ownerId, key);
    if (previous) {
      if (hash !== previous.creation_hash) throw conflict('Ключ повтору вже використано з іншими даними.');
      return { item: getListing(db, Number(previous.id)), created: false };
    }
    validateReferences(db, input);
    const result = db
      .prepare(
        `
      INSERT INTO listings(owner_id,category_id,title,description,city,condition,mode,search_text,creation_key,creation_hash)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `
      )
      .run(ownerId, ...columns(input), key, hash);
    const id = Number(result.lastInsertRowid);
    saveTags(db, id, input.tags);
    return { item: getListing(db, id), created: true };
  });
}

/** @param {DatabaseSync} db @param {number} ownerId @param {number} id @param {ListingInput} input */
export function editListing(db, ownerId, id, input) {
  return transaction(db, () => {
    if (owned(db, ownerId, id) !== 'open') throw conflict('Змінити можна лише доступну річ.');
    validateReferences(db, input);
    const previous = db.prepare('SELECT mode FROM listings WHERE id=?').get(id);
    if (
      previous?.mode !== input.mode &&
      db.prepare("SELECT 1 FROM requests WHERE listing_id=? AND status='pending' LIMIT 1").get(id)
    )
      throw conflict('Тип передачі не можна змінити, поки є активні заявки.');
    db.prepare(
      `
      UPDATE listings SET category_id=?,title=?,description=?,city=?,condition=?,mode=?,search_text=? WHERE id=?
    `
    ).run(...columns(input), id);
    saveTags(db, id, input.tags);
    return getListing(db, id);
  });
}

/** @param {DatabaseSync} db @param {number} ownerId @param {number} id */
export function archiveListing(db, ownerId, id) {
  return transaction(db, () => {
    if (owned(db, ownerId, id) !== 'open') throw conflict('Зняти можна лише доступну річ.');
    db.prepare("UPDATE listings SET status='archived' WHERE id=?").run(id);
    db.prepare("UPDATE requests SET status='closed' WHERE listing_id=? AND status='pending'").run(id);
  });
}

/** @param {DatabaseSync} db @param {number} ownerId @param {number} id */
export function completeListing(db, ownerId, id) {
  return transaction(db, () => {
    const status = owned(db, ownerId, id);
    if (status === 'completed') return getListing(db, id);
    if (status !== 'reserved') throw conflict('Спершу підтвердьте заявку.');
    db.prepare("UPDATE listings SET status='completed' WHERE id=?").run(id);
    return getListing(db, id);
  });
}
