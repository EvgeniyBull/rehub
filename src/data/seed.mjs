import { hashPassword } from '../auth/service.mjs';
import { transaction } from './database.mjs';
import { photoSources } from '../../public/catalog-photos.js';
/** @import { DatabaseSync } from 'node:sqlite' */

const demo = [
  ['olena@rehub.example', 'Олена Коваль'],
  ['marta@rehub.example', 'Марта Левченко'],
  ['bohdan@rehub.example', 'Богдан Мельник'],
  ['iryna@rehub.example', 'Ірина Бойко'],
  ['svitlana@rehub.example', 'Світлана Савчук'],
  ['andrii@rehub.example', 'Андрій Ткаченко']
];
const featured = [
  [
    'Настільна лампа',
    'Лампа з регульованим кріпленням і металевим плафоном. Є сліди користування. Забрати можна біля метро.',
    'Київ',
    'home',
    'gift',
    'good',
    'lamp'
  ],
  [
    'Туристичний рюкзак',
    'Зелений брезентовий рюкзак зі слідами походів. Розгляну обмін на плівковий фотоапарат або термос.',
    'Київ',
    'clothing',
    'swap',
    'fair',
    'backpack'
  ],
  [
    'Добірка книжок',
    'Старі книги у твердій палітурці. Обкладинки й краї сторінок потерті. Передам комплектом у центрі міста.',
    'Одеса',
    'books',
    'gift',
    'fair',
    'books'
  ],
  [
    'Дерев’яний стілець',
    'Стійкий стілець із масиву дерева. Є сліди користування на ніжках. Зручно забрати самовивозом.',
    'Дніпро',
    'home',
    'gift',
    'fair',
    'chair'
  ],
  [
    'Порцелянова чашка',
    'Розписна чашка з кришкою. Можу передати при особистій зустрічі, цікавить обмін на керамічний посуд.',
    'Харків',
    'home',
    'swap',
    'good',
    'mug'
  ],
  [
    'Плівкова камера',
    'Olympus Trip 35 для 35-мм плівки. Пропонуйте обмін на туристичне спорядження або фотокнигу.',
    'Київ',
    'electronics',
    'swap',
    'good',
    'camera'
  ]
];
const photoOrder = [
  ['ceramicvase', 'enamelteapot', 'chair', 'mug'],
  ['bookatlas', 'bookpile', 'bookshelf', 'books'],
  ['leatherjacket', 'denimjeans', 'norwegiansweater', 'backpack'],
  ['computermouse', 'pocketradio', 'calculator', 'camera'],
  ['artpalette', 'sewingkit', 'chessset', 'rhythmmetronome'],
  ['toyblocks', 'toytrain', 'toycar', 'teddybear']
];
const inventory = photoOrder.map((keys) =>
  keys.map((key) => {
    const photo = photoSources.find((candidate) => candidate.key === key);
    if (!photo) throw new Error('Unknown seed photo: ' + key);
    return photo;
  })
);

/** @param {DatabaseSync} db */
export async function seed(db) {
  if (db.prepare('SELECT 1 FROM listings WHERE creation_key=?').get('demo-feature-0')) return;
  const hash = await hashPassword('Rehub-demo-2026!');
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM listings WHERE creation_key=?').get('demo-feature-0')) return;
    const insertUser = db.prepare('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)');
    const ids = demo.map(([email, name]) => Number(insertUser.run(email, name, hash).lastInsertRowid));
    const insertListing = db.prepare(`
      INSERT INTO listings(owner_id,category_id,title,description,city,condition,mode,search_text,photo,creation_key,creation_hash)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
    const tag = db.prepare('INSERT INTO listing_tags VALUES (?,?)');
    const cities = ['Київ', 'Одеса', 'Львів', 'Дніпро', 'Харків', 'Вінниця'];
    for (let i = 0; i < 240; i++) {
      const group = inventory[i % inventory.length];
      const photo = group[Math.floor(i / inventory.length) % group.length];
      const title = photo.label;
      const description = [
        'Зберігалося вдома. Деталі стану уточню в заявці.',
        'Для щоденного користування. Переважно самовивіз.',
        'Є легкі сліди користування. Можна оглянути під час зустрічі.'
      ][i % 3];
      const city = cities[Math.floor(i / 5) % cities.length];
      const result = insertListing.run(
        ids[i % ids.length],
        photo.category,
        title,
        description,
        city,
        i % 6 < 2 ? 'excellent' : i % 6 < 5 ? 'good' : 'fair',
        i % 3 ? 'gift' : 'swap',
        (title + ' ' + description).toLocaleLowerCase('uk'),
        '/assets/photos/' + photo.key + '.webp',
        'demo-stock-' + i,
        'seed'
      );
      tag.run(result.lastInsertRowid, i % 2 ? 'pickup' : 'compact');
    }

    const featuredIds = [];
    for (let i = featured.length - 1; i >= 0; i--) {
      const [title, description, city, category, mode, condition, asset] = featured[i];
      const result = insertListing.run(
        ids[i],
        category,
        title,
        description,
        city,
        condition,
        mode,
        (title + ' ' + description).toLocaleLowerCase('uk'),
        '/assets/photos/' + asset + '.webp',
        'demo-feature-' + i,
        'seed'
      );
      tag.run(result.lastInsertRowid, i === 4 ? 'handmade' : 'pickup');
      featuredIds[i] = Number(result.lastInsertRowid);
    }

    const addRequest = db.prepare('INSERT INTO requests(listing_id,requester_id,message) VALUES (?,?,?)');
    addRequest.run(
      featuredIds[0],
      ids[1],
      'Вітаю! Лампа потрібна для робочого столу. Можу забрати у вихідні.'
    );
    addRequest.run(featuredIds[0], ids[2], 'Вітаю! Живу поруч і можу зустрітися після 18:00.');
    db.prepare(
      'INSERT INTO requests(listing_id,requester_id,message,offered_listing_id) VALUES (?,?,?,?)'
    ).run(featuredIds[5], ids[1], 'Пропоную свій туристичний рюкзак в обмін на камеру.', featuredIds[1]);
  });
}
