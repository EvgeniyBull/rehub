import { ApiError, api } from './api.js';
import { bindFavorites, favoriteControl } from './favorites.js';
import { bindGallery, editGallery, galleryMarkup } from './gallery.js';
import { offerChoices, requestFields } from './offers.js';
import {
  badge,
  conditionName,
  element,
  emptyBox,
  errorBox,
  errorText,
  esc,
  heading,
  loading,
  noticeBox,
  select,
  statusName,
  submit
} from './ui.js';

/** @import { View } from './ui.js' */
/** @import { components } from './api-types.d.ts' */

/** @param {HTMLElement} place @param {unknown} error @param {() => void} tryAgain @param {string} [title] */
function showLoadFailure(place, error, tryAgain, title = '') {
  if (!place.isConnected) return;
  const header = title ? heading(title) : '';
  if (error instanceof ApiError && error.status === 404) {
    place.innerHTML = header + emptyBox('Оголошення недоступне.');
    return;
  }
  place.innerHTML =
    header + errorBox(errorText(error)) + '<button class="secondary pager" type="button">Повторити</button>';
  element(place, 'button', HTMLButtonElement).onclick = tryAgain;
}

/** @param {View} view @param {number} id */
export async function detail({ root, user, go, notice }, id) {
  root.innerHTML = `<section class="screen wide"><a class="back" href="#/">← До каталогу</a><div id="detail">${loading}</div></section>`;
  const place = element(root, '#detail', HTMLDivElement);
  try {
    const item = await api.listing(id);
    if (!place.isConnected) return;
    place.innerHTML = `${noticeBox(notice)}
      <div class="two-cols">
      <div>${galleryMarkup(item)}</div>
      <div class="detail-block">
        <div>${badge(item.mode)}${heading(item.title)}</div>
        ${item.status === 'open' ? `<div class="form-actions">${favoriteControl(item, !!user)}<p data-favorite-status role="status"></p></div>` : ''}
        <dl class="facts"><div><dt>Місто</dt><dd>${esc(item.city)}</dd></div>
          <div><dt>Стан</dt><dd>${conditionName(item.condition)}</dd></div>
          <div><dt>Доступність</dt><dd>${statusName(item.status)}</dd></div></dl>
        <p class="detail-description">${esc(item.description)}</p>
        <p class="muted">Власник · ${esc(item.ownerName)}</p>
        ${item.tags.length ? '<div class="tag-list">' + item.tags.map((tag) => '<span class="badge">' + esc(tag.label) + '</span>').join('') + '</div>' : ''}
        ${
          user?.id === item.ownerId
            ? `<div class="form-actions">${item.status === 'open' ? `<a href="#/edit/${id}" class="button">Редагувати</a>` : ''}
        <a href="#/account/incoming" class="button secondary">Вхідні заявки</a></div>`
            : ''
        }
        ${!user ? `<div><a class="button" href="#/login?after=/item/${id}">Увійти, щоб подати заявку</a></div>` : ''}
        ${
          user && user.id !== item.ownerId && item.status === 'open' && !item.myRequest
            ? `<form class="panel form" id="request">
          <label class="field">${item.mode === 'swap' ? 'Що пропонуєте в обмін?' : 'Повідомлення власнику'}
            <textarea name="message" rows="3" minlength="5" maxlength="600" required></textarea></label>
          ${item.mode === 'swap' ? '<div data-offer aria-busy="true" role="status">Завантажуємо ваші речі…</div>' : ''}
          <p class="inline-error" role="alert" hidden></p><button type="submit">Подати заявку</button></form>`
            : ''
        }
        ${item.myRequest ? `<div><a class="button secondary" href="#/account/outgoing">Моя заявка · ${statusName(item.myRequest.status)}</a></div>` : ''}
      </div></div>`;
    bindGallery(place, item);
    bindFavorites(place);
    const offer = place.querySelector('[data-offer]');
    if (offer instanceof HTMLElement) void offerChoices(offer);
    const form = place.querySelector('#request');
    if (form instanceof HTMLFormElement)
      form.onsubmit = (event) => {
        event.preventDefault();
        void submit(form, async () => {
          if (offer?.getAttribute('aria-busy') === 'true')
            throw new Error('Зачекайте, поки завантажаться ваші речі.');
          await api.send(id, requestFields(form));
          go('/account/outgoing', 'Заявку подано. Статус доступний у кабінеті.');
        });
      };
  } catch (error) {
    showLoadFailure(place, error, () => go('/item/' + id), 'Оголошення');
  }
}

/** @param {View} view @param {number} [id] */
export async function editor({ root, user, go }, id) {
  root.innerHTML = `<section class="screen"><a class="back" href="#/account">← Мої речі</a>
    ${heading(id ? 'Редагувати річ' : 'Додати річ')}<div id="editor">${loading}</div></section>`;
  const place = element(root, '#editor', HTMLDivElement);
  try {
    const [meta, item] = await Promise.all([api.meta(), id ? api.listing(id) : Promise.resolve(null)]);
    if (!place.isConnected) return;
    if (item && item.ownerId !== user?.id) throw new ApiError(404, 'Запитаний ресурс не знайдено.');
    place.innerHTML = `<form class="form panel" id="listing-form">
      <label class="field">Назва<input name="title" required minlength="3" maxlength="90" value="${esc(item?.title)}"></label>
      <label class="field">Опис<textarea name="description" rows="4" required minlength="12" maxlength="1200">${esc(item?.description)}</textarea></label>
      <label class="field">Місто<input name="city" required minlength="2" maxlength="60" value="${esc(item?.city)}"></label>
      <div class="two-cols">
      ${select('Категорія', 'categoryId', item?.categoryId ?? '', meta.categories)}
      ${select('Тип передачі', 'mode', item?.mode ?? 'gift', [
        { id: 'gift', label: 'Віддам' },
        { id: 'swap', label: 'Обміняю' }
      ])}
      </div>
      ${select('Стан речі', 'condition', item?.condition ?? 'good', [
        { id: 'excellent', label: 'Відмінний' },
        { id: 'good', label: 'Добрий' },
        { id: 'fair', label: 'Зі слідами використання' }
      ])}
      <fieldset class="fieldset"><legend>Фотографії речі</legend>
      <button id="pick-photos" class="secondary" type="button" aria-describedby="photo-help">Вибрати фото</button>
      <input id="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
      <p id="photo-help" class="muted">До 4 фото. JPEG, PNG або WebP до 10 МБ. Перше фото стане обкладинкою.</p>
      <p id="photo-error" class="inline-error" role="alert" hidden></p>
      <div class="photo-previews" id="photo-previews"></div></fieldset>
      <fieldset class="fieldset"><legend>Мітки</legend><div class="checks">${meta.tags
        .map(
          (tag) =>
            `<label><input name="tags" type="checkbox" value="${esc(tag.id)}"${item?.tags.some((value) => value.id === tag.id) ? ' checked' : ''}> ${esc(tag.label)}</label>`
        )
        .join('')}</div></fieldset>
      <p class="inline-error" data-form-error role="alert" hidden></p>
      <button type="submit">${id ? 'Зберегти зміни' : 'Опублікувати'}</button>
      </form>`;
    const form = element(place, '#listing-form', HTMLFormElement);
    const getPhotos = editGallery(form, item?.gallery ?? []);
    let key = '';
    let previous = '';
    form.onsubmit = (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const fields = /** @type {components['schemas']['ListingInput']} */ (
        /** @type {unknown} */ ({
          title: String(data.get('title')),
          description: String(data.get('description')),
          city: String(data.get('city')),
          categoryId: String(data.get('categoryId')),
          mode: String(data.get('mode')),
          condition: String(data.get('condition')),
          tags: data.getAll('tags').map(String),
          photos: getPhotos()
        })
      );
      const serialized = JSON.stringify(fields);
      if (serialized !== previous) {
        key = crypto.randomUUID();
        previous = serialized;
      }
      void submit(form, async () => {
        const saved = id ? await api.update(id, fields) : await api.create(fields, key);
        go('/item/' + saved.id, id ? 'Зміни збережено.' : 'Річ опубліковано.');
      });
    };
  } catch (error) {
    showLoadFailure(place, error, () => go(id ? '/edit/' + id : '/new'));
  }
}
