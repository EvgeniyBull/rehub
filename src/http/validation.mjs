import { invalid, Problem } from '../domain/errors.mjs';

/** @import { IncomingMessage } from 'node:http' */
/** @typedef {{type:string, minLength?:number,maxLength?:number,format?:string,enum?:readonly string[],pattern?:string,minimum?:number,maximum?:number,maxItems?:number,uniqueItems?:boolean,items?:Schema}} Schema */
const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/** @param {unknown} value @param {Schema} rule @returns {boolean} */
function valid(value, rule) {
  if (rule.type === 'array') {
    return (
      Array.isArray(value) &&
      value.length <= (rule.maxItems ?? Infinity) &&
      (!rule.uniqueItems || new Set(value).size === value.length) &&
      value.every((part) => !!rule.items && valid(part, rule.items))
    );
  }
  if (rule.type === 'integer') {
    return (
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= (rule.minimum ?? 1) &&
      value <= (rule.maximum ?? Number.MAX_SAFE_INTEGER)
    );
  }
  return (
    typeof value === 'string' &&
    value.length >= (rule.minLength ?? 0) &&
    value.length <= (rule.maxLength ?? Infinity) &&
    (!rule.enum || rule.enum.includes(value)) &&
    (!rule.pattern || new RegExp(rule.pattern, 'u').test(value)) &&
    (rule.format !== 'email' || emailShape.test(value))
  );
}

/** @param {IncomingMessage} req @param {number} [limit] @returns {Promise<unknown>} */
export async function readJson(req, limit = 16_384) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    throw new Problem(415, 'unsupported-media', 'Надішліть дані як application/json.');
  }
  /** @type {Buffer[]} */
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const part = Buffer.from(chunk);
    size += part.length;
    if (size <= limit) chunks.push(part);
  }
  if (size > limit) throw new Problem(413, 'body-too-large', 'Дані форми завеликі.');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Problem(400, 'malformed-json', 'Неможливо прочитати JSON.');
  }
}

/**
 * @param {unknown} value
 * @param {{properties:Record<string,Schema>,required?:readonly string[]}} schema
 * @returns {Record<string,unknown>}
 */
export function validateObject(value, schema) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('Потрібен об’єкт даних.');
  const record = /** @type {Record<string,unknown>} */ (value);
  for (const key of Object.keys(record)) {
    if (!Object.hasOwn(schema.properties, key)) throw invalid('Невідоме поле: ' + key);
  }
  for (const [key, rule] of Object.entries(schema.properties)) {
    const item = record[key];
    if (item === undefined && !schema.required?.includes(key)) continue;
    if (!valid(item, rule)) throw invalid('Перевірте поле «' + key + '».');
  }
  return record;
}

/** @param {unknown} value @param {Schema} schema @param {string} label */
export function validateParameter(value, schema, label) {
  if (!valid(value, schema)) throw invalid('Перевірте параметр «' + label + '».');
}

/** @param {unknown} value */
export function normalize(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (typeof item !== 'string' || key === 'password') return [key, item];
      return [key, key === 'email' ? item.trim().toLowerCase() : item.trim().normalize('NFC')];
    })
  );
}
