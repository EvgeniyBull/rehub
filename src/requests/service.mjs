import { transaction } from '../data/database.mjs';
import { conflict, invalid, notFound } from '../domain/errors.mjs';
import { getRequest } from './repository.mjs';

/** @import { DatabaseSync } from 'node:sqlite' */

/** @param {DatabaseSync} db @param {number} userId @param {number} listingId @param {number} [offered] */
function checkOffer(db, userId, listingId, offered) {
  const item = db.prepare("SELECT owner_id,mode FROM listings WHERE id=? AND status='open'").get(listingId);
  if (!item) throw notFound();
  if (item.owner_id === userId) throw conflict('Власник не може подати заявку на свою річ.');
  if (offered === undefined) return;
  if (item.mode !== 'swap') throw invalid('Запропонувати річ можна лише в заявці на обмін.');
  if (
    !db
      .prepare("SELECT 1 FROM listings WHERE id=? AND owner_id=? AND status='open' AND mode='swap'")
      .get(offered, userId)
  ) {
    throw invalid('Виберіть власну доступну річ, яку опубліковано для обміну.');
  }
}

/** @param {DatabaseSync} db @param {number} userId @param {number} listingId @param {string} message @param {number} [offered] */
export function submitRequest(db, userId, listingId, message, offered) {
  return transaction(db, () => {
    const previous = db
      .prepare('SELECT id,message,offered_listing_id FROM requests WHERE listing_id=? AND requester_id=?')
      .get(listingId, userId);
    if (previous) {
      if (previous.message !== message || previous.offered_listing_id !== (offered ?? null))
        throw conflict('Ви вже подали заявку на цю річ.');
      return { item: getRequest(db, Number(previous.id)), created: false };
    }
    checkOffer(db, userId, listingId, offered);
    const result = db
      .prepare('INSERT INTO requests(listing_id,requester_id,message,offered_listing_id) VALUES (?,?,?,?)')
      .run(listingId, userId, message, offered ?? null);
    return { item: getRequest(db, Number(result.lastInsertRowid)), created: true };
  });
}

/** @param {DatabaseSync} db @param {number} ownerId @param {number} requestId @param {string} handoff @param {number} [expectedRevision] */
export function acceptRequest(db, ownerId, requestId, handoff, expectedRevision) {
  return transaction(db, () => {
    const row = db
      .prepare(
        `
      SELECT r.listing_id,r.status,r.handoff,r.offered_listing_id,r.requester_id,r.revision FROM requests r
      JOIN listings l ON r.listing_id=l.id WHERE r.id=? AND l.owner_id=?`
      )
      .get(requestId, ownerId);
    if (!row) throw notFound();
    if (
      row.status === 'accepted' &&
      row.handoff === handoff &&
      (expectedRevision === undefined || row.revision === expectedRevision + 1)
    )
      return getRequest(db, requestId);
    if (row.status !== 'pending') throw conflict('Цю заявку вже опрацьовано.');
    if (expectedRevision !== undefined && row.revision !== expectedRevision) {
      throw conflict('Заявку оновлено. Оновіть список і перегляньте пропозицію перед підтвердженням.');
    }

    const listingId = Number(row.listing_id);
    const reserved = db
      .prepare("UPDATE listings SET status='reserved' WHERE id=? AND status='open'")
      .run(listingId);
    if (reserved.changes !== 1) throw conflict('Річ уже недоступна.');
    if (row.offered_listing_id !== null) {
      const offered = db
        .prepare(
          "UPDATE listings SET status='reserved' WHERE id=? AND owner_id=? AND mode='swap' AND status='open'"
        )
        .run(row.offered_listing_id, row.requester_id);
      if (offered.changes !== 1) throw conflict('Запропонована річ уже недоступна.');
    }

    db.prepare("UPDATE requests SET status='accepted',handoff=?,revision=revision+1 WHERE id=?").run(
      handoff,
      requestId
    );
    db.prepare(
      `UPDATE requests SET status='closed',resolution='reserved',revision=revision+1 WHERE status='pending'
      AND (listing_id IN (?,?) OR offered_listing_id IN (?,?))`
    ).run(listingId, row.offered_listing_id, listingId, row.offered_listing_id);
    return getRequest(db, requestId);
  });
}

/** @param {DatabaseSync} db @param {number} userId @param {number} id @param {string} message @param {number} [offered] */
export function reviseRequest(db, userId, id, message, offered) {
  return transaction(db, () => {
    const row = db
      .prepare('SELECT listing_id,status,resolution FROM requests WHERE id=? AND requester_id=?')
      .get(id, userId);
    if (!row) throw notFound();
    if (row.status === 'accepted' || row.resolution === 'declined' || row.resolution === 'canceled') {
      throw conflict('Цю заявку вже опрацьовано.');
    }
    checkOffer(db, userId, Number(row.listing_id), offered);
    db.prepare(
      `UPDATE requests SET status='pending',resolution=NULL,message=?,offered_listing_id=?,revision=revision+1 WHERE id=?`
    ).run(message, offered ?? null, id);
    return getRequest(db, id);
  });
}

/** @param {DatabaseSync} db @param {number} userId @param {number} id @param {'decline'|'cancel'} action */
export function closeRequest(db, userId, id, action) {
  return transaction(db, () => {
    const row = db
      .prepare(
        `SELECT r.status,r.resolution,r.listing_id,r.offered_listing_id,l.status AS listing_status
      FROM requests r JOIN listings l ON l.id=r.listing_id WHERE r.id=? AND
      (l.owner_id=? OR (?='cancel' AND r.requester_id=? AND (r.status='accepted' OR r.resolution='canceled')))`
      )
      .get(id, userId, action, userId);
    if (!row) throw notFound();
    const reason = action === 'cancel' ? 'canceled' : 'declined';
    if (row.status === 'closed' && row.resolution === reason) return getRequest(db, id);
    if (action === 'cancel') {
      if (row.status !== 'accepted' || row.listing_status !== 'reserved')
        throw conflict('Домовленість уже не діє.');
      db.prepare("UPDATE listings SET status='open' WHERE id IN (?,?) AND status='reserved'").run(
        row.listing_id,
        row.offered_listing_id
      );
    } else if (row.status !== 'pending') throw conflict('Відхилити можна лише активну заявку.');
    db.prepare(
      "UPDATE requests SET status='closed',handoff=NULL,resolution=?,revision=revision+1 WHERE id=?"
    ).run(reason, id);
    return getRequest(db, id);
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
    db.prepare("UPDATE requests SET status='withdrawn',revision=revision+1 WHERE id=?").run(requestId);
    return getRequest(db, requestId);
  });
}
