// Profilen: eget profilbillede, forsidebillede, verdensdele og indstillinger på egen side.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('upload og fjern eget profilbillede', async ({ page }) => {
  await signUp(page, 'Avatar', uniqueEmail('avatar'));
  await page.goto('/profil');
  await page.getByRole('link', { name: 'Indstillinger' }).first().click();
  await expect(page).toHaveURL(/\/profil\/indstillinger$/);

  await page.locator('.avatar-upload input[type=file]').setInputFiles('tests/fixtures/rom.jpg');
  await expect(page.locator('.toast', { hasText: 'Dit profilbillede er gemt' })).toBeVisible();
  await expect(page.locator('.avatar-upload__preview img.avatar-img')).toBeVisible();
  await expect(page.locator('.topnav__icon--avatar img.avatar-img')).toHaveCount(1);

  // Billedet er beskåret til et kvadrat
  const size = await page
    .locator('.avatar-upload__preview img.avatar-img')
    .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size[0]).toBe(size[1]);

  // Det vises på profilen – også efter genindlæsning
  await page.goto('/profil');
  await expect(page.locator('.profile-hero__avatar img.avatar-img')).toBeVisible();
  await page.reload();
  await expect(page.locator('.profile-hero__avatar img.avatar-img')).toBeVisible();

  await page.goto('/profil/indstillinger');
  await page.getByRole('button', { name: 'Fjern billede' }).click();
  await expect(page.locator('.avatar-upload__preview img')).toHaveCount(0);

  await deleteAccount(page);
});

test('forsidebillede og verdensdele på profilen', async ({ page }) => {
  await fakeExternal(page, ['Lissabon']);
  await signUp(page, 'Forside', uniqueEmail('cover'));

  // Uden steder: intet forsidebillede, men en farveflade
  await page.goto('/profil');
  await expect(page.locator('.profile-cover__image--empty')).toBeVisible();

  await addPlaceViaMap(page, 380, 300, async (dialog) => {
    await dialog.getByLabel('Fra').fill('2024-05-01');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);

  // Billedet fra det seneste sted bruges automatisk
  await page.goto('/profil');
  await expect(page.locator('.profile-cover__image img')).toBeVisible();
  await expect(page.locator('.profile-cover__name')).toContainText('Rejsende siden 2024');
  await expect(page.locator('.continent-ring--on')).toHaveCount(1);
  await expect(page.locator('.continent-ring--on')).toContainText('Europa');

  // Vælg det selv
  await page.getByRole('button', { name: 'Skift forsidebillede' }).click();
  const picker = page.getByRole('dialog', { name: 'Vælg forsidebillede' });
  await picker.locator('.cover-picker__grid button').first().click();
  await expect(page.locator('.toast', { hasText: 'Forsidebilledet er gemt' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.profile-cover__image img')).toBeVisible();
  await page.getByRole('button', { name: 'Skift forsidebillede' }).click();
  await expect(picker.locator('.cover-picker__grid button[aria-pressed=true]')).toHaveCount(1);

  await deleteAccount(page);
});
