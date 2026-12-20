import { api } from './api.js';
import { account, auth } from './account.js';
import { catalog } from './catalog.js';
import { photoCredits } from './credits.js';
import { detail, editor } from './listing.js';
import { element, errorBox, errorText, heading } from './ui.js';

/** @import { View, User } from './ui.js' */
const root = element(document, '#main', HTMLElement);
const menu = element(document, '#menu-toggle', HTMLButtonElement);
const nav = element(document, '#top-nav', HTMLElement);
const accountLink = element(nav, '#account-link', HTMLAnchorElement);

/** @type {User|null} */
let user = null;
let notice = '';

/** @param {User|null} value */
function signedIn(value) {
  user = value;
  accountLink.textContent = user ? 'Кабінет' : 'Увійти';
}

/** @param {string} path @param {string} [message] */
function go(path, message = '') {
  notice = message;
  if (location.hash === '#' + path) void render();
  else location.hash = path;
}

/** @param {boolean} open */
function showMenu(open) {
  nav.classList.toggle('is-open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => showMenu(!nav.classList.contains('is-open'));
nav.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    showMenu(false);
    menu.focus();
  }
});
document.querySelector('.skip')?.addEventListener('click', (event) => {
  event.preventDefault();
  root.focus();
});

async function render() {
  const hash = location.hash.slice(1) || '/';
  const [path, query] = hash.split('?');
  const route = path.split('/').filter(Boolean);
  const [page, detailId] = route;
  const after = new URLSearchParams(query).get('after') ?? undefined;
  showMenu(false);
  for (const node of nav.querySelectorAll('a[data-nav]')) {
    if (node.getAttribute('data-nav') === '/' + (page ?? '')) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  }
  /** @type {View} */
  const view = { root, user, signedIn, go, notice };
  notice = '';
  document.title = 'Rehub — обмін і дарування речей';
  if (path !== '/') {
    root.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  if (path === '/') await catalog(view, new URLSearchParams(query));
  else if (path === '/credits') root.innerHTML = photoCredits();
  else if (path === '/guide') {
    root.innerHTML = `<section class="screen"><a class="back" href="#/">← До каталогу</a>
      ${heading('Як це працює')}
      <div class="guide">
        <article class="panel"><h2>Знайдіть або додайте річ</h2><p>Шукайте за назвою, містом або категорією. Для власної речі виберіть дарування чи обмін.</p></article>
        <article class="panel"><h2>Подайте заявку</h2><p>Напишіть власнику. Для обміну можна вибрати власну річ із каталогу або описати пропозицію.</p></article>
        <article class="panel"><h2>Підтвердьте вибір</h2><p>Власник обирає одну заявку і залишає домовленість, яку бачить тільки обраний отримувач.</p></article>
        <article class="panel"><h2>Передайте річ</h2><p>Після зустрічі позначте передачу в кабінеті. Якщо плани змінилися, скасуйте домовленість і речі знову з’являться в каталозі.</p></article>
      </div><a class="button" href="#/">Переглянути каталог</a></section>`;
  } else if (path === '/login' || path === '/register') auth(view, path === '/register', after);
  else if (detailId && /^\d+$/.test(detailId) && route.length === 2 && page === 'item') {
    await detail(view, Number(detailId));
  } else if (path === '/new' || /^\/edit\/\d+$/.test(path)) {
    if (!user) auth(view, false, path);
    else await editor(view, path === '/new' ? undefined : Number(detailId));
  } else if (/^\/account(?:\/(incoming|outgoing|saved))?$/.test(path)) {
    if (!user) auth(view, false, path);
    else await account(view, detailId ?? '');
  } else root.innerHTML = heading('Сторінку не знайдено') + '<a class="back" href="#/">← До каталогу</a>';
}

window.addEventListener('hashchange', () => {
  void render();
});
try {
  signedIn((await api.session()).user);
} catch (error) {
  root.innerHTML = errorBox(errorText(error));
}
await render();
