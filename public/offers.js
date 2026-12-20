import { api } from './api.js';
import { errorText, select } from './ui.js';

/** @param {HTMLElement} root @param {number|null} [current] */
export async function offerChoices(root, current = null) {
  /** @type {{id:string,label:string}[]} */
  const choices = [];
  const query = new URLSearchParams({ mode: 'swap', limit: '24' });
  try {
    let before;
    do {
      const page = await api.myListings(query);
      if (!root.isConnected) return;
      choices.push(
        ...page.items
          .filter((item) => item.status === 'open')
          .map((item) => ({ id: String(item.id), label: item.title }))
      );
      before = page.next;
      if (before !== null) query.set('before', String(before));
    } while (before !== null);
    root.innerHTML = choices.length
      ? select(
          'Моя річ для обміну',
          'offeredListingId',
          String(current ?? ''),
          choices,
          'Описати пропозицію в повідомленні'
        )
      : '<p class="muted">Свою пропозицію можна описати в повідомленні або <a href="#/new">додати річ для обміну</a>.</p>';
    if (current && !choices.some((item) => Number(item.id) === current)) {
      root.insertAdjacentHTML(
        'beforeend',
        '<p class="muted">Попередня річ недоступна. Виберіть іншу або залиште текстову пропозицію.</p>'
      );
    }
  } catch (error) {
    root.textContent = errorText(error);
  } finally {
    root.removeAttribute('aria-busy');
  }
}

/** @param {HTMLFormElement} form */
export function requestFields(form) {
  const data = new FormData(form);
  const id = Number(data.get('offeredListingId'));
  return { message: String(data.get('message')), ...(id ? { offeredListingId: id } : {}) };
}
