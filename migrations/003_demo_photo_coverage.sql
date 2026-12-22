-- Backfill intact seeded listings after the original demo catalogue was installed.
-- Catalog revisions retain record IDs, links, states, and any existing gallery.
WITH RECURSIVE
  stock(number) AS (VALUES (0) UNION ALL SELECT number + 1 FROM stock WHERE number < 239),
  suffixes(section, title) AS (VALUES (0,'світлий'), (1,'темний'), (2,'класичний'), (3,'компактний')),
  descriptions(slot, old_text, search) AS (
    VALUES
    (0, 'Зберігалося вдома. Деталі стану уточню в заявці.', 'зберігалося вдома. деталі стану уточню в заявці.'),
    (1, 'Для щоденного користування. Переважно самовивіз.', 'для щоденного користування. переважно самовивіз.'),
    (2, 'Є легкі сліди користування. Можна оглянути під час зустрічі.', 'є легкі сліди користування. можна оглянути під час зустрічі.')
  ),
  catalog(category_index, item_index, category_id, old_name, title, search_title, photo) AS (
    VALUES
    (0, 0, 'home', 'Ваза', 'Керамічна ваза', 'керамічна ваза', '/assets/photos/ceramicvase.webp'),
    (0, 1, 'home', 'Кавник', 'Емальований чайник', 'емальований чайник', '/assets/photos/enamelteapot.webp'),
    (0, 2, 'home', 'Рамка', 'Стілець із масиву дерева', 'стілець із масиву дерева', '/assets/photos/chair.webp'),
    (0, 3, 'home', 'Настінна полиця', 'Розписна чашка з кришкою', 'розписна чашка з кришкою', '/assets/photos/mug.webp'),
    (0, 4, 'home', 'Кошик', 'Керамічна ваза', 'керамічна ваза', '/assets/photos/ceramicvase.webp'),
    (0, 5, 'home', 'Підставка', 'Емальований чайник', 'емальований чайник', '/assets/photos/enamelteapot.webp'),
    (0, 6, 'home', 'Плед', 'Стілець із масиву дерева', 'стілець із масиву дерева', '/assets/photos/chair.webp'),
    (0, 7, 'home', 'Чашка', 'Розписна чашка з кришкою', 'розписна чашка з кришкою', '/assets/photos/mug.webp'),
    (0, 8, 'home', 'Комплект тарілок', 'Керамічна ваза', 'керамічна ваза', '/assets/photos/ceramicvase.webp'),
    (0, 9, 'home', 'Термос', 'Емальований чайник', 'емальований чайник', '/assets/photos/enamelteapot.webp'),
    (1, 0, 'books', 'Збірка оповідань', 'Атлас світу', 'атлас світу', '/assets/photos/bookatlas.webp'),
    (1, 1, 'books', 'Атлас', 'Стос уживаних книжок', 'стос уживаних книжок', '/assets/photos/bookpile.webp'),
    (1, 2, 'books', 'Фотоальбом', 'Книжки з домашньої бібліотеки', 'книжки з домашньої бібліотеки', '/assets/photos/bookshelf.webp'),
    (1, 3, 'books', 'Довідник', 'Добірка старих книжок', 'добірка старих книжок', '/assets/photos/books.webp'),
    (1, 4, 'books', 'Роман', 'Атлас світу', 'атлас світу', '/assets/photos/bookatlas.webp'),
    (1, 5, 'books', 'Ілюстрована енциклопедія', 'Стос уживаних книжок', 'стос уживаних книжок', '/assets/photos/bookpile.webp'),
    (1, 6, 'books', 'Книга рецептів', 'Книжки з домашньої бібліотеки', 'книжки з домашньої бібліотеки', '/assets/photos/bookshelf.webp'),
    (1, 7, 'books', 'Комікс', 'Добірка старих книжок', 'добірка старих книжок', '/assets/photos/books.webp'),
    (1, 8, 'books', 'Словник', 'Атлас світу', 'атлас світу', '/assets/photos/bookatlas.webp'),
    (1, 9, 'books', 'Путівник', 'Стос уживаних книжок', 'стос уживаних книжок', '/assets/photos/bookpile.webp'),
    (2, 0, 'clothing', 'Худі', 'Шкіряна куртка', 'шкіряна куртка', '/assets/photos/leatherjacket.webp'),
    (2, 1, 'clothing', 'Куртка', 'Джинси', 'джинси', '/assets/photos/denimjeans.webp'),
    (2, 2, 'clothing', 'Шарф', 'Вовняний светр', 'вовняний светр', '/assets/photos/norwegiansweater.webp'),
    (2, 3, 'clothing', 'Сорочка', 'Брезентовий рюкзак', 'брезентовий рюкзак', '/assets/photos/backpack.webp'),
    (2, 4, 'clothing', 'Светр', 'Шкіряна куртка', 'шкіряна куртка', '/assets/photos/leatherjacket.webp'),
    (2, 5, 'clothing', 'Шапка', 'Джинси', 'джинси', '/assets/photos/denimjeans.webp'),
    (2, 6, 'clothing', 'Дощовик', 'Вовняний светр', 'вовняний светр', '/assets/photos/norwegiansweater.webp'),
    (2, 7, 'clothing', 'Джинси', 'Брезентовий рюкзак', 'брезентовий рюкзак', '/assets/photos/backpack.webp'),
    (2, 8, 'clothing', 'Рукавички', 'Шкіряна куртка', 'шкіряна куртка', '/assets/photos/leatherjacket.webp'),
    (2, 9, 'clothing', 'Футболка', 'Джинси', 'джинси', '/assets/photos/denimjeans.webp'),
    (3, 0, 'electronics', 'USB-клавіатура', 'Комп’ютерна миша', 'комп’ютерна миша', '/assets/photos/computermouse.webp'),
    (3, 1, 'electronics', 'Настільний годинник', 'Радіоприймач', 'радіоприймач', '/assets/photos/pocketradio.webp'),
    (3, 2, 'electronics', 'Перехідник', 'Кишеньковий калькулятор', 'кишеньковий калькулятор', '/assets/photos/calculator.webp'),
    (3, 3, 'electronics', 'Комп’ютерна миша', 'Фотоапарат Olympus Trip 35', 'фотоапарат olympus trip 35', '/assets/photos/camera.webp'),
    (3, 4, 'electronics', 'Радіоприймач', 'Комп’ютерна миша', 'комп’ютерна миша', '/assets/photos/computermouse.webp'),
    (3, 5, 'electronics', 'Калькулятор', 'Радіоприймач', 'радіоприймач', '/assets/photos/pocketradio.webp'),
    (3, 6, 'electronics', 'Кабель', 'Кишеньковий калькулятор', 'кишеньковий калькулятор', '/assets/photos/calculator.webp'),
    (3, 7, 'electronics', 'Ліхтарик', 'Фотоапарат Olympus Trip 35', 'фотоапарат olympus trip 35', '/assets/photos/camera.webp'),
    (3, 8, 'electronics', 'Колонки', 'Комп’ютерна миша', 'комп’ютерна миша', '/assets/photos/computermouse.webp'),
    (3, 9, 'electronics', 'Підставка для ноутбука', 'Радіоприймач', 'радіоприймач', '/assets/photos/pocketradio.webp'),
    (4, 0, 'hobbies', 'Пазл', 'Палітра для фарб', 'палітра для фарб', '/assets/photos/artpalette.webp'),
    (4, 1, 'hobbies', 'Настільна гра', 'Кошик для шиття', 'кошик для шиття', '/assets/photos/sewingkit.webp'),
    (4, 2, 'hobbies', 'Матеріали для малювання', 'Дерев’яні шахові фігури', 'дерев’яні шахові фігури', '/assets/photos/chessset.webp'),
    (4, 3, 'hobbies', 'Набір для вишивання', 'Механічний метроном', 'механічний метроном', '/assets/photos/rhythmmetronome.webp'),
    (4, 4, 'hobbies', 'Шахи', 'Палітра для фарб', 'палітра для фарб', '/assets/photos/artpalette.webp'),
    (4, 5, 'hobbies', 'Килимок', 'Кошик для шиття', 'кошик для шиття', '/assets/photos/sewingkit.webp'),
    (4, 6, 'hobbies', 'Палітра', 'Дерев’яні шахові фігури', 'дерев’яні шахові фігури', '/assets/photos/chessset.webp'),
    (4, 7, 'hobbies', 'Метроном', 'Механічний метроном', 'механічний метроном', '/assets/photos/rhythmmetronome.webp'),
    (4, 8, 'hobbies', 'Папір для ескізів', 'Палітра для фарб', 'палітра для фарб', '/assets/photos/artpalette.webp'),
    (4, 9, 'hobbies', 'undefined', 'Кошик для шиття', 'кошик для шиття', '/assets/photos/sewingkit.webp'),
    (5, 0, 'children', 'Конструктор', 'Дерев’яні кубики', 'дерев’яні кубики', '/assets/photos/toyblocks.webp'),
    (5, 1, 'children', 'Залізниця', 'Іграшковий локомотив', 'іграшковий локомотив', '/assets/photos/toytrain.webp'),
    (5, 2, 'children', 'Абетка', 'Іграшкова машинка', 'іграшкова машинка', '/assets/photos/toycar.webp'),
    (5, 3, 'children', 'Дитячий рюкзак', 'Плюшеві ведмедики', 'плюшеві ведмедики', '/assets/photos/teddybear.webp'),
    (5, 4, 'children', 'Набір кубиків', 'Дерев’яні кубики', 'дерев’яні кубики', '/assets/photos/toyblocks.webp'),
    (5, 5, 'children', 'Самокат', 'Іграшковий локомотив', 'іграшковий локомотив', '/assets/photos/toytrain.webp'),
    (5, 6, 'children', 'Іграшковий гараж', 'Іграшкова машинка', 'іграшкова машинка', '/assets/photos/toycar.webp'),
    (5, 7, 'children', 'Кольорові олівці', 'Плюшеві ведмедики', 'плюшеві ведмедики', '/assets/photos/teddybear.webp'),
    (5, 8, 'children', 'Мозаїка', 'Дерев’яні кубики', 'дерев’яні кубики', '/assets/photos/toyblocks.webp'),
    (5, 9, 'children', 'Лялька', 'Іграшковий локомотив', 'іграшковий локомотив', '/assets/photos/toytrain.webp')
  ),
  replacements AS (
    SELECT 'demo-stock-' || s.number AS creation_key, c.category_id,
      c.old_name || ' · ' || suffixes.title AS old_title, descriptions.old_text,
      p.title, p.search_title || ' ' || descriptions.search AS search_text, p.photo
    FROM stock s
    JOIN catalog c ON c.category_index = s.number % 6 AND c.item_index = (s.number / 6) % 10
    JOIN catalog p ON p.category_index = c.category_index AND p.item_index = (s.number / 6) % 4
    JOIN suffixes ON suffixes.section = s.number / 60
    JOIN descriptions ON descriptions.slot = s.number % 3
  )
UPDATE listings AS l
SET title = r.title, photo = r.photo, search_text = r.search_text
FROM replacements AS r
WHERE l.creation_key = r.creation_key AND l.creation_hash = 'seed'
  AND l.category_id = r.category_id AND l.title = r.old_title AND l.description = r.old_text
  AND l.photo IS NULL
  AND NOT EXISTS (SELECT 1 FROM listing_photos p WHERE p.listing_id = l.id);
