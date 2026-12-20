/** @import { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite' */
/** @typedef {Record<string, SQLOutputValue>} Row */
const projection = `
  l.id,l.title,l.description,l.city,l.condition,l.mode,l.status,
  coalesce((SELECT coalesce(p.asset,'/media/' || p.id || '.webp')
    FROM listing_photos p WHERE p.listing_id=l.id ORDER BY p.position LIMIT 1),l.photo) AS photo,
  EXISTS(SELECT 1 FROM favorites f WHERE f.listing_id=l.id AND f.user_id=?) AS saved,
  l.created_at AS createdAt,l.owner_id AS ownerId,u.name AS ownerName,
  c.id AS categoryId,c.label AS categoryLabel`;
const tables = 'FROM listings l JOIN categories c ON c.id=l.category_id JOIN users u ON u.id=l.owner_id';

/** @param {Row} row */
function listing(row) {
  return {
    id: Number(row.id),
    title: String(row.title),
    description: String(row.description),
    city: String(row.city),
    condition: String(row.condition),
    mode: String(row.mode),
    status: String(row.status),
    photo: row.photo ? String(row.photo) : null,
    saved: row.saved === 1,
    createdAt: String(row.createdAt),
    ownerId: Number(row.ownerId),
    ownerName: String(row.ownerName),
    categoryId: String(row.categoryId),
    categoryLabel: String(row.categoryLabel)
  };
}

/** @param {DatabaseSync} db @param {number} id @param {number} [viewerId] */
export function getListing(db, id, viewerId = 0) {
  const row = db.prepare(`SELECT ${projection} ${tables} WHERE l.id=?`).get(viewerId, id);
  if (!row) return null;
  const tags = db
    .prepare(
      `
    SELECT t.id,t.label FROM listing_tags lt JOIN tags t ON t.id=lt.tag_id
    WHERE lt.listing_id=? ORDER BY t.label
  `
    )
    .all(id)
    .map((tag) => ({ id: String(tag.id), label: String(tag.label) }));
  const item = listing(row);
  const gallery = db
    .prepare(
      `
    SELECT coalesce(asset,'/media/' || id || '.webp') AS url FROM listing_photos
    WHERE listing_id=? ORDER BY position`
    )
    .all(id)
    .map((photo) => String(photo.url));
  if (!gallery.length && item.photo) gallery.push(item.photo);
  const request = db
    .prepare('SELECT id,status FROM requests WHERE listing_id=? AND requester_id=?')
    .get(id, viewerId);
  return {
    ...item,
    tags,
    gallery,
    myRequest: request ? { id: Number(request.id), status: String(request.status) } : null
  };
}

/** @param {DatabaseSync} db @param {number} id @param {number} [viewerId] */
export function canViewListing(db, id, viewerId = 0) {
  return !!db
    .prepare(
      `
    SELECT 1 FROM listings l WHERE l.id=? AND l.status<>'archived' AND
      (l.status='open' OR l.owner_id=? OR EXISTS (
        SELECT 1 FROM requests r JOIN listings target ON target.id=r.listing_id
        WHERE r.status='accepted' AND (r.listing_id=l.id OR r.offered_listing_id=l.id)
          AND (r.requester_id=? OR target.owner_id=?)))`
    )
    .get(id, viewerId, viewerId, viewerId);
}

/**
 * @param {DatabaseSync} db
 * @param {{q?:string,city?:string,mode?:string,condition?:string,category?:string,tag?:string,before?:number,limit:number,ownerId?:number,viewerId?:number,onlySaved?:boolean}} options
 */
export function listListings(db, options) {
  const {
    q,
    city,
    mode,
    condition,
    category,
    tag,
    before,
    limit,
    ownerId,
    viewerId = 0,
    onlySaved
  } = options;
  const where = [ownerId ? "l.owner_id=? AND l.status<>'archived'" : "l.status='open'"];
  /** @type {SQLInputValue[]} */
  const values = ownerId ? [viewerId, ownerId] : [viewerId];
  if (onlySaved) {
    where.push('EXISTS (SELECT 1 FROM favorites f WHERE f.listing_id=l.id AND f.user_id=?)');
    values.push(viewerId);
  }
  if (q) {
    where.push('instr(l.search_text,?)>0');
    values.push(q.toLocaleLowerCase('uk'));
  }
  if (city) {
    where.push('l.city=?');
    values.push(city);
  }
  if (mode) {
    where.push('l.mode=?');
    values.push(mode);
  }
  if (condition) {
    where.push('l.condition=?');
    values.push(condition);
  }
  if (category) {
    where.push('l.category_id=?');
    values.push(category);
  }
  if (tag) {
    where.push('EXISTS (SELECT 1 FROM listing_tags lt WHERE lt.listing_id=l.id AND lt.tag_id=?)');
    values.push(tag);
  }
  if (before) {
    where.push('l.id<?');
    values.push(before);
  }
  const rows = db
    .prepare(
      `
    SELECT ${projection} ${tables} WHERE ${where.join(' AND ')} ORDER BY l.id DESC LIMIT ?
  `
    )
    .all(...values, limit + 1);
  const items = rows.slice(0, limit).map(listing);
  return { items, next: rows.length > limit ? items[items.length - 1].id : null };
}

/** @param {DatabaseSync} db */
export function metadata(db) {
  const lookup = (/** @type {Row} */ row) => ({ id: String(row.id), label: String(row.label) });
  return {
    categories: db.prepare('SELECT * FROM categories ORDER BY rowid').all().map(lookup),
    tags: db.prepare('SELECT * FROM tags ORDER BY rowid').all().map(lookup),
    cities: db
      .prepare("SELECT DISTINCT city FROM listings WHERE status='open' ORDER BY city")
      .all()
      .map((row) => String(row.city))
  };
}
