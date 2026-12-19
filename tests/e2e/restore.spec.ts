// Dine data er dine: eksportér alt, slet, og gendan – med billeder og billedtekster.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('eksportér, slet og gendan fra backup', async ({ page }) => {
  /** Gå til profilen, vent til den er indlæst, og vælg backup-filen */
  const restoreFrom = async (file: string) => {
    await page.goto('/profil/indstillinger');
    await expect(page.getByRole('heading', { name: 'Dine data' })).toBeVisible();
    await expect(page.locator('.data-counts')).toBeVisible();
    await page.getByLabel('Vælg backup-fil').setInputFiles(file);
  };
  await fakeExternal(page, ['Lissabon']);
  await signUp(page, 'Backup', uniqueEmail('backup'));

  const placeUrl = await addPlaceViaMap(page, 380, 300);
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  // Billedtekst
  await page.locator('.gallery__item').click();
  await page.getByPlaceholder('Tilføj en billedtekst…').fill('Solnedgang ved Tejo');
  await page.getByPlaceholder('Tilføj en billedtekst…').press('Enter');
  await expect(page.locator('.toast', { hasText: 'Billedteksten er gemt' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Eksportér alt
  await page.goto('/profil/indstillinger');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download alt/ }).click()]);
  // Bemærk: Playwright kan ikke give browseren filer fra stier med fx "é", så vi bruger en neutral mappe
  const zip = join(tmpdir(), `rejselogbog-backup-${Date.now()}.zip`);
  await download.saveAs(zip);

  // Slet stedet
  await page.goto(new URL(placeUrl).pathname);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Slet' }).click();
  await expect(page.getByText('Din logbog er tom – endnu!')).toBeVisible();

  // Gendan
  await page.goto('/profil/indstillinger');
  await restoreFrom(zip);
  const dialog = page.getByRole('dialog', { name: 'Gendan fra backup' });
  await expect(dialog).toContainText('1 sted gendannes med 1 billede');
  await dialog.getByRole('button', { name: 'Gendan 1 sted' }).click();
  await expect(dialog).toContainText('Færdig!');
  await dialog.getByRole('button', { name: 'Færdig' }).click();

  // Stedet, billedet og teksten er tilbage
  await page.goto('/');
  await page.locator('.place-card', { hasText: 'Lissabon' }).click();
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await expect(page.locator('.gallery__item')).toHaveAttribute('title', 'Solnedgang ved Tejo');

  // Samme backup igen: intet bliver dobbelt
  await restoreFrom(zip);
  await expect(dialog).toContainText('1 sted findes allerede og springes over');
  await dialog.getByRole('button', { name: 'Annuller' }).click();

  await deleteAccount(page);
});
