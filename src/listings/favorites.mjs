import { notFound } from '../domain/errors.mjs';
/** @import { DatabaseSync } from 'node:sqlite' */

/** @param {DatabaseSync} db @param {number} userId @param {number} listingId */
export function addFavorite(db, userId, listingId) {
  const change = db
    .prepare(
      `
    INSERT INTO favorites(user_id,listing_id)
    SELECT ?, id FROM listings WHERE id=? AND status='open'
    ON CONFLICT(user_id,listing_id) DO NOTHING
  `
    )
    .run(userId, listingId);
  if (
    !change.changes &&
    !db
      .prepare(
        `
      SELECT 1 FROM favorites f JOIN listings l ON l.id=f.listing_id
      WHERE f.user_id=? AND f.listing_id=? AND l.status='open'`
      )
      .get(userId, listingId)
  )
    throw notFound();
}

/** @param {DatabaseSync} db @param {number} userId @param {number} listingId */
export function removeFavorite(db, userId, listingId) {
  db.prepare('DELETE FROM favorites WHERE user_id=? AND listing_id=?').run(userId, listingId);
}
