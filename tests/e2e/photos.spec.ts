// Arrangér billeder og vælg forsidebillede.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('flyt billeder og vælg forsidebillede', async ({ page }) => {
  await fakeExternal(page, ['Rom']);
  await signUp(page, 'Billeder', uniqueEmail('billeder'));
  const placeUrl = await addPlaceViaMap(page, 450, 280);

  await page.locator('input[type=file]').setInputFiles(['tests/fixtures/lissabon.jpg', 'tests/fixtures/rom.jpg']);
  const items = page.locator('.gallery__item img');
  await expect(items).toHaveCount(2);
  const first = await items.nth(0).getAttribute('src');
  const second = await items.nth(1).getAttribute('src');
  // Uden valg er det første billede forside
  await expect(page.locator('.gallery__cell').nth(0).locator('.gallery__badge')).toBeVisible();

  // Flyt det andet billede forrest
  await page.getByRole('button', { name: 'Arrangér billeder' }).click();
  await page.getByRole('button', { name: 'Flyt billede 2 tilbage' }).click();
  await expect(items.nth(0)).toHaveAttribute('src', second!);

  // Vælg det (nu) andet billede som forside
  await page.getByRole('button', { name: 'Brug billede 2 som forsidebillede' }).click();
  await expect(page.locator('.toast', { hasText: 'Forsidebilledet er valgt' })).toBeVisible();
  await expect(page.locator('.gallery__cell').nth(1).locator('.gallery__badge')).toBeVisible();
  await page.getByRole('button', { name: 'Færdig' }).click();

  // Efter genindlæsning er rækkefølge og forside husket
  await page.reload();
  await expect(items.nth(0)).toHaveAttribute('src', second!);
  await expect(page.locator('.gallery__cell').nth(1).locator('.gallery__badge')).toBeVisible();

  // Forsidebilledet bruges på kortets liste
  await page.goto('/');
  const thumb = await page.locator('.place-card__thumb img').getAttribute('src');
  expect(thumb?.split('?')[0]).toBe(first!.split('?')[0]);

  // Fra fuldskærm: brug det første billede som forside igen
  await page.goto(new URL(placeUrl).pathname);
  await items.nth(0).click();
  await page.getByRole('button', { name: 'Brug som forside' }).click();
  await expect(page.getByRole('button', { name: 'Forsidebillede' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gallery__cell').nth(0).locator('.gallery__badge')).toBeVisible();

  await deleteAccount(page);
});
