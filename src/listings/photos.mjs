import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { invalid, notFound } from '../domain/errors.mjs';
import { canViewListing } from './repository.mjs';

/** @import { DatabaseSync } from 'node:sqlite' */
/** @typedef {{id:string,data:Uint8Array|null,asset:string|null}} Photo */
const maxImageBytes = 1_500_000;
const uploadedPath = /^\/media\/([a-f0-9-]{36})\.webp$/;

/** @param {DatabaseSync} db @param {number} listingId */
function existingPhotos(db, listingId) {
  /** @type {Map<string,Photo>} */
  const photos = new Map();
  for (const row of db
    .prepare('SELECT id,data,asset FROM listing_photos WHERE listing_id=?')
    .all(listingId)) {
    const id = String(row.id);
    const asset = row.asset ? String(row.asset) : null;
    photos.set(asset ?? '/media/' + id + '.webp', {
      id,
      asset,
      data: row.data instanceof Uint8Array ? row.data : null
    });
  }
  const legacy = db.prepare('SELECT photo FROM listings WHERE id=?').get(listingId)?.photo;
  if (typeof legacy === 'string') photos.set(legacy, { id: randomUUID(), asset: legacy, data: null });
  return photos;
}

/** @param {DatabaseSync} db @param {number|undefined} listingId @param {string[]|undefined} inputs */
export async function preparePhotos(db, listingId, inputs) {
  if (inputs === undefined) return undefined;
  if (inputs.length > 4) throw invalid('До оголошення можна додати не більше чотирьох фото.');
  const old = listingId === undefined ? new Map() : existingPhotos(db, listingId);
  /** @type {Photo[]} */
  const result = [];
  for (const input of inputs) {
    const previous = old.get(input);
    if (previous) {
      result.push(previous);
      continue;
    }
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
    if (!match || match[2].length % 4 !== 0) throw invalid('Додайте фото у форматі JPEG, PNG або WebP.');
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.length > maxImageBytes) throw invalid('Підготовлений файл перевищує 1,5 МБ.');
    try {
      const file = sharp(bytes, { limitInputPixels: 24_000_000, failOn: 'warning' });
      const metadata = await file.metadata();
      if (metadata.format !== match[1] || (metadata.pages ?? 1) !== 1) {
        throw new Error('Unexpected source format');
      }
      const data = await file
        .rotate()
        .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 83 })
        .toBuffer();
      result.push({ id: randomUUID(), data, asset: null });
    } catch {
      throw invalid('Фото пошкоджене, анімоване або має завеликі розміри.');
    }
  }
  return result;
}

/** @param {DatabaseSync} db @param {number} listingId @param {Photo[]|undefined} photos */
export function replacePhotos(db, listingId, photos) {
  if (photos === undefined) return;
  db.prepare('DELETE FROM listing_photos WHERE listing_id=?').run(listingId);
  db.prepare('UPDATE listings SET photo=NULL WHERE id=?').run(listingId);
  const insert = db.prepare('INSERT INTO listing_photos VALUES (?,?,?,?,?)');
  photos.forEach(({ id, data, asset }, i) => insert.run(id, listingId, i, data, asset));
}

/** @param {DatabaseSync} db @param {string} path @param {number|undefined} viewer */
export function readPhoto(db, path, viewer) {
  const id = uploadedPath.exec(path)?.[1];
  if (!id) throw notFound();
  const row = db.prepare('SELECT listing_id,data FROM listing_photos WHERE id=?').get(id);
  if (!(row?.data instanceof Uint8Array) || !canViewListing(db, Number(row.listing_id), viewer)) {
    throw notFound();
  }
  return row.data;
}
