import { expect, test, type Page } from '@playwright/test';

/**
 * Сквозные сценарии: создание персонажа мастером, повышение уровня, урон и отдых,
 * режим «Игра». Каждый тест — чистый профиль браузера (пустая IndexedDB).
 */

/** Создать воина 2024 (человек, солдат) с набором снаряжения по умолчанию; вернуться на лист. */
async function createFighter(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('link', { name: /Новый персонаж/ }).click();
  await page.getByRole('textbox', { name: 'Имя' }).fill(name);
  const next = page.getByRole('button', { name: /Далее/ });
  await next.click(); // → Класс
  await page.locator('label.choice-card', { hasText: 'Воин' }).first().click();
  await next.click(); // → Происхождение
  await page.locator('label.choice-card', { hasText: 'Человек' }).first().click();
  await page.locator('label.choice-card', { hasText: 'Солдат' }).first().click();
  await next.click(); // → Характеристики
  await next.click(); // → Навыки
  await next.click(); // → Заклинания
  await next.click(); // → Снаряжение
  await expect(page.getByRole('heading', { name: 'Снаряжение' })).toBeVisible();
  await next.click(); // → Итог
  await page.getByRole('button', { name: 'Создать персонажа' }).click();
  await expect(page).toHaveURL(/#\/c\//);
  await expect(page.getByLabel('Имя')).toHaveValue(name);
}

/** Перейти в нужный режим листа (на телефоне по умолчанию — «Игра»). */
async function setMode(page: Page, mode: 'play' | 'edit') {
  const toggle = page.locator('.mode-toggle');
  const inPlay = (await toggle.textContent())?.includes('Правка');
  if ((mode === 'play') !== inPlay) await toggle.click();
  await expect(toggle).toContainText(mode === 'play' ? 'Правка' : 'Игра');
}

test('создание: класс, происхождение и стартовое снаряжение попадают на лист', async ({ page }) => {
  await createFighter(page, 'Тест Воин');
  await expect(page.locator('.sub')).toContainText('Воин 1');
  const inv = page.locator('#sec-inventory');
  await expect(inv).toContainText('Кольчужный доспех');
  await expect(inv).toContainText('Двуручный меч');
  // Кольчуга надета: КД 16.
  const ac = page.locator('.box', { has: page.locator('label', { hasText: /^КД$/ }) });
  await expect(ac).toContainText('16');
});

test('повышение уровня: воин 1 → 2', async ({ page }) => {
  await createFighter(page, 'Тест Уровень');
  await setMode(page, 'edit');
  await page.getByRole('button', { name: '+1 уровень' }).click();
  const wizard = page.locator('.levelup');
  await expect(wizard).toBeVisible();
  await wizard.getByRole('button', { name: 'Применить' }).click();
  await expect(page.locator('.sub')).toContainText('Воин 2');
});

test('урон и длинный отдых возвращают хиты', async ({ page }) => {
  await createFighter(page, 'Тест Отдых');
  const hp = page.locator('.box.hp .stat').first();
  const max = Number((await hp.textContent())!.split('/')[1]!.trim());
  await page.locator('.hp-controls input').fill('5');
  await page.locator('.hp-controls').getByRole('button', { name: 'Урон' }).click();
  await expect(hp).toContainText(`${max - 5} /`);
  await page.getByRole('button', { name: /Длинный отдых/ }).click();
  await page.locator('.rest').getByRole('button', { name: 'Отдохнуть' }).click();
  await expect(hp).toContainText(`${max} /`);
});

test('режим «Игра» скрывает правку и запоминается', async ({ page }) => {
  await createFighter(page, 'Тест Игра');
  await setMode(page, 'edit');
  await expect(page.locator('.block-edit').first()).toBeVisible();
  await setMode(page, 'play');
  await expect(page.locator('.block-edit')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+1 уровень' })).toHaveCount(0);
  // Отметки работают: урон в «Игре».
  await page.locator('.hp-controls input').fill('3');
  await page.locator('.hp-controls').getByRole('button', { name: 'Урон' }).click();
  await expect(page.locator('.box.hp .stat').first()).not.toHaveText(/^(\d+) \/ \1$/);
  await page.reload();
  await expect(page.locator('.mode-toggle')).toContainText('Правка');
  await expect(page.locator('.block-edit')).toHaveCount(0);
});
