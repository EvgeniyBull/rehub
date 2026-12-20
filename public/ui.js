/** @import { components } from './api-types.d.ts' */
/** @typedef {components['schemas']['User']} User */
/** @typedef {{root:HTMLElement,user:User|null,signedIn:(user:User|null)=>void,go:(path:string,note?:string)=>void,notice:string}} View */

/** @param {unknown} value */
export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (match) => {
    const glyphs = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return glyphs[/** @type {keyof typeof glyphs} */ (match)];
  });

/** @template {Element} T @param {HTMLElement|Document} root @param {string} selector @param {{new(...args:never[]):T}} type */
export function element(root, selector, type) {
  const node = root.querySelector(selector);
  if (!(node instanceof type)) throw new Error('Missing interface element ' + selector);
  return node;
}

/** @param {unknown} error */
export const errorText = (error) =>
  error instanceof Error && error.name !== 'TypeError'
    ? error.message
    : 'Перевірте з’єднання та спробуйте ще раз.';

/** @param {string} text */
export const errorBox = (text) => '<p class="state error" role="alert">' + esc(text) + '</p>';
/** @param {string} text */
export const emptyBox = (text) => '<p class="state" role="status">' + esc(text) + '</p>';
/** @param {string} text */
export const noticeBox = (text) => (text ? '<p class="notice" role="status">' + esc(text) + '</p>' : '');
export const loading = '<p class="state" role="status">Завантажуємо…</p>';
/** @param {string} text */
export const heading = (text) => '<h1>' + esc(text) + '</h1>';

/** @param {string} category */
function icon(category) {
  switch (category) {
    case 'books':
      return '▤';
    case 'clothing':
      return '◇';
    case 'electronics':
      return '⌁';
    case 'children':
      return '✳';
    case 'hobbies':
      return '♧';
    default:
      return '⌂';
  }
}

/** @param {components['schemas']['ListingSummary']} item @param {boolean} detail @param {boolean} [eager] */
export function image(item, detail, eager = false) {
  const raster = item.photo && /^\/(?:assets\/photos\/[a-z]+|media\/[a-f0-9-]{36})\.webp$/.test(item.photo);
  const style = detail ? 'detail-media' : 'card-image';
  return raster
    ? `<img class="${style}" src="${esc(item.photo)}" alt="${esc(item.title)}"
      width="480" height="480" loading="${detail || eager ? 'eager' : 'lazy'}">`
    : `<div class="${style} media-placeholder" aria-hidden="true">${icon(item.categoryId)}</div>`;
}

/** @param {string} mode */
export const badge = (mode) =>
  mode === 'gift' ? '<span class="badge">Віддам</span>' : '<span class="badge swap">Обміняю</span>';

/** @param {string} val */
export function statusName(val) {
  const labels = {
    open: 'Доступна',
    reserved: 'Зарезервована',
    completed: 'Передана',
    archived: 'Знята',
    pending: 'Очікує рішення',
    accepted: 'Підтверджено',
    closed: 'Закрито',
    withdrawn: 'Відкликано'
  };
  return labels[/** @type {keyof typeof labels} */ (val)] ?? val;
}

/** @param {string} val */
export function conditionName(val) {
  return val === 'excellent' ? 'Відмінний' : val === 'good' ? 'Добрий' : 'Зі слідами використання';
}

/** @param {HTMLFormElement} form @param {() => Promise<unknown>} work */
export async function submit(form, work) {
  const button = element(form, 'button[type=submit]', HTMLButtonElement);
  const error = element(form, '[data-form-error], [role=alert]:not(#photo-error)', HTMLParagraphElement);
  if (button.disabled) return;
  button.disabled = true;
  error.hidden = true;
  try {
    await work();
  } catch (cause) {
    error.textContent = errorText(cause);
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
}

/** @param {string} label @param {string} name @param {string} value @param {components['schemas']['Lookup'][]} options @param {string} [first] */
export function select(label, name, value, options, first) {
  const rows = options.map(
    (item) =>
      `<option value="${esc(item.id)}"${item.id === value ? ' selected' : ''}>${esc(item.label)}</option>`
  );
  return `<label class="field">${esc(label)}<select name="${name}">${first ? `<option value="">${esc(first)}</option>` : ''}${rows.join('')}</select></label>`;
}
