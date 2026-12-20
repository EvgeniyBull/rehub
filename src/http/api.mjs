import spec from '../../openapi.json' with { type: 'json' };
import { login, logout, register, sessionUser } from '../auth/service.mjs';
import { invalid, notFound, Problem, unauthenticated } from '../domain/errors.mjs';
import { canViewListing, getListing, listListings, metadata } from '../listings/repository.mjs';
import {
  archiveListing,
  checkEdit,
  completeListing,
  createListing,
  editListing
} from '../listings/service.mjs';
import { preparePhotos, readPhoto } from '../listings/photos.mjs';
import { addFavorite, removeFavorite } from '../listings/favorites.mjs';
import { listRequests } from '../requests/repository.mjs';
import {
  acceptRequest,
  closeRequest,
  reviseRequest,
  submitRequest,
  withdrawRequest
} from '../requests/service.mjs';
import { normalize, readJson, validateObject, validateParameter } from './validation.mjs';

/** @import { IncomingMessage, ServerResponse } from 'node:http' */
/** @import { DatabaseSync } from 'node:sqlite' */
/** @import { components } from '../../public/api-types.d.ts' */
/** @typedef {import('./validation.mjs').Schema} Schema */
/** @typedef {{name:string,in:string,required?:boolean,schema:Schema}} Parameter */
/** @typedef {{operationId:string,security?:unknown[],parameters?:Parameter[],requestBody?:{content:{'application/json':{schema:{$ref:string}}}}}} Operation */
/** @typedef {{type:string,properties:Record<string,Schema>,required?:string[]}} ObjectSchema */
/** @typedef {{id:number,email:string,name:string}} User */
/** @typedef {{db:DatabaseSync,user:User|null,token:string|undefined,values:Record<string,string|number>,input:Record<string,unknown>,res:ServerResponse,secure:boolean}} Context */
/** @typedef {{status:number,data?:unknown}} Result */

/** @param {ServerResponse} res @param {string} token @param {boolean} secure */
function setSession(res, token, secure) {
  const age = token ? 604800 : 0;
  res.setHeader(
    'Set-Cookie',
    `rehub_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`
  );
}

/** @param {Context} ctx */
function owner(ctx) {
  if (!ctx.user) throw unauthenticated();
  return ctx.user.id;
}

/** @param {Context} ctx */
function requestId(ctx) {
  return Number(ctx.values.requestId);
}

/** @param {Context} ctx */
function listingId(ctx) {
  return Number(ctx.values.listingId);
}

/** @type {Record<string,(ctx:Context)=>Result|Promise<Result>>} */
const actions = {
  health: ({ db }) => ({ status: 200, data: { ok: db.prepare('SELECT 1').get() !== undefined } }),
  metadata: ({ db }) => ({ status: 200, data: metadata(db) }),
  session: ({ user }) => ({ status: 200, data: { user } }),
  register: async ({ db, input, res, secure }) => {
    const session = await register(db, /** @type {components['schemas']['RegisterInput']} */ (input));
    setSession(res, session.token, secure);
    return { status: 201, data: { user: session.user } };
  },
  login: async ({ db, input, res, secure }) => {
    const session = await login(db, /** @type {components['schemas']['LoginInput']} */ (input));
    setSession(res, session.token, secure);
    return { status: 200, data: { user: session.user } };
  },
  logout: ({ db, token, res, secure }) => {
    logout(db, token);
    setSession(res, '', secure);
    return { status: 204 };
  },
  listings: ({ db, values, user }) => ({
    status: 200,
    data: listListings(db, { ...values, viewerId: user?.id, limit: Number(values.limit ?? 12) })
  }),
  myListings: (ctx) => ({
    status: 200,
    data: listListings(ctx.db, {
      ...ctx.values,
      limit: Number(ctx.values.limit ?? 12),
      ownerId: owner(ctx),
      viewerId: owner(ctx)
    })
  }),
  favorites: (ctx) => ({
    status: 200,
    data: listListings(ctx.db, {
      ...ctx.values,
      limit: Number(ctx.values.limit ?? 12),
      viewerId: owner(ctx),
      onlySaved: true
    })
  }),
  addFavorite: (ctx) => {
    addFavorite(ctx.db, owner(ctx), listingId(ctx));
    return { status: 204 };
  },
  removeFavorite: (ctx) => {
    removeFavorite(ctx.db, owner(ctx), listingId(ctx));
    return { status: 204 };
  },
  listingPhoto: (ctx) => ({
    status: 200,
    data: readPhoto(ctx.db, '/media/' + String(ctx.values.photoId) + '.webp', ctx.user?.id)
  }),
  listing: (ctx) => {
    const id = listingId(ctx);
    if (!canViewListing(ctx.db, id, ctx.user?.id)) {
      throw notFound();
    }
    return { status: 200, data: getListing(ctx.db, id, ctx.user?.id) };
  },
  createListing: async (ctx) => {
    const input = /** @type {components['schemas']['ListingInput']} */ (ctx.input);
    const photos = await preparePhotos(ctx.db, undefined, input.photos);
    const result = createListing(ctx.db, owner(ctx), input, String(ctx.values['Idempotency-Key']), photos);
    if (result.created) ctx.res.setHeader('Location', '/api/listings/' + result.item?.id);
    return { status: result.created ? 201 : 200, data: result.item };
  },
  editListing: async (ctx) => {
    const input = /** @type {components['schemas']['ListingInput']} */ (ctx.input);
    const id = listingId(ctx);
    checkEdit(ctx.db, owner(ctx), id);
    const photos = await preparePhotos(ctx.db, id, input.photos);
    return { status: 200, data: editListing(ctx.db, owner(ctx), id, input, photos) };
  },
  archiveListing: (ctx) => {
    archiveListing(ctx.db, owner(ctx), listingId(ctx));
    return { status: 204 };
  },
  completeListing: (ctx) => ({
    status: 200,
    data: completeListing(ctx.db, owner(ctx), listingId(ctx))
  }),
  submitRequest: (ctx) => {
    const input = /** @type {components['schemas']['RequestInput']} */ (ctx.input);
    const result = submitRequest(ctx.db, owner(ctx), listingId(ctx), input.message, input.offeredListingId);
    return { status: result.created ? 201 : 200, data: result.item };
  },
  requests: (ctx) => ({
    status: 200,
    data: listRequests(ctx.db, owner(ctx), {
      direction: String(ctx.values.direction),
      before: /** @type {number|undefined} */ (ctx.values.before),
      limit: Number(ctx.values.limit ?? 12)
    })
  }),
  acceptRequest: (ctx) => ({
    status: 200,
    data: acceptRequest(
      ctx.db,
      owner(ctx),
      requestId(ctx),
      String(ctx.input.handoff),
      typeof ctx.input.expectedRevision === 'number' ? ctx.input.expectedRevision : undefined
    )
  }),
  withdrawRequest: (ctx) => ({
    status: 200,
    data: withdrawRequest(ctx.db, owner(ctx), requestId(ctx))
  }),
  reviseRequest: (ctx) => {
    const input = /** @type {components['schemas']['RequestInput']} */ (ctx.input);
    return {
      status: 200,
      data: reviseRequest(ctx.db, owner(ctx), requestId(ctx), input.message, input.offeredListingId)
    };
  },
  declineRequest: (ctx) => ({
    status: 200,
    data: closeRequest(ctx.db, owner(ctx), requestId(ctx), 'decline')
  }),
  cancelRequest: (ctx) => ({ status: 200, data: closeRequest(ctx.db, owner(ctx), requestId(ctx), 'cancel') })
};

const routes = Object.entries(spec.paths).map(([path, handlers]) => ({
  match: new RegExp('^' + path.replaceAll('.', '\\.').replaceAll(/\{(\w+)\}/g, '(?<$1>[^/]+)') + '$'),
  handlers: /** @type {Record<string,Operation>} */ (/** @type {unknown} */ (handlers))
}));

/** @param {IncomingMessage} req @param {URL} url @param {Record<string,string>} path @param {Parameter[]} params */
function parameterValues(req, url, path, params) {
  /** @type {Record<string,string|number>} */
  const values = {};
  for (const name of url.searchParams.keys()) {
    if (
      !params.some((entry) => entry.in === 'query' && entry.name === name) ||
      url.searchParams.getAll(name).length !== 1
    )
      throw invalid('Невідомий або повторений параметр.');
  }
  for (const entry of params) {
    const { name, schema } = entry;
    const raw =
      entry.in === 'header'
        ? req.headers[name.toLowerCase()]
        : entry.in === 'query'
          ? url.searchParams.get(name)
          : path[name];
    if (raw == null && !entry.required) continue;
    const value =
      typeof raw === 'string' && schema.type === 'integer' && /^\d+$/.test(raw) ? Number(raw) : raw;
    validateParameter(value, schema, name);
    values[name] = /** @type {string|number} */ (value);
  }
  return values;
}

/**
 * @param {DatabaseSync} db @param {{secure:boolean,origin:string|undefined}} config
 */
export function apiHandler(db, config) {
  /** @type {Map<string,{count:number,expires:number}>} */
  const authAttempts = new Map();
  /** @param {string} ip */
  function checkAuthLimit(ip) {
    const now = Date.now();
    for (const [key, entry] of authAttempts) if (entry.expires <= now) authAttempts.delete(key);
    const entry = authAttempts.get(ip) ?? { count: 0, expires: now + 60_000 };
    if (entry.count >= 10 || (authAttempts.size >= 2500 && !authAttempts.has(ip))) {
      throw new Problem(429, 'rate-limited', 'Забагато спроб. Зачекайте хвилину.');
    }
    entry.count++;
    authAttempts.set(ip, entry);
  }

  return async (
    /** @type {IncomingMessage} */ req,
    /** @type {ServerResponse} */ res,
    /** @type {URL} */ url
  ) => {
    const route = routes.find((candidate) => candidate.match.test(url.pathname));
    if (!route) throw notFound();
    const method = (req.method ?? '').toLowerCase();
    const operation = route.handlers[method];
    if (!operation) {
      res.setHeader(
        'Allow',
        Object.keys(route.handlers)
          .map((key) => key.toUpperCase())
          .join(', ')
      );
      throw new Problem(405, 'method-not-allowed', 'Цей метод недоступний.');
    }
    if (
      method !== 'get' &&
      (req.headers['sec-fetch-site'] === 'cross-site' ||
        (req.headers.origin && req.headers.origin !== (config.origin ?? url.origin)))
    ) {
      throw new Problem(403, 'origin-denied', 'Джерело запиту не дозволене.');
    }
    const token = /(?:^|;\s*)rehub_session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    const user = sessionUser(db, token);
    if (operation.security?.length && !user) throw unauthenticated();
    const values = parameterValues(
      req,
      url,
      route.match.exec(url.pathname)?.groups ?? {},
      operation.parameters ?? []
    );
    if (operation.operationId === 'register' || operation.operationId === 'login') {
      checkAuthLimit(req.socket.remoteAddress ?? 'local');
    }

    /** @type {Record<string,unknown>} */
    let input = {};
    if (operation.requestBody) {
      const ref = operation.requestBody.content['application/json'].schema.$ref.split('/').at(-1) ?? '';
      const schemas = /** @type {Record<string,ObjectSchema>} */ (
        /** @type {unknown} */ (spec.components.schemas)
      );
      input = validateObject(
        normalize(await readJson(req, ref === 'ListingInput' ? 8_100_000 : undefined)),
        schemas[ref]
      );
    }
    const result = await actions[operation.operationId]({
      db,
      user,
      token,
      input,
      values,
      res,
      secure: config.secure
    });
    return result;
  };
}
