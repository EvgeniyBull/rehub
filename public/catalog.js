import { api } from './api.js';
import { badge, element, emptyBox, errorBox, errorText, esc, image, loading, select } from './ui.js';

/** @import { View } from './ui.js' */
/** @import { components } from './api-types.d.ts' */
const filters = { q: '', mode: '', city: '', category: '', tag: '' };
/** @param {components['schemas']['ListingSummary']} item @param {number} index */
function card(item, index) {
  return `<article class="listing-card">${image(item, false, index < 3)}${badge(item.mode)}
    <div class="card-copy"><small>${esc(item.categoryLabel)}</small>
      <h3><a href="#/item/${item.id}">${esc(item.title)}</a></h3>
      <p class="muted">${esc(item.city)}</p></div></article>`;
}

/** @param {View} view */
export async function catalog({ root }) {
  root.innerHTML = `<section class="hero" aria-labelledby="welcome">
    <div class="hero-copy">
      <p class="eyebrow">Обмін і дарування поруч</p>
      <h1 id="welcome">Друге життя<br><em>хороших речей</em></h1>
      <p>Знайдіть потрібне у своєму місті або передайте річ, якою більше не користуєтеся.</p>
      <div class="hero-actions"><button id="browse" type="button">Переглянути речі <span aria-hidden="true">↓</span></button>
      <a href="#/guide">Як це працює</a></div>
    </div>
    <img class="hero-photo" src="/assets/hero.webp" width="1000" height="670"
      alt="Сусіди передають коробку з книжками й кімнатною рослиною" fetchpriority="high">
    </section>
    <section class="catalog" id="catalog" aria-labelledby="catalog-title">
      <div class="catalog-head">
        <div><h2 id="catalog-title" tabindex="-1">Каталог речей</h2><p class="muted">Доступні пропозиції для обміну та дарування</p></div>
        <form class="search" id="search" role="search">
          <input type="search" name="q" maxlength="80" aria-label="Пошук речей" placeholder="Пошук речей" value="${esc(filters.q)}">
          <button type="submit">Знайти</button>
        </form>
      </div>
      <div class="catalog-layout"><details class="filters" id="filters" open><summary>Фільтри</summary>
      <div class="filter-fields">${loading}</div></details>
      <div id="catalog-results">${loading}</div></div>
    </section>`;
  const filterBox = element(root, '#filters', HTMLDetailsElement);
  if (window.innerWidth < 740 && !filters.mode && !filters.city && !filters.category && !filters.tag)
    filterBox.open = false;
  const search = element(root, '#search', HTMLFormElement);
  const fieldset = element(root, '.filter-fields', HTMLDivElement);
  const results = element(root, '#catalog-results', HTMLDivElement);
  element(root, '#browse', HTMLButtonElement).onclick = () =>
    element(root, '#catalog-title', HTMLHeadingElement).focus();

  let revision = 0;
  /** @type {components['schemas']['ListingSummary'][]} */
  let items = [];

  /** @param {number|null} [before] */
  async function refresh(before = null) {
    const version = ++revision;
    if (!before) {
      items = [];
      results.innerHTML = loading;
    }
    const query = new URLSearchParams();
    for (const [key, val] of Object.entries(filters)) if (val) query.set(key, val);
    if (before) query.set('before', String(before));
    try {
      const page = await api.listings(query);
      if (version !== revision || !results.isConnected) return;
      items = items.concat(page.items);
      results.innerHTML = items.length
        ? `<p class="result-meta muted" role="status">Показано речей: ${items.length}</p>
        <div class="grid">${items.map(card).join('')}</div>${page.next ? '<button class="secondary pager" type="button">Показати ще</button>' : ''}`
        : emptyBox('Нічого не знайдено. Змініть пошук або скиньте фільтри.');
      const more = results.querySelector('button');
      if (more && page.next)
        more.onclick = () => {
          more.disabled = true;
          void refresh(page.next);
        };
      if (before && page.items.length) {
        const firstNew = results.querySelectorAll('.listing-card a')[items.length - page.items.length];
        if (firstNew instanceof HTMLAnchorElement) firstNew.focus();
      }
    } catch (error) {
      if (version !== revision || !results.isConnected) return;
      results.innerHTML = `${before ? '<div class="grid">' + items.map(card).join('') + '</div>' : ''}
        ${errorBox(errorText(error))}<button class="secondary pager" type="button">Повторити</button>`;
      element(results, 'button', HTMLButtonElement).onclick = () => {
        void refresh(before);
      };
    }
  }

  search.onsubmit = (event) => {
    event.preventDefault();
    filters.q = String(new FormData(search).get('q') ?? '')
      .trim()
      .normalize('NFC');
    void refresh();
  };

  async function renderFilters() {
    try {
      const meta = await api.meta(true);
      if (!fieldset.isConnected) return;
      fieldset.innerHTML =
        select(
          'Тип передачі',
          'mode',
          filters.mode,
          [
            { id: 'gift', label: 'Віддам' },
            { id: 'swap', label: 'Обміняю' }
          ],
          'Усі типи'
        ) +
        select('Категорія', 'category', filters.category, meta.categories, 'Усі категорії') +
        select(
          'Місто',
          'city',
          filters.city,
          meta.cities.map((city) => ({ id: city, label: city })),
          'Усі міста'
        ) +
        select('Мітка', 'tag', filters.tag, meta.tags, 'Усі мітки') +
        '<button class="subtle" type="button">Скинути фільтри</button>';
      fieldset.onchange = (event) => {
        const target = event.target;
        if (!(target instanceof HTMLSelectElement)) return;
        filters[/** @type {keyof typeof filters} */ (target.name)] = target.value;
        void refresh();
      };
      element(fieldset, 'button', HTMLButtonElement).onclick = () => {
        Object.assign(filters, { q: '', mode: '', city: '', category: '', tag: '' });
        element(search, 'input', HTMLInputElement).value = '';
        for (const field of fieldset.querySelectorAll('select')) field.value = '';
        void refresh();
      };
    } catch (error) {
      if (!fieldset.isConnected) return;
      fieldset.innerHTML =
        errorBox(errorText(error)) + '<button class="secondary" type="button">Повторити</button>';
      element(fieldset, 'button', HTMLButtonElement).onclick = () => {
        void renderFilters();
      };
    }
  }
  await Promise.all([refresh(), renderFilters()]);
}
