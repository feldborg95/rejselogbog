// Engelsk version: en besøgende med engelsk browser får appen på engelsk og kan skifte sprog.
import { expect, test } from '@playwright/test';
import { PASSWORD, fakeExternal, uniqueEmail } from './helpers';

test.use({ locale: 'en-GB' });

test('appen på engelsk – og skift til dansk', async ({ page }) => {
  await fakeExternal(page, ['Lissabon']);
  await page.addLocatorHandler(page.getByRole('button', { name: /^(Fedt!|Great!)$/ }), (btn) => btn.click());

  // Forsiden
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('All your travels.');
  await expect(page.getByRole('heading', { name: 'Your memories are yours' })).toBeVisible();

  // Opret profil
  await page.getByRole('tab', { name: 'Create profile' }).click();
  await page.getByLabel('Your name').fill('Alex');
  await page.getByLabel('Email').fill(uniqueEmail('english'));
  await page.getByLabel('Password').fill(PASSWORD);
  await page.locator('form').getByRole('button', { name: 'Create profile' }).click();
  await expect(page.getByText('Your journal is empty – for now!')).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Trips' })).toBeVisible();

  // Sted
  await page.locator('.map').click({ position: { x: 380, y: 300 } });
  const dialog = page.getByRole('dialog', { name: 'New place' });
  await expect(dialog.getByLabel('Name of the place')).toHaveValue('Lissabon');
  await dialog.getByLabel('From').fill('2024-05-01');
  await dialog.getByLabel('To').fill('2024-05-04');
  await dialog.getByRole('button', { name: 'Save place' }).click();
  await expect(page.getByText('The place has been saved! Now add some photos from the trip.')).toBeVisible();
  await expect(page.locator('.place-header p').first()).toContainText('1–4 May 2024 · 3 nights');

  // Statistik, milepæle og søgning
  await page.goto('/statistik');
  await expect(page.getByRole('heading', { name: /Milestones/ })).toBeVisible();
  await expect(page.locator('#milepaele')).toContainText('First pin');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Search everything' });
  await search.getByRole('combobox').fill('time');
  await expect(search.getByRole('option').first()).toContainText('Timeline');
  await page.keyboard.press('Escape');

  // Skift til dansk på profilen
  await page.goto('/profil/indstillinger');
  await page.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', { name: 'Dansk' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'da');
  await page.goto('/profil');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hej, Alex');
  await page.goto('/profil/indstillinger');

  // Ryd op (nu på dansk)
  await page.getByRole('button', { name: 'Slet konto…' }).click();
  await page.getByLabel(/for at bekræfte/).fill('SLET');
  await page.getByRole('button', { name: 'Slet alt permanent' }).click();
  await expect(page.getByRole('tab', { name: 'Log ind' })).toBeVisible();
});
