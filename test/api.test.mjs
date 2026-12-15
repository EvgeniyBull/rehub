import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { application } from '../src/server.mjs';
/** @import { components } from '../public/api-types.d.ts' */

test('HTTP lifecycle, pagination, retry, privacy, race and trace IDs', async (t) => {
  const logs = /** @type {string[]} */ ([]);
  const server = application({ path: ':memory:', log: (line) => logs.push(line) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(() => resolve(undefined))));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;
  /** @param {string} path @param {string} [method] @param {object} [body] @param {string} [cookie] @param {Record<string,string>} [more] */
  const call = (path, method = 'GET', body, cookie, more) =>
    fetch(origin + '/api' + path, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...more
      }
    });
  /** @param {string} name */
  const register = async (name) => {
    const res = await call('/auth/register', 'POST', {
      name,
      email: name + '@example.test',
      password: 'Passphrase-2026!'
    });
    assert.equal(res.status, 201);
    const set = res.headers.get('set-cookie');
    assert.match(set ?? '', /HttpOnly; SameSite=Lax/);
    assert.ok(set);
    return set.split(';')[0];
  };
  const owner = await register('Owner');
  const one = await register('Marta');
  const two = await register('Bohdan');
  const passwordWrong = await call('/auth/login', 'POST', { email: 'owner@example.test', password: 'wrong' });
  assert.equal(passwordWrong.status, 401);
  assert.equal((await passwordWrong.json()).type, 'urn:rehub:problem:invalid-credentials');
  assert.equal(
    (await call('/auth/login', 'POST', { email: 'owner@example.test', password: 'Passphrase-2026!' })).status,
    200
  );
  assert.equal(
    (await call('/auth/logout', 'POST', undefined, one, { Origin: 'https://elsewhere.example' })).status,
    403
  );
  const data = {
    title: 'Настільна лампа',
    description: 'Справна, плафон без тріщин.',
    city: 'Одеса',
    categoryId: 'home',
    tags: ['pickup'],
    condition: 'good',
    mode: 'gift'
  };
  const broken = await call('/listings', 'POST', { ...data, mode: 'sale' }, owner, {
    'Idempotency-Key': 'testing-publication-0'
  });
  assert.equal(broken.status, 422);
  const trace = broken.headers.get('x-request-id');
  assert.match(broken.headers.get('content-type') ?? '', /problem\+json/);
  assert.equal((await broken.json()).instance, 'urn:uuid:' + trace);
  const first = await call('/listings', 'POST', data, owner, { 'Idempotency-Key': 'testing-publication-1' });
  assert.equal(first.status, 201);
  const target = /** @type {components['schemas']['Listing']} */ (await first.json());
  const replay = await call('/listings', 'POST', data, owner, { 'Idempotency-Key': 'testing-publication-1' });
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).id, target.id);
  assert.equal(
    (
      await call('/listings', 'POST', { ...data, title: 'Інша лампа' }, owner, {
        'Idempotency-Key': 'testing-publication-1'
      })
    ).status,
    409
  );
  assert.equal(
    (
      await call('/listings', 'POST', { ...data, title: 'Підлогова ЛАМПА' }, owner, {
        'Idempotency-Key': 'testing-publication-2'
      })
    ).status,
    201
  );
  assert.equal(
    (
      await call('/listings', 'POST', { ...data, title: 'Настінна лампа' }, owner, {
        'Idempotency-Key': 'testing-publication-3'
      })
    ).status,
    201
  );
  const term = encodeURIComponent('ЛАМПА');
  const page1 = /** @type {components['schemas']['ListingPage']} */ (
    await (await call('/listings?limit=2&q=' + term)).json()
  );
  assert.equal(page1.items.length, 2);
  const page2 = /** @type {components['schemas']['ListingPage']} */ (
    await (await call('/listings?limit=2&q=' + term + '&before=' + page1.next)).json()
  );
  assert.deepEqual(
    page2.items.map((item) => item.id),
    [target.id]
  );
  assert.equal(page2.next, null);

  const href = '/listings/' + target.id;
  const denial = await call(href, 'PUT', data, one);
  const missing = await call('/listings/9999', 'PUT', data, one);
  assert.equal(denial.status, 404);
  assert.equal((await denial.json()).detail, (await missing.json()).detail);
  assert.equal((await call(href, 'PUT', { ...data, title: 'Лампа для столу' }, owner)).status, 200);

  const initial = await call(href + '/requests', 'POST', { message: 'Готова забрати у вихідні.' }, one);
  const next = await call(href + '/requests', 'POST', { message: 'Можу забрати завтра.' }, two);
  assert.deepEqual([initial.status, next.status], [201, 201]);
  const r1 = /** @type {components['schemas']['Request']} */ (await initial.json());
  const r2 = /** @type {components['schemas']['Request']} */ (await next.json());
  assert.equal(
    (await call(href + '/requests', 'POST', { message: 'Готова забрати у вихідні.' }, one)).status,
    200
  );
  assert.equal(
    (await call('/requests/' + r1.id + '/accept', 'POST', { handoff: 'Біля бібліотеки о 16:00' }, two))
      .status,
    404
  );
  const handoff = { handoff: 'Біля бібліотеки о 16:00' };
  const pair = await Promise.all(
    [r1, r2].map((r) => call('/requests/' + r.id + '/accept', 'POST', handoff, owner))
  );
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
  const winner = pair[0].status === 200 ? r1 : r2;
  const other = pair[0].status === 200 ? two : one;
  const repeat = await call('/requests/' + winner.id + '/accept', 'POST', handoff, owner);
  assert.equal(repeat.status, 200);
  const closed = /** @type {components['schemas']['RequestPage']} */ (
    await (await call('/me/requests?direction=outgoing', 'GET', undefined, other)).json()
  );
  assert.deepEqual(
    closed.items.map((r) => [r.status, r.handoff]),
    [['closed', null]]
  );
  assert.equal((await call(href)).status, 404);
  assert.equal((await call(href + '/complete', 'POST', undefined, owner)).status, 200);
  assert.equal((await call('/auth/logout', 'POST', undefined, owner)).status, 204);
  assert.equal((await (await call('/session', 'GET', undefined, owner)).json()).user, null);
  assert.ok(logs.some((line) => line.includes(String(trace))));
  assert.ok(logs.every((line) => !line.includes('rehub_session') && !line.includes('Passphrase')));
});
