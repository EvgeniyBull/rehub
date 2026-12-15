import { api } from './api.js';
import {
  element,
  emptyBox,
  errorBox,
  errorText,
  esc,
  heading,
  loading,
  noticeBox,
  statusName,
  submit
} from './ui.js';

/** @import { View } from './ui.js' */
/** @import { components } from './api-types.d.ts' */
const dangerActions = new Set(['archive', 'withdraw']);

/** @param {View} view @param {boolean} registering @param {string} [after] */
export function auth({ root, signedIn, go }, registering, after = '/account') {
  const safe = /^\/(new|account(?:\/(incoming|outgoing))?|(?:item|edit)\/\d+)$/.test(after)
    ? after
    : '/account';
  const toggle = registering ? 'login' : 'register';
  root.innerHTML = `<section class="screen">
    <a class="back" href="#/">← До каталогу</a>${heading(registering ? 'Створити акаунт' : 'Вхід до Rehub')}
    <form class="panel form" id="auth-form">
      ${registering ? '<label class="field">Ім’я<input name="name" autocomplete="name" minlength="2" maxlength="70" required></label>' : ''}
      <label class="field">Електронна пошта<input type="email" name="email" autocomplete="email" maxlength="180" required></label>
      <label class="field">Пароль<input type="password" name="password" autocomplete="${registering ? 'new-password' : 'current-password'}" minlength="${registering ? 10 : 1}" maxlength="120" required></label>
      ${registering ? '<p class="muted">Від 10 символів.</p>' : ''}
      <p class="inline-error" role="alert" hidden></p>
      <div class="form-actions"><button type="submit">${registering ? 'Зареєструватися' : 'Увійти'}</button>
      <a href="#/${toggle}?after=${encodeURIComponent(safe)}">${registering ? 'Маю акаунт' : 'Створити акаунт'}</a></div>
    </form>
  </section>`;
  const form = element(root, '#auth-form', HTMLFormElement);
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const body = { email: String(data.get('email')), password: String(data.get('password')) };
    void submit(form, async () => {
      const session = registering
        ? await api.register({ ...body, name: String(data.get('name')) })
        : await api.login(body);
      signedIn(session.user);
      go(safe, registering ? 'Акаунт створено.' : 'Ви увійшли.');
    });
  };
}

/** @param {components['schemas']['ListingSummary']} item */
function listingRow(item) {
  return `<article class="panel" data-id="${item.id}">
    <div class="row"><h3><a href="#/item/${item.id}">${esc(item.title)}</a></h3>
    <span class="badge">${statusName(item.status)}</span></div>
    <p class="muted">${esc(item.city)} · ${esc(item.categoryLabel)}</p>
    ${
      item.status === 'open'
        ? `<div class="form-actions"><a class="button secondary" href="#/edit/${item.id}">Редагувати</a>
      <button class="danger" data-action="archive" type="button">Зняти з публікації</button></div>`
        : ''
    }
    ${item.status === 'reserved' ? '<div><button type="button" data-action="complete">Позначити як передану</button></div>' : ''}
    <p class="inline-error" role="alert" hidden></p></article>`;
}

/** @param {components['schemas']['Request']} item @param {boolean} incoming */
function requestRow(item, incoming) {
  return `<article class="panel" data-id="${item.id}">
    <div class="row"><h3>${esc(item.listingTitle)}</h3><span class="badge">${statusName(item.status)}</span></div>
    <p class="muted">${incoming ? 'Заявник' : 'Власник'} · ${esc(incoming ? item.requesterName : item.ownerName)}</p>
    <p class="request-text">${esc(item.message)}</p>
    ${item.handoff ? `<p class="request-note"><strong>Домовленість про передачу</strong><br>${esc(item.handoff)}</p>` : ''}
    ${
      incoming && item.status === 'pending'
        ? `<details><summary>Підтвердити заявку</summary>
      <form class="form" data-accept>
      <label class="field">Домовленість про передачу<textarea name="handoff" rows="3" minlength="8" maxlength="600" required></textarea></label>
      <p class="muted">Цей текст побачить обраний отримувач. Решту активних заявок буде закрито.</p>
      <p class="inline-error" role="alert" hidden></p><button type="submit">Підтвердити вибір</button></form></details>`
        : ''
    }
    ${!incoming && item.status === 'pending' ? '<div><button class="danger" data-action="withdraw" type="button">Відкликати заявку</button></div>' : ''}
    <p class="inline-error" role="alert" hidden></p></article>`;
}

/** @param {View} view @param {string} tab */
export async function account({ root, user, signedIn, go, notice }, tab) {
  const link = (/** @type {string} */ path, /** @type {string} */ title) =>
    `<a class="button secondary" href="#/account${path ? '/' + path : ''}"${path === tab ? ' aria-current="page"' : ''}>${title}</a>`;
  root.innerHTML = `<section class="screen wide"><a class="back" href="#/">← До каталогу</a>
    <div class="row">${heading('Особистий кабінет')}<button id="logout" class="secondary" type="button">Вийти</button></div>
    <p class="muted">${esc(user?.name)}</p>
    ${noticeBox(notice)}
    <p class="inline-error" id="logout-error" role="alert" hidden></p>
    <nav class="tabs" aria-label="Розділи кабінету">
      ${link('', 'Мої речі')}${link('incoming', 'Вхідні заявки')}${link('outgoing', 'Мої заявки')}
    </nav>
    <div id="account-data">${loading}</div></section>`;
  const result = element(root, '#account-data', HTMLDivElement);
  const logout = element(root, '#logout', HTMLButtonElement);
  logout.onclick = async () => {
    logout.disabled = true;
    try {
      await api.logout();
      signedIn(null);
      go('/');
    } catch (error) {
      const box = element(root, '#logout-error', HTMLParagraphElement);
      box.textContent = errorText(error);
      box.hidden = false;
    } finally {
      logout.disabled = false;
    }
  };
  /** @type {string[]} */
  let rows = [];

  /** @param {number|null} [before] @param {string} [message] */
  async function load(before = null, message = '') {
    if (!before) {
      rows = [];
      result.innerHTML = loading;
    }
    const query = new URLSearchParams();
    if (before) query.set('before', String(before));
    try {
      let page;
      let nextRows;
      if (!tab) {
        page = await api.myListings(query);
        nextRows = page.items.map(listingRow);
      } else {
        query.set('direction', tab);
        page = await api.requests(query);
        nextRows = page.items.map((item) => requestRow(item, tab === 'incoming'));
      }
      if (!result.isConnected) return;
      rows = rows.concat(nextRows);
      result.innerHTML =
        noticeBox(message) +
        (rows.length
          ? `<div class="stack">${rows.join('')}</div>${page.next ? '<button class="secondary pager" type="button">Показати ще</button>' : ''}`
          : emptyBox(tab ? 'Заявок поки немає.' : 'Ви ще не додали жодної речі.') +
            (tab ? '' : '<a class="button pager" href="#/new">Додати річ</a>'));
      const more = result.querySelector('.pager[type=button]');
      if (more instanceof HTMLButtonElement)
        more.onclick = () => {
          more.disabled = true;
          void load(page.next);
        };
      for (const form of result.querySelectorAll('form[data-accept]')) {
        if (!(form instanceof HTMLFormElement)) continue;
        form.onsubmit = (event) => {
          event.preventDefault();
          const id = Number(form.closest('article')?.dataset.id);
          void submit(form, async () => {
            await api.accept(id, { handoff: String(new FormData(form).get('handoff')) });
            await load(null, 'Заявку підтверджено. Інші активні заявки на цю річ закрито.');
          });
        };
      }
      for (const node of result.querySelectorAll('[data-action]')) {
        if (!(node instanceof HTMLButtonElement)) continue;
        node.onclick = async () => {
          const action = node.dataset.action ?? '';
          const article = node.closest('article');
          if (!article) return;
          if (dangerActions.has(action) && !window.confirm('Підтвердити дію?')) return;
          const id = Number(article.dataset.id);
          node.disabled = true;
          try {
            if (action === 'archive') await api.archive(id);
            if (action === 'complete') await api.complete(id);
            if (action === 'withdraw') await api.withdraw(id);
            await load(null, 'Зміни збережено.');
          } catch (error) {
            const box = article.querySelector('p[role=alert]:last-child');
            if (box instanceof HTMLParagraphElement) {
              box.textContent = errorText(error);
              box.hidden = false;
            }
          } finally {
            node.disabled = false;
          }
        };
      }
    } catch (error) {
      if (!result.isConnected) return;
      result.innerHTML =
        errorBox(errorText(error)) + '<button class="secondary pager" type="button">Повторити</button>';
      element(result, 'button', HTMLButtonElement).onclick = () => {
        void load();
      };
    }
  }
  await load();
}
