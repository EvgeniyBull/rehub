import { hashPassword } from '../auth/service.mjs';
import { transaction } from './database.mjs';
/** @import { DatabaseSync } from 'node:sqlite' */

const demo = [
  ['olena@rehub.example', 'Олена Коваль'], ['marta@rehub.example', 'Марта Левченко'],
  ['bohdan@rehub.example', 'Богдан Мельник'], ['iryna@rehub.example', 'Ірина Бойко'],
  ['svitlana@rehub.example', 'Світлана Савчук'], ['andrii@rehub.example', 'Андрій Ткаченко']
];
const featured = [
  ['Настільна лампа', 'Міцна лампа з регульованою ніжкою. Справна, цоколь E27, на плафоні є невелика подряпина. Забрати можна біля метро.', 'Київ', 'home', 'gift', 'excellent', 'lamp'],
  ['Міський рюкзак', 'Зелений рюкзак із щільної тканини, є кишеня для ноутбука. Залюбки обміняю на настільну гру або термос.', 'Львів', 'clothing', 'swap', 'good', 'backpack'],
  ['Добірка книжок', 'Три прочитані книги у твердій палітурці. Сторінки цілі. Передам одним комплектом у центрі міста.', 'Одеса', 'books', 'gift', 'good', 'books'],
  ['Дерев’яний стілець', 'Стійкий стілець із масиву дерева. Є сліди користування на ніжках. Зручно забрати самовивозом.', 'Дніпро', 'home', 'gift', 'fair', 'chair'],
  ['Горнятко й блюдце', 'Керамічна пара ручної роботи, без сколів. Цікавить невибаглива кімнатна рослина.', 'Харків', 'home', 'swap', 'excellent', 'mug'],
  ['Плівкова камера', 'Компактна камера для 35-мм плівки. Затвор спрацьовує. Розгляну обмін на фотокнигу.', 'Київ', 'electronics', 'swap', 'good', 'camera']
];
const inventory = [
  ['home','Ваза','Кавник','Рамка','Настінна полиця','Кошик','Підставка','Плед','Чашка','Комплект тарілок','Термос'],
  ['books','Збірка оповідань','Атлас','Фотоальбом','Довідник','Роман','Ілюстрована енциклопедія','Книга рецептів','Комікс','Словник','Путівник'],
  ['clothing','Худі','Куртка','Шарф','Сорочка','Светр','Шапка','Дощовик','Джинси','Рукавички','Футболка'],
  ['electronics','USB-клавіатура','Настільний годинник','Перехідник','Комп’ютерна миша','Радіоприймач','Калькулятор','Кабель','Ліхтарик','Колонки','Підставка для ноутбука'],
  ['hobbies','Пазл','Настільна гра','Матеріали для малювання','Набір для вишивання','Шахи','Килимок','Палітра','Метроном','Папір для ескізів'],
  ['children','Конструктор','Залізниця','Абетка','Дитячий рюкзак','Набір кубиків','Самокат','Іграшковий гараж','Кольорові олівці','Мозаїка','Лялька']
];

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
    const cities = ['Київ','Одеса','Львів','Дніпро','Харків','Вінниця'];
    const variants = ['Світлий', 'Темний', 'Класичний', 'Компактний'];
    for (let i = 0; i < 240; i++) {
      const group = inventory[i % inventory.length];
      const title = group[1 + Math.floor(i / 6) % 10] + ' · ' + variants[Math.floor(i / 60)].toLowerCase();
      const description = ['Зберігалося вдома. Деталі стану уточню в заявці.', 'Для щоденного користування. Переважно самовивіз.',
        'Є легкі сліди користування. Можна оглянути під час зустрічі.'][i % 3];
      const city = cities[Math.floor(i / 5) % cities.length];
      const result = insertListing.run(ids[i % ids.length], group[0], title, description, city,
        i % 6 < 2 ? 'excellent' : i % 6 < 5 ? 'good' : 'fair', i % 3 ? 'gift' : 'swap',
        (title + ' ' + description).toLocaleLowerCase('uk'), null, 'demo-stock-' + i, 'seed');
      tag.run(result.lastInsertRowid, i % 2 ? 'pickup' : 'compact');
    }

    let lampId = 0;
    for (let i = featured.length - 1; i >= 0; i--) {
      const [title, description, city, category, mode, condition, asset] = featured[i];
      const result = insertListing.run(ids[i],category,title,description,city,condition,mode,
        (title + ' ' + description).toLocaleLowerCase('uk'), '/assets/' + asset + '.webp', 'demo-feature-' + i, 'seed');
      tag.run(result.lastInsertRowid, i === 4 ? 'handmade' : 'pickup');
      if (i === 0) lampId = Number(result.lastInsertRowid);
    }

    const addRequest = db.prepare('INSERT INTO requests(listing_id,requester_id,message) VALUES (?,?,?)');
    addRequest.run(lampId, ids[1], 'Вітаю! Лампа потрібна для робочого столу. Можу забрати у вихідні.');
    addRequest.run(lampId, ids[2], 'Вітаю! Живу поруч і можу зустрітися після 18:00.');
  });
}

