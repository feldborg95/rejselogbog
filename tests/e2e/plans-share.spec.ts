// Planlagte rejser med nedtælling og tjekliste – og deling af en rejse via et hemmeligt link.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

const iso = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('planlagt rejse: nedtælling, tjekliste og automatisk "velkommen hjem"', async ({ page, context }) => {
  await fakeExternal(context, ['Lissabon', 'Rom', 'Paris']);
  await signUp(page, 'Planlægger', uniqueEmail('plans'));

  await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByRole('radio', { name: 'Ønskeliste' }).click();
    await expect(d.getByText('planlagt rejse med nedtælling')).toBeVisible();
    await d.getByLabel('Planlagt fra').fill(iso(20));
    await d.getByLabel('Planlagt til').fill(iso(25));
  });
  await expect(page.locator('.tag--planned')).toHaveText('✈️ Om 20 dage');

  // Tjekliste
  const list = page.locator('.checklist');
  await list.getByRole('button', { name: /standardliste/ }).click();
  await expect(list.locator('li')).toHaveCount(8);
  await list.getByRole('checkbox', { name: 'Pas / ID-kort' }).check();
  await expect(list).toContainText('1 af 8 klar');
  await list.getByLabel('Nyt punkt på tjeklisten').fill('Badetøj');
  await list.getByRole('button', { name: 'Tilføj' }).click();
  await expect(list.locator('li')).toHaveCount(9);
  await list.getByRole('button', { name: 'Fjern "Medicin"' }).click();
  await expect(list.locator('li')).toHaveCount(8);
  await page.reload();
  await expect(page.locator('.checklist li')).toHaveCount(8);
  await expect(page.getByRole('checkbox', { name: 'Pas / ID-kort' })).toBeChecked();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('.checklist').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Nedtælling på kortet
  await page.goto('/');
  const countdown = page.locator('.countdown');
  await expect(countdown).toContainText('Om 20 dage');
  await expect(countdown).toContainText('Lissabon');
  await expect(countdown).toContainText('1 af 8 på tjeklisten');

  // En planlagt rejse, der er overstået, flyttes til besøgte steder
  await addPlaceViaMap(page, 650, 200, async (d) => {
    await d.getByRole('radio', { name: 'Ønskeliste' }).click();
    await d.getByLabel('Planlagt fra').fill(iso(-6));
    await d.getByLabel('Planlagt til').fill(iso(-2));
  });
  await page.goto('/');
  await expect(page.locator('.toast', { hasText: 'Velkommen hjem! Rom er flyttet' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Besøgt 1', exact: true })).toBeVisible();

  await deleteAccount(page);
});

test('del en rejse med et link – og stop delingen igen', async ({ page, context, browser }) => {
  test.setTimeout(90_000);
  await fakeExternal(context, ['Lissabon', 'Rom']);
  await signUp(page, 'Freja', uniqueEmail('share'));
  await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-01');
    await d.getByLabel('Til').fill('2024-05-03');
    await d.getByLabel('Del af en rejse').selectOption({ label: '➕ Ny rejse…' });
    await d.getByLabel('Navn på den nye rejse').fill('Portugal');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await page.getByRole('button', { name: 'Skriv om dagen' }).first().click();
  await page.getByPlaceholder('Hvad skete der i dag?').fill('Pastéis og fado');
  await page.getByRole('button', { name: 'Gem', exact: true }).click();
  await expect(page.locator('.journal__entry')).toBeVisible();

  // Opret link
  await page.goto('/rejser');
  await page.getByRole('link', { name: /Portugal/ }).click();
  await page.getByRole('button', { name: 'Del', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Del rejsen' });
  await dialog.getByRole('button', { name: 'Opret link' }).click();
  const link = await dialog.getByLabel('Link til den delte rejse').inputValue();
  expect(link).toMatch(/\/delt\/[\w-]{30,}$/);
  await dialog.getByRole('button', { name: 'Luk' }).click();
  await expect(page.getByRole('button', { name: /Delt via link/ })).toBeVisible();

  // En gæst uden login ser rejsen
  const guestContext = await browser.newContext({ reducedMotion: 'reduce' });
  await guestContext.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (r) => r.abort());
  const guest = await guestContext.newPage();
  await guest.goto(new URL(link).pathname);
  await expect(guest.locator('h1')).toHaveText('Portugal');
  await expect(guest.getByText('Freja har delt en rejse med dig')).toBeVisible();
  await expect(guest.locator('.shared__stop')).toHaveCount(1);
  await expect(guest.locator('.shared__stop')).toContainText('Pastéis og fado');
  const thumb = guest.locator('.shared__photos img');
  await expect(thumb).toHaveCount(1);
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  expect(await guest.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex');
  const axe = await new AxeBuilder({ page: guest }).withTags(['wcag2a', 'wcag2aa']).exclude('.leaflet-tile-pane').exclude('.leaflet-control-attribution').analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

  // Billede i stort og rejsefilmen
  await guest.locator('.shared__photos button').click();
  await expect(guest.locator('.share-lightbox img')).toBeVisible();
  await guest.keyboard.press('Escape');
  await guest.getByRole('link', { name: 'Se rejsefilm' }).click();
  await expect(guest.getByRole('dialog', { name: 'Rejsefilm: Portugal' })).toBeVisible();
  await guest.keyboard.press('Escape');
  await expect(guest.locator('h1')).toHaveText('Portugal');

  // Uden noter og dagbog
  await page.getByRole('button', { name: /Delt via link/ }).click();
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rest/v1/trip_shares') && r.request().method() === 'PATCH'),
    dialog.getByRole('switch', { name: /Vis noter og dagbog/ }).uncheck({ force: true }),
  ]);
  await expect(dialog.getByRole('switch', { name: /Vis noter og dagbog/ })).not.toBeChecked();
  await guest.reload();
  await expect(guest.locator('.shared__stop')).toBeVisible();
  await expect(guest.locator('.shared__stop')).not.toContainText('Pastéis og fado');

  // Stop delingen
  page.once('dialog', (d) => d.accept());
  await dialog.getByRole('button', { name: 'Stop deling' }).click();
  await expect(dialog.getByRole('button', { name: 'Opret link' })).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Linket virker ikke længere')).toBeVisible();
  await guestContext.close();

  await dialog.getByRole('button', { name: 'Luk' }).click();
  await deleteAccount(page);
});
