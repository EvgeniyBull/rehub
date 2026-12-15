import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { transaction } from '../data/database.mjs';
import { conflict, Problem } from '../domain/errors.mjs';

/** @import { DatabaseSync } from 'node:sqlite' */
const ttl = 7 * 24 * 60 * 60;
const dummyHash = Buffer.alloc(32);

/** @param {string} value */
const digest = (value) => createHash('sha256').update(value).digest('hex');

/** @param {string} password @param {Buffer} salt @returns {Promise<Buffer>} */
function derive(password, salt) {
  return new Promise((resolve, reject) =>
    argon2(
      'argon2id',
      {
        message: Buffer.from(password),
        nonce: salt,
        parallelism: 1,
        tagLength: 32,
        memory: 19456,
        passes: 2
      },
      (error, result) => (error ? reject(error) : resolve(result))
    )
  );
}

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + (await derive(password, salt)).toString('hex');
}

/** @param {DatabaseSync} db @param {number} userId */
function createSession(db, userId) {
  const token = randomBytes(32).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), userId, now + ttl);
  return token;
}

/** @param {DatabaseSync} db @param {{email:string,name:string,password:string}} form */
export async function register(db, { email, name, password }) {
  const passwordHash = await hashPassword(password);
  return transaction(db, () => {
    const result = db
      .prepare('INSERT INTO users(email,name,password_hash) VALUES (?,?,?) ON CONFLICT(email) DO NOTHING')
      .run(email, name, passwordHash);
    if (!result.changes) throw conflict('Акаунт із цією поштою вже існує.');
    const id = Number(result.lastInsertRowid);
    return { token: createSession(db, id), user: { id, email, name } };
  });
}

/** @param {DatabaseSync} db @param {{email:string,password:string}} form */
export async function login(db, { email, password }) {
  const row = db.prepare('SELECT id,name,password_hash FROM users WHERE email=?').get(email);
  const [salt, key] = row ? String(row.password_hash).split(':') : ['0'.repeat(32), ''];
  const supplied = await derive(password, Buffer.from(salt, 'hex'));
  const match = timingSafeEqual(supplied, row ? Buffer.from(key, 'hex') : dummyHash);
  if (!row || !match) throw new Problem(401, 'invalid-credentials', 'Перевірте пошту та пароль.');
  const id = Number(row.id);
  return { token: createSession(db, id), user: { id, name: String(row.name), email } };
}

/** @param {DatabaseSync} db @param {string|undefined} token */
export function sessionUser(db, token) {
  if (!token) return null;
  const row = db
    .prepare(
      `
    SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`
    )
    .get(digest(token), Math.floor(Date.now() / 1000));
  return row ? { id: Number(row.id), email: String(row.email), name: String(row.name) } : null;
}

/** @param {DatabaseSync} db @param {string|undefined} token */
export function logout(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));
}
