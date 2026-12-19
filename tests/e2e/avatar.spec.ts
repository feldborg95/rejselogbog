// Eget profilbillede: upload, vises i menuen og på profilen, og kan fjernes igen.
import { expect, test } from '@playwright/test';
import { deleteAccount, signUp, uniqueEmail } from './helpers';

test('upload og fjern eget profilbillede', async ({ page }) => {
  await signUp(page, 'Avatar', uniqueEmail('avatar'));
  await page.goto('/profil');

  await page.locator('.avatar-upload input[type=file]').setInputFiles('tests/fixtures/rom.jpg');
  await expect(page.locator('.toast', { hasText: 'Dit profilbillede er gemt' })).toBeVisible();
  await expect(page.locator('.profile-hero__avatar img.avatar-img')).toBeVisible();
  await expect(page.locator('.topnav__icon--avatar img.avatar-img')).toHaveCount(1);

  // Billedet er beskåret til et kvadrat
  const size = await page
    .locator('.profile-hero__avatar img.avatar-img')
    .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size[0]).toBe(size[1]);

  // Efter genindlæsning er det der stadig
  await page.reload();
  await expect(page.locator('.profile-hero__avatar img.avatar-img')).toBeVisible();

  await page.getByRole('button', { name: 'Fjern billede' }).click();
  await expect(page.locator('.profile-hero__avatar img')).toHaveCount(0);

  await deleteAccount(page);
});
