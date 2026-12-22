/** @import { components } from './api-types.d.ts' */
/** @typedef {components['schemas']} Schemas */

export class ApiError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {string} url @param {RequestInit} [options]
 */
async function read(url, options) {
  const response = await fetch('/api' + url, options);
  if (!response.ok) {
    const problem = /** @type {Schemas['Problem']} */ (await response.json().catch(() => ({})));
    throw new ApiError(response.status, problem.detail || 'Наразі сервіс недоступний. Спробуйте ще раз.');
  }
  return response.status === 204 ? null : response.json();
}

/** @param {string} method @param {object} [body] @param {string} [key] @returns {RequestInit} */
function write(method, body, key) {
  return {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {})
    }
  };
}

/** @param {string} endpoint @param {URLSearchParams} query */
const filtered = (endpoint, query) => endpoint + '?' + query.toString();

/** @type {Promise<Schemas['Metadata']>|undefined} */
let metadata;
export const api = {
  /** @returns {Promise<Schemas['Metadata']>} */
  meta(refresh = false) {
    if (refresh) metadata = undefined;
    metadata ??= read('/meta');
    const pending = metadata;
    pending.catch(() => {
      if (metadata === pending) metadata = undefined;
    });
    return pending;
  },
  /** @returns {Promise<Schemas['Session']>} */
  session: () => read('/session'),
  /** @param {Schemas['RegisterInput']} form @returns {Promise<Schemas['Session']>} */
  register: (form) => read('/auth/register', write('POST', form)),
  /** @param {Schemas['LoginInput']} form @returns {Promise<Schemas['Session']>} */
  login: (form) => read('/auth/login', write('POST', form)),
  logout: () => read('/auth/logout', write('POST')),
  /** @param {URLSearchParams} query @returns {Promise<Schemas['ListingPage']>} */
  listings: (query) => read(filtered('/listings', query)),
  /** @param {URLSearchParams} query @returns {Promise<Schemas['ListingPage']>} */
  myListings: (query) => read(filtered('/me/listings', query)),
  /** @param {URLSearchParams} query @returns {Promise<Schemas['ListingPage']>} */
  favorites: (query) => read(filtered('/me/favorites', query)),
  /** @param {number} id @param {boolean} saved */
  setFavorite: (id, saved) => read('/me/favorites/' + id, write(saved ? 'PUT' : 'DELETE')),
  /** @param {number} id @returns {Promise<Schemas['Listing']>} */
  listing: (id) => read('/listings/' + id),
  /** @param {Schemas['ListingInput']} form @param {string} key @returns {Promise<Schemas['Listing']>} */
  create: (form, key) => read('/listings', write('POST', form, key)),
  /** @param {number} id @param {Schemas['ListingInput']} form @returns {Promise<Schemas['Listing']>} */
  update: (id, form) => read('/listings/' + id, write('PUT', form)),
  /** @param {number} id */
  archive: (id) => read('/listings/' + id, write('DELETE')),
  /** @param {number} id */
  complete: (id) => read('/listings/' + id + '/complete', write('POST')),
  /** @param {number} id @param {Schemas['RequestInput']} form */
  send: (id, form) => read('/listings/' + id + '/requests', write('POST', form)),
  /** @param {URLSearchParams} query @returns {Promise<Schemas['RequestPage']>} */
  requests: (query) => read(filtered('/me/requests', query)),
  /** @param {number} id @param {Schemas['HandoffInput']} form @returns {Promise<Schemas['Request']>} */
  accept: (id, form) => read('/requests/' + id + '/accept', write('POST', form)),
  /** @param {number} id */
  withdraw: (id) => read('/requests/' + id + '/withdraw', write('POST')),
  /** @param {number} id @param {Schemas['RequestInput']} form */
  revise: (id, form) => read('/requests/' + id, write('PUT', form)),
  /** @param {number} id */
  decline: (id) => read('/requests/' + id + '/decline', write('POST')),
  /** @param {number} id */
  cancel: (id) => read('/requests/' + id + '/cancel', write('POST'))
};
