import { element, errorText, esc, image } from './ui.js';

/** @import { components } from './api-types.d.ts' */
/** @param {components['schemas']['Listing']} item */
export function galleryMarkup(item) {
  return `<div class="photo-gallery">
    <div data-main-photo>${image(item, true)}</div>
    ${
      item.gallery.length > 1
        ? `<div class="thumbs" role="group" aria-label="Фото речі">
    ${item.gallery
      .map(
        (
          url,
          i
        ) => `<button type="button" data-gallery-index="${i}" aria-label="Фото ${i + 1}" aria-pressed="${i === 0}">
      <img src="${esc(url)}" alt="" width="70" height="55"></button>`
      )
      .join('')}</div>`
        : ''
    }
    ${
      item.gallery.some((url) => url.startsWith('/assets/photos/'))
        ? '<p class="muted photo-source">Демонстраційне фото. <a href="#/credits">Джерела фотографій</a></p>'
        : ''
    }
  </div>`;
}

/** @param {HTMLElement} root @param {components['schemas']['Listing']} item */
export function bindGallery(root, item) {
  const main = element(root, '[data-main-photo]', HTMLDivElement);
  const thumbnails = root.querySelectorAll('button[data-gallery-index]');
  for (const button of thumbnails) {
    if (!(button instanceof HTMLButtonElement)) continue;
    button.onclick = () => {
      const index = Number(button.dataset.galleryIndex);
      main.innerHTML = image({ ...item, photo: item.gallery[index] }, true);
      for (const thumb of thumbnails) thumb.setAttribute('aria-pressed', String(thumb === button));
    };
  }
}

/** @param {File} file */
async function prepareFile(file) {
  const extension = /\.(jpe?g|png|webp)$/i.exec(file.name)?.[1].toLowerCase();
  const type = file.type || (extension ? 'image/' + (extension === 'jpg' ? 'jpeg' : extension) : '');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type) || file.size > 10_000_000) {
    throw new Error('Виберіть JPEG, PNG або WebP розміром до 10 МБ.');
  }
  const bitmap = await createImageBitmap(file.type ? file : file.slice(0, file.size, type), {
    imageOrientation: 'from-image'
  });
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Не вдалося підготувати фото.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.83);
  } finally {
    bitmap.close();
  }
}

/** @param {HTMLFormElement} form @param {string[]} initial */
export function editGallery(form, initial) {
  const input = element(form, '#photos', HTMLInputElement);
  const picker = element(form, '#pick-photos', HTMLButtonElement);
  const list = element(form, '#photo-previews', HTMLDivElement);
  const error = element(form, '#photo-error', HTMLParagraphElement);
  const submit = element(form, 'button[type=submit]', HTMLButtonElement);
  const photos = [...initial];
  function render() {
    list.innerHTML = photos
      .map(
        (url, i) => `<div class="photo-preview">
      <img src="${esc(url)}" alt="Фото ${i + 1}" width="120" height="88">
      <span>${i === 0 ? 'Обкладинка' : 'Фото ' + (i + 1)}</span>
      <button class="secondary" type="button" data-photo="${i}" data-change="remove" aria-label="Видалити фото ${i + 1}">Видалити</button>
      ${i > 0 ? `<button class="subtle" type="button" data-photo="${i}" data-change="cover" aria-label="Зробити фото ${i + 1} обкладинкою">На обкладинку</button>` : ''}
      </div>`
      )
      .join('');
    picker.disabled = photos.length >= 4;
  }
  list.onclick = (event) => {
    const control = event.target;
    if (!(control instanceof HTMLButtonElement) || !control.dataset.change) return;
    const i = Number(control.dataset.photo);
    const [photo] = photos.splice(i, 1);
    if (control.dataset.change === 'cover') photos.unshift(photo);
    render();
    (list.querySelector('button') ?? picker).focus();
  };
  picker.onclick = () => input.click();
  input.onchange = async () => {
    const newFiles = [...(input.files ?? [])];
    error.hidden = true;
    picker.disabled = true;
    submit.disabled = true;
    list.inert = true;
    try {
      if (photos.length + newFiles.length > 4)
        throw new Error('До оголошення можна додати не більше чотирьох фото.');
      /** @type {string[]} */
      const prepared = [];
      for (const file of newFiles) prepared.push(await prepareFile(file));
      photos.push(...prepared.filter((photo, i) => !photos.includes(photo) && prepared.indexOf(photo) === i));
    } catch (cause) {
      error.textContent = errorText(cause);
      error.hidden = false;
    } finally {
      input.value = '';
      list.inert = false;
      submit.disabled = false;
      render();
    }
  };
  render();
  return () => [...photos];
}
