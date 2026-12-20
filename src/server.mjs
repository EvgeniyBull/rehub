import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate, openDatabase } from './data/database.mjs';
import { notFound, Problem } from './domain/errors.mjs';
import { apiHandler } from './http/api.mjs';

const base = fileURLToPath(new URL('../public/', import.meta.url));
const media = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml']
]);
const titles = new Map([
  [400, 'Некоректний запит'],
  [401, 'Потрібна автентифікація'],
  [403, 'Доступ заборонено'],
  [404, 'Ресурс не знайдено'],
  [405, 'Метод не дозволено'],
  [409, 'Конфлікт стану'],
  [413, 'Завелике тіло запиту'],
  [415, 'Непідтримуваний формат'],
  [422, 'Помилка валідації'],
  [429, 'Забагато запитів'],
  [500, 'Помилка сервера'],
  [503, 'Сервіс тимчасово зайнятий']
]);

/** @param {{path?:string,origin?:string,secure?:boolean,log?:(line:string)=>void}} [options] */
export function application({ path = 'data/rehub.sqlite', origin, secure = false, log = console.log } = {}) {
  const db = openDatabase(path);
  migrate(db);
  const api = apiHandler(db, { secure, origin });
  const server = createServer(async (req, res) => {
    const requestId = randomUUID();
    const start = performance.now();
    let operation = 'web';
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    );
    if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.once('finish', () =>
      log(
        JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
          event: 'request',
          requestId,
          operation,
          method: req.method,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - start)
        })
      )
    );
    try {
      const url = new URL(req.url ?? '/', 'http://' + (req.headers.host ?? 'localhost'));
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
        operation = 'api';
        res.setHeader('Cache-Control', 'no-store');
        const { status, data } = await api(req, res, url);
        res.statusCode = status;
        if (data === undefined) return res.end();
        if (data instanceof Uint8Array) {
          res.setHeader('Content-Type', 'image/webp');
          return res.end(data);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify(data));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw notFound();
      if (url.pathname === '/openapi.json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        const contract = await readFile(new URL('../openapi.json', import.meta.url));
        return res.end(req.method === 'HEAD' ? undefined : contract);
      }
      const relative = url.pathname === '/' ? '/index.html' : url.pathname;
      const target = resolve(base, '.' + relative);
      const extension = /\.[a-z]+$/i.exec(target)?.[0] ?? '';
      if (!target.startsWith(resolve(base) + sep) || !media.has(extension)) throw notFound();
      const content = await readFile(target).catch(() => {
        throw notFound();
      });
      res.setHeader('Content-Type', media.get(extension) ?? 'application/octet-stream');
      res.setHeader('Cache-Control', extension === '.webp' ? 'public, max-age=86400' : 'no-cache');
      return res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      const sqliteBusy = error instanceof Error && 'errcode' in error && error.errcode === 5;
      const problem =
        error instanceof Problem
          ? error
          : sqliteBusy
            ? new Problem(503, 'database-busy', 'Повторіть запит за кілька секунд.')
            : new Problem(500, 'server-error', 'Сталася внутрішня помилка.');
      res.statusCode = problem.status;
      res.setHeader('Cache-Control', 'no-store');
      if (problem.status === 429 || problem.status === 503)
        res.setHeader('Retry-After', problem.status === 429 ? '60' : '3');
      res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
      return res.end(
        JSON.stringify({
          type: 'urn:rehub:problem:' + problem.type,
          title: titles.get(problem.status),
          status: problem.status,
          detail: problem.message,
          instance: 'urn:uuid:' + requestId
        })
      );
    }
  });
  server.requestTimeout = 15_000;
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { DB_PATH, SITE_ORIGIN, COOKIE_SECURE, PORT = '3000', BIND_HOST = '127.0.0.1' } = process.env;
  const secure = COOKIE_SECURE === 'true';
  if (secure && (!SITE_ORIGIN || !SITE_ORIGIN.startsWith('https://'))) {
    throw new Error('Set SITE_ORIGIN to the public HTTPS origin when COOKIE_SECURE=true.');
  }
  const server = application({ path: DB_PATH, origin: SITE_ORIGIN, secure });
  server.listen(Number(PORT), BIND_HOST, () =>
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'listening',
        host: BIND_HOST,
        port: Number(PORT)
      })
    )
  );
  process.once('SIGTERM', () => server.close());
}
