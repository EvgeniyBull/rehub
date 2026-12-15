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
  await expect(page.getByRole('link', { name: 'Настільна лампа' })).toBeVisible();
  expect(await page.locator('html').evaluate((node) => node.scrollWidth)).toBe(320);
  await page.getByRole('button', { name: 'Меню' }).click();
  await expect(page.getByRole('button', { name: 'Меню' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByText('Фільтри', { exact: true }).click();
  await page.getByLabel('Тип передачі').selectOption('swap');
  await expect(page.getByRole('link', { name: 'Міський рюкзак' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Настільна лампа' })).toHaveCount(0);
  await page.getByRole('searchbox').fill('Річ, якої немає 04941');
  await page.getByRole('button', { name: 'Знайти' }).click();
  await expect(page.getByText(/Нічого не знайдено/)).toBeVisible();
  await page.getByRole('button', { name: 'Скинути фільтри' }).click();
  await expect(page.getByRole('link', { name: 'Настільна лампа' })).toBeVisible();
});
