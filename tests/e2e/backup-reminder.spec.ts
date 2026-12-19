// Påmindelse om backup: vises, når det er længe siden – forsvinder, når der er taget backup.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('påmindelse om backup', async ({ page, context }) => {
  test.setTimeout(90_000);
  await fakeExternal(context, ['Lissabon', 'Rom', 'Paris']);
  await signUp(page, 'Backup', uniqueEmail('backup'));
  await addPlaceViaMap(page, 380, 300);
  await addPlaceViaMap(page, 650, 200);
  await addPlaceViaMap(page, 300, 450);

  // En ny konto får ingen påmindelse
  await page.goto('/');
  await expect(page.locator('.place-card')).toHaveCount(3);
  await expect(page.locator('.backup-reminder')).toHaveCount(0);
  await page.goto('/profil/indstillinger');
  await expect(page.locator('.backup-status')).toContainText('ikke taget en backup');

  // 40 dage senere …
  await page.clock.install({ time: Date.now() + 40 * 86_400_000 });
  await page.goto('/');
  const reminder = page.locator('.backup-reminder');
  await expect(reminder).toContainText('Du har ikke taget en backup endnu');

  // "Senere" skjuler den
  await reminder.getByRole('button', { name: 'Mind mig om det senere' }).click();
  await expect(reminder).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.place-card')).toHaveCount(3);
  await expect(reminder).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem('rejselogbog:backup-snooze'));
  await page.reload();

  // "Tag backup nu" → eksport → påmindelsen er væk, og datoen vises
  await reminder.getByRole('link', { name: 'Tag backup nu' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Kun data/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  await expect(page.locator('.backup-status')).toContainText('Sidste backup');
  await page.goto('/');
  await expect(page.locator('.place-card')).toHaveCount(3);
  await expect(page.locator('.backup-reminder')).toHaveCount(0);

  await deleteAccount(page);
});
