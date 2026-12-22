import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

test('Register, publish, receive a request, confirm it and see the result', async ({
  page,
  browser,
  baseURL
}) => {
  const other = await browser.newContext({ baseURL });
  const requester = await other.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  requester.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto('/#/register');
    await page.getByLabel('Ім’я').fill('Власник');
    await page.getByLabel('Електронна пошта').fill('owner@browser.example');
    await page.getByLabel('Пароль').fill('Coursework-2026!');
    await page.getByRole('button', { name: 'Зареєструватися' }).click();
    await expect(page.getByRole('heading', { name: 'Особистий кабінет' })).toBeVisible();

    await page.getByRole('navigation', { name: 'Головна навігація' }).getByText('Додати річ').click();
    await page.getByLabel('Назва').fill('Подарунковий атлас');
    await page.getByLabel('Опис').fill('Атлас у твердій палітурці, передам біля школи.');
    await page.getByLabel('Місто').fill('Одеса');
    await page.getByLabel('Категорія').selectOption('books');
    await page.getByLabel('Самовивіз').check();
    await page.getByRole('button', { name: 'Опублікувати' }).click();
    await expect(page.getByRole('heading', { name: 'Подарунковий атлас' })).toBeVisible();

    await requester.goto(page.url());
    await requester.getByRole('link', { name: 'Увійти, щоб подати заявку' }).click();
    await requester.getByRole('link', { name: 'Створити акаунт' }).click();
    await requester.getByLabel('Ім’я').fill('Отримувач');
    await requester.getByLabel('Електронна пошта').fill('requester@browser.example');
    await requester.getByLabel('Пароль').fill('Coursework-2026!');
    await requester.getByRole('button', { name: 'Зареєструватися' }).click();
    await requester.getByLabel('Повідомлення власнику').fill('Вітаю, можу забрати завтра після обіду.');
    await requester.getByRole('button', { name: 'Подати заявку' }).click();
    await expect(requester.getByText('Очікує рішення')).toBeVisible();

    await page.getByRole('link', { name: 'Вхідні заявки' }).click();
    await page.getByText('Підтвердити заявку', { exact: true }).click();
    await page.getByLabel('Домовленість про передачу').fill('Біля школи о 15:00.');
    await page.getByRole('button', { name: 'Підтвердити вибір' }).click();
    await expect(page.getByText('Підтверджено', { exact: true })).toBeVisible();
    await requester.reload();
    await expect(requester.getByText('Біля школи о 15:00.', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Мої речі' }).click();
    await page.getByRole('button', { name: 'Позначити як передану' }).click();
    await expect(page.getByText('Передана', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await other.close();
  }
});

test('Catalog filters, empty state and layout at 320 CSS px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Настільна лампа', exact: true })).toBeVisible();
  expect(await page.locator('html').evaluate((node) => node.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Меню' }).click();
  await expect(page.getByRole('button', { name: 'Меню' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByText('Фільтри', { exact: true }).click();
  await page.getByLabel('Тип передачі').selectOption('swap');
  await expect(page.getByRole('link', { name: 'Туристичний рюкзак', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Настільна лампа', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/mode=swap/);
  await page.getByLabel('Стан речі').selectOption('fair');
  await expect(page).toHaveURL(/condition=fair/);
  await page.reload();
  await expect(page.getByLabel('Стан речі')).toHaveValue('fair');
  await expect(page.getByRole('link', { name: 'Туристичний рюкзак', exact: true })).toBeVisible();
  await page.getByRole('searchbox').fill('Річ, якої немає 04941');
  await page.getByRole('button', { name: 'Знайти' }).click();
  await expect(page.getByText(/Нічого не знайдено/)).toBeVisible();
  await page.getByRole('button', { name: 'Скинути фільтри' }).click();
  const lamp = page.getByRole('link', { name: 'Настільна лампа', exact: true });
  await expect(lamp).toBeVisible();
  await page.route('**/api/listings/246', (route) => route.abort(), { times: 1 });
  await lamp.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Повторити' }).click();
  await expect(page.getByRole('heading', { name: 'Настільна лампа' })).toBeVisible();
  await expect(page.locator('[data-main-photo] img')).toHaveJSProperty('complete', true);
  await expect(page.locator('[data-main-photo] img')).not.toHaveJSProperty('naturalWidth', 0);
  await page.getByRole('link', { name: 'Джерела фотографій' }).first().click();
  await expect(page.locator('.photo-credits li')).toHaveCount(26);
  await page.goto('/#/item/999999');
  await expect(page.getByText('Оголошення недоступне.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Повторити' })).toHaveCount(0);
});

test('Publish two photos, pick the cover, browse the gallery, and persist a favorite', async ({ page }) => {
  await page.goto('/#/register');
  await page.getByLabel('Ім’я').fill('Тест галереї');
  await page.getByLabel('Електронна пошта').fill('gallery@browser.example');
  await page.getByLabel('Пароль').fill('Coursework-2026!');
  await page.getByRole('button', { name: 'Зареєструватися' }).click();
  await expect(page.getByRole('heading', { name: 'Особистий кабінет' })).toBeVisible();
  await page.goto('/#/new');
  await page.getByLabel('Назва').fill('Тестове оголошення з фото');
  await page.getByLabel('Опис').fill('Опис речі зі слідами користування для браузерної перевірки.');
  await page.getByLabel('Місто').fill('Київ');
  await page
    .locator('#photos')
    .setInputFiles(
      ['lamp', 'chair'].map((name) =>
        fileURLToPath(new URL('../public/assets/photos/' + name + '.webp', import.meta.url))
      )
    );
  await page.getByRole('button', { name: 'Зробити фото 2 обкладинкою' }).click();
  await page.getByRole('button', { name: 'Опублікувати' }).click();
  await expect(page.getByRole('heading', { name: 'Тестове оголошення з фото' })).toBeVisible();
  const main = page.locator('[data-main-photo] img');
  const cover = await main.getAttribute('src');
  expect(cover).toMatch(/^\/media\//);
  await page.getByRole('button', { name: 'Фото 2', exact: true }).click();
  await expect(main).not.toHaveAttribute('src', cover);
  const favorite = page.getByRole('button', { name: 'Обране: Тестове оголошення з фото' });
  await favorite.click();
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Обране: Тестове оголошення з фото' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.goto('/#/account/saved');
  await expect(page.getByRole('link', { name: 'Тестове оголошення з фото' })).toBeVisible();
  await page.getByRole('button', { name: 'Прибрати з обраного' }).click();
  await expect(page.getByText('В обраному поки немає доступних речей.')).toBeVisible();
});

test('Accept a linked swap, verify both reservations, and cancel from the other account', async ({
  page,
  browser,
  baseURL
}) => {
  const other = await browser.newContext({ baseURL });
  const applicant = await other.newPage();
  try {
    for (const [tab, email] of [
      [page, 'andrii@rehub.example'],
      [applicant, 'marta@rehub.example']
    ]) {
      await tab.goto('/#/login');
      await tab.getByLabel('Електронна пошта').fill(email);
      await tab.getByLabel('Пароль').fill('Rehub-demo-2026!');
      await tab.getByRole('button', { name: 'Увійти', exact: true }).click();
      await expect(tab.getByRole('heading', { name: 'Особистий кабінет' })).toBeVisible();
    }
    await page.getByRole('link', { name: 'Вхідні заявки' }).click();
    const incoming = page.getByRole('article').filter({ hasText: 'Плівкова камера' });
    await expect(incoming.getByRole('link', { name: 'Туристичний рюкзак' })).toBeVisible();
    await incoming.getByText('Підтвердити заявку', { exact: true }).click();
    await incoming.getByLabel('Домовленість про передачу').fill('Зустрінемося о шостій біля метро.');
    await incoming.getByRole('button', { name: 'Підтвердити вибір' }).click();
    await expect(incoming.getByText('Підтверджено', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Мої речі' }).click();
    await expect(
      page.getByRole('article').filter({ hasText: 'Плівкова камера' }).getByText('Зарезервована')
    ).toBeVisible();
    await applicant.goto('/#/account/outgoing');
    const outgoing = applicant.getByRole('article').filter({ hasText: 'Плівкова камера' });
    await expect(outgoing.getByText('Домовленість про передачу')).toBeVisible();
    await outgoing.getByRole('link', { name: 'Туристичний рюкзак' }).click();
    await expect(applicant.getByText('Зарезервована')).toBeVisible();
    await applicant.goto('/#/account/outgoing');
    applicant.once('dialog', (dialog) => dialog.accept());
    await outgoing.getByRole('button', { name: 'Скасувати домовленість' }).click();
    await expect(outgoing.getByText('Учасник скасував домовленість.')).toBeVisible();
    await applicant.goto('/#/');
    await expect(applicant.getByRole('link', { name: 'Плівкова камера' })).toBeVisible();
    await expect(applicant.getByRole('link', { name: 'Туристичний рюкзак' })).toBeVisible();
  } finally {
    await other.close();
  }
});
