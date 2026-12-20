import { api } from './api.js';
import { offerChoices, requestFields } from './offers.js';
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
const confirmations = new Map([
  ['archive', 'Зняти оголошення й закрити активні заявки?'],
  ['withdraw', 'Відкликати цю заявку?'],
  ['decline', 'Відхилити цю заявку?'],
  ['cancel', 'Скасувати домовленість і повернути речі до каталогу?']
]);

/** @param {View} view @param {boolean} registering @param {string} [after] */
export function auth({ root, signedIn, go }, registering, after = '/account') {
  const safe = /^\/(new|account(?:\/(incoming|outgoing|saved))?|(?:item|edit)\/\d+)$/.test(after)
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
  const retry =
    !incoming &&
    ['withdrawn', 'closed'].includes(item.status) &&
    item.listingStatus === 'open' &&
    !['declined', 'canceled'].includes(item.resolution ?? '');
  const canEdit = !incoming && (item.status === 'pending' || retry);
  const reason = {
    reserved: 'Іншу заявку підтверджено або річ уже зарезервовано.',
    declined: 'Власник відхилив заявку.',
    canceled: 'Учасник скасував домовленість.',
    archive: 'Оголошення знято з публікації.'
  };
  return `<article class="panel" data-id="${item.id}" data-revision="${item.revision}">
    <div class="row"><h3>${
      item.listingStatus === 'open' || item.status === 'accepted'
        ? `<a href="#/item/${item.listingId}">${esc(item.listingTitle)}</a>`
        : esc(item.listingTitle)
    }</h3><span class="badge">${statusName(item.status)}</span></div>
    <p class="muted">${incoming ? 'Заявник' : 'Власник'} · ${esc(incoming ? item.requesterName : item.ownerName)}</p>
    ${
      item.offeredListingId
        ? `<p class="muted">Річ для обміну · ${
            item.offeredVisible
              ? `<a href="#/item/${item.offeredListingId}">${esc(item.offeredTitle)}</a>`
              : esc(item.offeredTitle)
          }</p>`
        : ''
    }
    <p class="request-text">${esc(item.message)}</p>
    ${item.resolution ? `<p class="muted">${reason[item.resolution]}</p>` : ''}
    ${item.handoff ? `<p class="request-note"><strong>Домовленість про передачу</strong><br>${esc(item.handoff)}</p>` : ''}
    ${
      incoming && item.status === 'pending'
        ? `<details><summary>Підтвердити заявку</summary>
      <form class="form" data-accept>
      <label class="field">Домовленість про передачу<textarea name="handoff" rows="3" minlength="8" maxlength="600" required></textarea></label>
      <p class="muted">Цей текст побачить обраний отримувач. ${item.offeredListingId ? 'Резервуються обидві речі.' : 'Решту активних заявок буде закрито.'}</p>
      <p class="inline-error" role="alert" hidden></p><button type="submit">Підтвердити вибір</button></form></details>
      <div><button class="danger" data-action="decline" type="button">Відхилити заявку</button></div>`
        : ''
    }
    ${!incoming && item.status === 'pending' ? '<div><button class="danger" data-action="withdraw" type="button">Відкликати заявку</button></div>' : ''}
    ${
      canEdit
        ? `<details data-revise><summary>${retry ? 'Подати повторно' : 'Змінити заявку'}</summary>
      <form class="form" data-edit-request>
      <label class="field">Повідомлення<textarea name="message" rows="3" minlength="5" maxlength="600" required>${esc(item.message)}</textarea></label>
      ${item.mode === 'swap' ? `<div data-offer="${item.offeredListingId ?? ''}"></div>` : ''}
      <p class="inline-error" role="alert" hidden></p><button type="submit">${retry ? 'Надіслати повторно' : 'Оновити заявку'}</button>
      </form></details>`
        : ''
    }
    ${item.status === 'accepted' && item.listingStatus === 'reserved' ? '<div><button class="danger" data-action="cancel" type="button">Скасувати домовленість</button></div>' : ''}
    <p class="inline-error" role="alert" hidden></p></article>`;
}

/** @param {components['schemas']['ListingSummary']} item */
function favoriteRow(item) {
  return `<article class="panel" data-id="${item.id}">
    <h3><a href="#/item/${item.id}">${esc(item.title)}</a></h3>
    <p class="muted">${esc(item.city)} · ${esc(item.categoryLabel)}</p>
    <div><button type="button" class="secondary" data-action="unsave">Прибрати з обраного</button></div>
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
    <div class="row"><nav class="tabs" aria-label="Розділи кабінету">
      ${link('', 'Мої речі')}${link('incoming', 'Вхідні заявки')}${link('outgoing', 'Мої заявки')}${link('saved', 'Обране')}
    </nav><button type="button" class="secondary" id="refresh-account">Оновити список</button></div>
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
  let revision = 0;

  /** @param {number|null} [before] @param {string} [message] */
  async function load(before = null, message = '') {
    const version = ++revision;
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
      } else if (tab === 'saved') {
        page = await api.favorites(query);
        nextRows = page.items.map(favoriteRow);
      } else {
        query.set('direction', tab);
        page = await api.requests(query);
        nextRows = page.items.map((item) => requestRow(item, tab === 'incoming'));
      }
      if (!result.isConnected || version !== revision) return;
      rows = rows.concat(nextRows);
      result.innerHTML =
        noticeBox(message) +
        (rows.length
          ? `<div class="stack">${rows.join('')}</div>${page.next ? '<button class="secondary pager" type="button">Показати ще</button>' : ''}`
          : emptyBox(
              tab === 'saved'
                ? 'В обраному поки немає доступних речей.'
                : tab
                  ? 'Заявок поки немає.'
                  : 'Ви ще не додали жодної речі.'
            ) + (tab ? '' : '<a class="button pager" href="#/new">Додати річ</a>'));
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
          const article = form.closest('article');
          const id = Number(article?.dataset.id);
          const expectedRevision = Number(article?.dataset.revision);
          void submit(form, async () => {
            const accepted = await api.accept(id, {
              handoff: String(new FormData(form).get('handoff')),
              expectedRevision
            });
            await load(
              null,
              accepted.offeredListingId
                ? 'Обидві речі зарезервовано. Інші пов’язані заявки закрито.'
                : 'Заявку підтверджено. Інші активні заявки на цю річ закрито.'
            );
          });
        };
      }
      for (const details of result.querySelectorAll('details[data-revise]')) {
        if (!(details instanceof HTMLDetailsElement)) continue;
        const form = element(details, 'form', HTMLFormElement);
        const offer = form.querySelector('[data-offer]');
        details.ontoggle = () => {
          if (!details.open || !(offer instanceof HTMLElement) || offer.hasChildNodes()) return;
          offer.setAttribute('aria-busy', 'true');
          offer.textContent = 'Завантажуємо ваші речі…';
          void offerChoices(offer, Number(offer.dataset.offer) || null);
        };
        form.onsubmit = (event) => {
          event.preventDefault();
          const id = Number(form.closest('article')?.dataset.id);
          void submit(form, async () => {
            if (offer?.getAttribute('aria-busy') === 'true')
              throw new Error('Зачекайте, поки завантажаться ваші речі.');
            await api.revise(id, requestFields(form));
            await load(null, 'Заявку оновлено.');
          });
        };
      }
      for (const node of result.querySelectorAll('[data-action]')) {
        if (!(node instanceof HTMLButtonElement)) continue;
        node.onclick = async () => {
          const action = node.dataset.action ?? '';
          const article = node.closest('article');
          if (!article) return;
          const confirmation = confirmations.get(action);
          if (confirmation && !window.confirm(confirmation)) return;
          const id = Number(article.dataset.id);
          node.disabled = true;
          try {
            if (action === 'archive') await api.archive(id);
            if (action === 'complete') await api.complete(id);
            if (action === 'withdraw') await api.withdraw(id);
            if (action === 'decline') await api.decline(id);
            if (action === 'cancel') await api.cancel(id);
            if (action === 'unsave') await api.setFavorite(id, false);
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
      if (!result.isConnected || version !== revision) return;
      result.innerHTML =
        errorBox(errorText(error)) + '<button class="secondary pager" type="button">Повторити</button>';
      element(result, 'button', HTMLButtonElement).onclick = () => {
        void load();
      };
    }
  }
  element(root, '#refresh-account', HTMLButtonElement).onclick = () => {
    void load();
  };
  await load();
}
