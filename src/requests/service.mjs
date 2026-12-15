import { transaction } from '../data/database.mjs';
import { conflict, notFound } from '../domain/errors.mjs';
import { getRequest } from './repository.mjs';

/** @import { DatabaseSync } from 'node:sqlite' */

/** @param {DatabaseSync} db @param {number} userId @param {number} listingId @param {string} message */
export function submitRequest(db, userId, listingId, message) {
  return transaction(db, () => {
    const previous = db
      .prepare('SELECT id,message FROM requests WHERE listing_id=? AND requester_id=?')
      .get(listingId, userId);
    if (previous) {
      if (previous.message !== message) throw conflict('Ви вже подали заявку на цю річ.');
      return { item: getRequest(db, Number(previous.id)), created: false };
    }
    const item = db.prepare("SELECT owner_id FROM listings WHERE id=? AND status='open'").get(listingId);
    if (!item) throw notFound();
    if (item.owner_id === userId) throw conflict('Власник не може подати заявку на свою річ.');
    const result = db
      .prepare('INSERT INTO requests(listing_id,requester_id,message) VALUES (?,?,?)')
      .run(listingId, userId, message);
    return { item: getRequest(db, Number(result.lastInsertRowid)), created: true };
  });
}

/** @param {DatabaseSync} db @param {number} ownerId @param {number} requestId @param {string} handoff */
export function acceptRequest(db, ownerId, requestId, handoff) {
  return transaction(db, () => {
    const row = db
      .prepare(
        `
      SELECT r.listing_id,r.status,r.handoff FROM requests r
      JOIN listings l ON r.listing_id=l.id WHERE r.id=? AND l.owner_id=?`
      )
      .get(requestId, ownerId);
    if (!row) throw notFound();
    if (row.status === 'accepted' && row.handoff === handoff) return getRequest(db, requestId);
    if (row.status !== 'pending') throw conflict('Цю заявку вже опрацьовано.');

    const listingId = Number(row.listing_id);
    const reserved = db
      .prepare("UPDATE listings SET status='reserved' WHERE id=? AND status='open'")
      .run(listingId);
    if (reserved.changes !== 1) throw conflict('Річ уже недоступна.');

    db.prepare("UPDATE requests SET status='accepted',handoff=? WHERE id=?").run(handoff, requestId);
    db.prepare("UPDATE requests SET status='closed' WHERE listing_id=? AND status='pending'").run(listingId);
    return getRequest(db, requestId);
  });
}

/** @param {DatabaseSync} db @param {number} userId @param {number} requestId */
export function withdrawRequest(db, userId, requestId) {
  return transaction(db, () => {
    const row = db
      .prepare('SELECT status FROM requests WHERE id=? AND requester_id=?')
      .get(requestId, userId);
    if (!row) throw notFound();
    if (row.status === 'withdrawn') return getRequest(db, requestId);
    if (row.status !== 'pending') throw conflict('Відкликати можна лише активну заявку.');
    db.prepare("UPDATE requests SET status='withdrawn' WHERE id=?").run(requestId);
    return getRequest(db, requestId);
  });
}
