/** @import { DatabaseSync, SQLOutputValue, SQLInputValue } from 'node:sqlite' */
/** @typedef {Record<string, SQLOutputValue>} Row */
const projection = `r.id,r.listing_id AS listingId,r.requester_id AS requesterId,
  l.owner_id AS ownerId,l.title AS listingTitle,l.status AS listingStatus,l.mode,
  u.name AS requesterName,o.name AS ownerName,r.message,r.status,r.handoff,r.created_at AS createdAt`;
const tables = `FROM requests r JOIN listings l ON r.listing_id=l.id
  JOIN users u ON u.id=r.requester_id JOIN users o ON o.id=l.owner_id`;

/** @param {Row} row */
function request(row) {
  return {
    id: Number(row.id),
    listingId: Number(row.listingId),
    requesterId: Number(row.requesterId),
    ownerId: Number(row.ownerId),
    listingTitle: String(row.listingTitle),
    listingStatus: String(row.listingStatus),
    mode: String(row.mode),
    requesterName: String(row.requesterName),
    ownerName: String(row.ownerName),
    message: String(row.message),
    status: String(row.status),
    handoff: row.handoff ? String(row.handoff) : null,
    createdAt: String(row.createdAt)
  };
}

/** @param {DatabaseSync} db @param {number} id */
export function getRequest(db, id) {
  const row = db.prepare(`SELECT ${projection} ${tables} WHERE r.id=?`).get(id);
  if (!row) throw new Error('Missing request after mutation');
  return request(row);
}

/**
 * @param {DatabaseSync} db @param {number} userId
 * @param {{direction:string,before?:number,limit:number}} options
 */
export function listRequests(db, userId, { direction, before, limit }) {
  const scope = direction === 'incoming' ? 'l.owner_id=?' : 'r.requester_id=?';
  /** @type {SQLInputValue[]} */
  const values = before ? [userId, before, limit + 1] : [userId, limit + 1];
  const rows = db
    .prepare(
      `SELECT ${projection} ${tables}
    WHERE ${scope} ${before ? 'AND r.id<?' : ''} ORDER BY r.id DESC LIMIT ?`
    )
    .all(...values);
  const items = rows.slice(0, limit).map(request);
  return { items, next: rows.length > limit ? items[items.length - 1].id : null };
}
