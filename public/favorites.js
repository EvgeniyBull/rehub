import { api } from './api.js';
import { errorText, esc } from './ui.js';

/** @param {{id:number,saved:boolean,title:string}} item @param {boolean} signedIn */
export function favoriteControl(item, signedIn) {
  if (!signedIn)
    return `<a class="favorite" href="#/login?after=/item/${item.id}" aria-label="Увійти, щоб зберегти ${esc(item.title)}">♡</a>`;
  return `<button type="button" class="favorite" data-favorite="${item.id}" aria-pressed="${item.saved}" aria-label="Обране: ${esc(item.title)}">${item.saved ? '♥' : '♡'}</button>`;
}

/** @param {HTMLElement} root @param {(id:number,saved:boolean)=>void} [changed] */
export function bindFavorites(root, changed = () => {}) {
  for (const control of root.querySelectorAll('button[data-favorite]')) {
    if (!(control instanceof HTMLButtonElement)) continue;
    control.onclick = async () => {
      const id = Number(control.dataset.favorite);
      const saved = control.getAttribute('aria-pressed') !== 'true';
      const status = root.querySelector('[data-favorite-status]');
      control.disabled = true;
      try {
        await api.setFavorite(id, saved);
        control.setAttribute('aria-pressed', String(saved));
        control.textContent = saved ? '♥' : '♡';
        if (status) status.textContent = saved ? 'Річ додано до обраного.' : 'Річ прибрано з обраного.';
        changed(id, saved);
      } catch (error) {
        if (status) status.textContent = errorText(error);
      } finally {
        control.disabled = false;
      }
    };
  }
}
