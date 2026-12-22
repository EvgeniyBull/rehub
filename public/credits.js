import { photoSources } from './catalog-photos.js';
import { esc, heading } from './ui.js';

export function photoCredits() {
  return `<section class="screen"><a class="back" href="#/">← До каталогу</a>
    ${heading('Джерела фотографій')}
    <p class="screen-intro">Фотографії реальних речей і ринку походять з Wikimedia Commons. Фото відповідного типу речі може повторюватися в навчальних оголошеннях. Файли зменшено до WebP, у картках і на обкладинці їх може бути обрізано рамкою.</p>
    <ul class="photo-credits">${photoSources
      .map(
        ({ label, author, source, license, licenseURL }) => `<li>
      <strong>${esc(label)}</strong><p>${esc(author)}. <a href="${esc(source)}">Оригінал</a> ·
      ${licenseURL ? `<a href="${esc(licenseURL)}">${esc(license)}</a>` : esc(license)}</p></li>`
      )
      .join('')}</ul></section>`;
}
