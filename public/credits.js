import { esc, heading } from './ui.js';

const photos = [
  [
    'Обкладинка · блошиний ринок',
    'Janne Hellsten',
    'Brand_new_second_hand.jpg',
    'CC BY 2.0',
    'licenses/by/2.0/'
  ],
  ['Настільна лампа', 'W.carter', 'Old_desk_lamp_in_Tuntorp.jpg', 'CC BY-SA 4.0', 'licenses/by-sa/4.0/'],
  [
    'Туристичний рюкзак',
    'Auckland Museum Tāmaki Paenga Hira, 2014.66.1, дар Майкла Ібботсона',
    'Backpack_(AM_2014.66.1-1).jpg',
    'CC BY 4.0',
    'licenses/by/4.0/'
  ],
  ['Добірка старих книжок', 'Lin Kristensen', 'Books_of_the_Past.jpg', 'CC BY 2.0', 'licenses/by/2.0/'],
  ['Дерев’яний стілець', 'Ilasun', 'An_old_wooden_chair.jpg', 'CC BY-SA 3.0', 'licenses/by-sa/3.0/'],
  [
    'Порцелянова чашка',
    'Anna Olchawska, Karol Kowalik · National Museum in Kraków',
    'Teacup_with_a_saucer.jpg',
    'CC0 1.0',
    'publicdomain/zero/1.0/'
  ],
  ['Плівкова камера', 'Marc Lacoste', 'Olympus_Trip_35_2.jpg', 'CC BY 2.5', 'licenses/by/2.5/']
];

export function photoCredits() {
  return `<section class="screen"><a class="back" href="#/">← До каталогу</a>
    ${heading('Джерела фотографій')}
    <p class="screen-intro">Фотографії реальних речей і ринку походять з Wikimedia Commons. У демонстраційних оголошеннях імена, описи і домовленості умовні. Для сайту фотографії зменшено до WebP, у картках і на обкладинці їх може бути обрізано рамкою.</p>
    <ul class="photo-credits">${photos
      .map(
        ([name, author, file, license, path]) => `<li><strong>${esc(name)}</strong>
      <p>${esc(author)}. <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}">Оригінал</a> ·
      <a href="https://creativecommons.org/${path}">${license}</a></p></li>`
      )
      .join('')}</ul></section>`;
}
