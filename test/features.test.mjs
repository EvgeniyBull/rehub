import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { application } from '../src/server.mjs';

/** @import { TestContext } from 'node:test' */
/** @import { components } from '../public/api-types.d.ts' */
/** @typedef {components['schemas']['Listing']} Listing */
/** @typedef {components['schemas']['Request']} ListingRequest */

const base = {
  title: 'Плівковий фотоапарат',
  description: 'Детальний опис уживаної речі.',
  city: 'Київ',
  categoryId: 'electronics',
  mode: 'swap',
  condition: 'good',
  tags: ['pickup']
};

/** @param {TestContext} t */
async function fixture(t) {
  const app = application({ path: ':memory:', log: () => {} });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise((resolve) => app.close(() => resolve(undefined))));
  const address = app.address();
  assert.ok(address && typeof address === 'object');
  const origin = 'http://127.0.0.1:' + address.port;
  /**
   * @param {string} path
   * @param {{method?:string,body?:object,cookie?:string,key?:string}} [options]
   */
  const send = (path, { method = 'GET', body, cookie, key } = {}) =>
    fetch(origin + path, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(key ? { 'Idempotency-Key': key } : {})
      }
    });
  /** @param {string} name */
  async function signup(name) {
    const response = await send('/api/auth/register', {
      method: 'POST',
      body: { name, email: name + '@test.example', password: 'Coursework-2026!' }
    });
    assert.equal(response.status, 201);
    const cookie = response.headers.get('Set-Cookie');
    assert.ok(cookie);
    return cookie.split(';')[0];
  }
  /** @param {string} cookie @param {string} key @param {object} [extra] */
  async function publish(cookie, key, extra) {
    const response = await send('/api/listings', {
      method: 'POST',
      body: { ...base, ...extra },
      cookie,
      key
    });
    assert.equal(response.status, 201, await response.clone().text());
    return /** @type {Listing} */ (await response.json());
  }
  return { send, signup, publish };
}

test('Upload, reorder, retain and remove real photos with private access after reservation', async (t) => {
  const { send, signup, publish } = await fixture(t);
  const owner = await signup('Owner');
  const applicant = await signup('Applicant');
  const viewer = await signup('Viewer');
  const a = await readFile(new URL('../public/assets/photos/lamp.webp', import.meta.url));
  const b = await readFile(new URL('../public/assets/photos/chair.webp', import.meta.url));
  const photos = [a, b].map((data) => 'data:image/webp;base64,' + data.toString('base64'));
  const key = 'initial-photo-publish';
  const item = await publish(owner, key, { mode: 'gift', photos });
  assert.equal(item.gallery.length, 2);
  const [first, second] = item.gallery;
  let response = await send(first);
  assert.equal(response.headers.get('Content-Type'), 'image/webp');
  assert.equal(response.status, 200);
  assert.ok((await response.arrayBuffer()).byteLength > 100);
  response = await send('/api/listings', {
    method: 'POST',
    cookie: owner,
    key,
    body: { ...base, mode: 'gift', photos }
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).gallery, [first, second]);
  const path = '/api/listings/' + item.id;
  response = await send(path, { method: 'PUT', cookie: owner, body: { ...base, mode: 'gift' } });
  assert.deepEqual((await response.json()).gallery, [first, second]);
  response = await send(path, {
    method: 'PUT',
    cookie: owner,
    body: { ...base, mode: 'gift', photos: [second] }
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).gallery, [second]);
  assert.equal((await send(first)).status, 404);
  response = await send('/api/listings', {
    method: 'POST',
    cookie: owner,
    key: 'bad-photo-signature',
    body: { ...base, photos: ['data:image/webp;base64,QUJDRA=='] }
  });
  assert.equal(response.status, 422);
  response = await send('/api/listings', {
    method: 'POST',
    cookie: viewer,
    key: 'foreign-photo-borrow',
    body: { ...base, photos: [second] }
  });
  assert.equal(response.status, 422);
  response = await send(path + '/requests', {
    method: 'POST',
    cookie: applicant,
    body: { message: 'Можу забрати ввечері.' }
  });
  const request = /** @type {ListingRequest} */ (await response.json());
  response = await send('/api/requests/' + request.id + '/accept', {
    method: 'POST',
    cookie: owner,
    body: { handoff: 'Зустріч біля бібліотеки.' }
  });
  assert.equal(response.status, 200);
  assert.equal((await send(second, { cookie: viewer })).status, 404);
  assert.equal((await send(second, { cookie: applicant })).status, 200);
  assert.equal((await send(path, { cookie: applicant })).status, 200);
});

test('Offer validation, two-sided reservation, decline, cancellation and completion', async (t) => {
  const { send, signup, publish } = await fixture(t);
  const owner = await signup('Owner');
  const applicant = await signup('Applicant');
  const other = await signup('Other');
  const [item, second, offer] = await Promise.all([
    publish(owner, 'swap-listing-source'),
    publish(owner, 'swap-listing-second'),
    publish(applicant, 'swap-listing-offered')
  ]);
  /** @param {number} id */
  const path = (id) => '/api/listings/' + id;
  /** @param {number} id @param {string} cookie @param {number} [offered] */
  const submit = async (id, cookie, offered) =>
    send(path(id) + '/requests', {
      method: 'POST',
      cookie,
      body: {
        message: 'Пропоную обмін, зручно в суботу.',
        ...(offered ? { offeredListingId: offered } : {})
      }
    });
  assert.equal((await submit(item.id, other, offer.id)).status, 422);
  const winner = /** @type {ListingRequest} */ (await (await submit(item.id, applicant, offer.id)).json());
  const alternative = /** @type {ListingRequest} */ (await (await submit(item.id, other)).json());
  const competing = /** @type {ListingRequest} */ (
    await (await submit(second.id, applicant, offer.id)).json()
  );
  const declined = /** @type {ListingRequest} */ (await (await submit(second.id, other)).json());
  const accept = { method: 'POST', cookie: owner, body: { handoff: 'У суботу біля бібліотеки.' } };
  /** @param {number} id @param {string} [action] */
  const requestPath = (id, action) => '/api/requests/' + id + (action ? '/' + action : '');
  const revised = await send(requestPath(winner.id), {
    method: 'PUT',
    cookie: applicant,
    body: { message: 'Пропоную обмін після шостої.', offeredListingId: offer.id }
  });
  assert.equal(revised.status, 200);
  assert.equal(
    (
      await send(requestPath(winner.id, 'accept'), {
        ...accept,
        body: { ...accept.body, expectedRevision: winner.revision }
      })
    ).status,
    409
  );
  assert.equal(
    (await send(requestPath(declined.id, 'decline'), { method: 'POST', cookie: other })).status,
    404
  );
  assert.equal(
    (await send(requestPath(declined.id, 'decline'), { method: 'POST', cookie: owner })).status,
    200
  );
  assert.equal(
    (
      await send(requestPath(declined.id), {
        method: 'PUT',
        cookie: other,
        body: { message: 'Повтор після відмови' }
      })
    ).status,
    409
  );
  const updated = /** @type {ListingRequest} */ (await revised.json());
  const acceptUpdated = { ...accept, body: { ...accept.body, expectedRevision: updated.revision } };
  const results = await Promise.all([
    send(requestPath(winner.id, 'accept'), acceptUpdated),
    send(requestPath(competing.id, 'accept'), accept)
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const [selected, unselected] = results[0].status === 200 ? [winner, competing] : [competing, winner];
  assert.equal(
    (await send(requestPath(selected.id, 'accept'), selected.id === winner.id ? acceptUpdated : accept))
      .status,
    200
  );
  assert.equal((await send(path(offer.id))).status, 404);
  assert.equal((await send(path(offer.id), { cookie: owner })).status, 200);
  assert.equal(
    (await send(requestPath(selected.id, 'cancel'), { method: 'POST', cookie: other })).status,
    404
  );
  assert.equal(
    (await send(requestPath(selected.id, 'cancel'), { method: 'POST', cookie: applicant })).status,
    200
  );
  assert.equal(
    (await send(requestPath(selected.id, 'cancel'), { method: 'POST', cookie: applicant })).status,
    200
  );
  assert.equal((await send(path(offer.id))).status, 200);
  assert.equal((await send(path(item.id))).status, 200);
  const reopened = await send(requestPath(alternative.id), {
    method: 'PUT',
    cookie: other,
    body: { message: 'Річ ще потрібна.' }
  });
  assert.equal(reopened.status, 200);
  assert.equal((await reopened.json()).status, 'pending');
  assert.equal(
    (
      await send(requestPath(unselected.id), {
        method: 'PUT',
        cookie: applicant,
        body: { message: 'Пропозиція дійсна.', offeredListingId: offer.id }
      })
    ).status,
    200
  );
  assert.equal((await send(requestPath(unselected.id, 'accept'), accept)).status, 200);
  assert.equal((await send(path(offer.id) + '/complete', { method: 'POST', cookie: applicant })).status, 200);
  assert.equal(
    (await (await send(path(unselected.listingId), { cookie: owner })).json()).status,
    'completed'
  );
  assert.equal(
    (await send(requestPath(unselected.id, 'cancel'), { method: 'POST', cookie: applicant })).status,
    409
  );
});

test('Favorites are account-scoped and compose with catalog filters', async (t) => {
  const { send, signup, publish } = await fixture(t);
  const owner = await signup('Owner');
  const user = await signup('Reader');
  const item = await publish(owner, 'one-item-to-favorite');
  const other = await publish(owner, 'different-condition', { condition: 'fair' });
  const favorite = '/api/me/favorites/' + item.id;
  assert.equal((await send(favorite, { method: 'PUT' })).status, 401);
  assert.equal((await send(favorite, { method: 'PUT', cookie: user })).status, 204);
  assert.equal((await send(favorite, { method: 'PUT', cookie: user })).status, 204);
  const mine = await (await send('/api/me/favorites', { cookie: user })).json();
  assert.deepEqual(
    mine.items.map((/** @type {Listing} */ row) => [row.id, row.saved]),
    [[item.id, true]]
  );
  assert.deepEqual((await (await send('/api/me/favorites', { cookie: owner })).json()).items, []);
  const fair = await (
    await send('/api/listings?city=' + encodeURIComponent('Київ') + '&condition=fair', { cookie: user })
  ).json();
  assert.deepEqual(
    fair.items.map((/** @type {Listing} */ row) => [row.id, row.saved]),
    [[other.id, false]]
  );
  assert.equal((await send(favorite, { method: 'DELETE', cookie: user })).status, 204);
  assert.equal((await send(favorite, { method: 'DELETE', cookie: user })).status, 204);
  assert.deepEqual((await (await send('/api/me/favorites', { cookie: user })).json()).items, []);
});
