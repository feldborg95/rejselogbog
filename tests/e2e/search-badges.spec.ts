// Søg i alt (Ctrl+K) og milepæle med fejring.
import { expect, test } from '@playwright/test';
import { PASSWORD, deleteAccount, fakeExternal, uniqueEmail } from './helpers';

test('milepæle fejres, og alt kan findes med Ctrl+K', async ({ page }) => {
  await fakeExternal(page, ['Lissabon', 'Rom']);
  // Opret profil uden automatisk lukning af fejringen – den skal vi se
  await page.goto('/');
  await page.getByRole('tab', { name: 'Opret profil' }).click();
  await page.getByLabel('Dit navn').fill('Søger');
  await page.getByLabel('E-mail').fill(uniqueEmail('search'));
  await page.getByLabel('Adgangskode').fill(PASSWORD);
  await page.locator('form').getByRole('button', { name: 'Opret profil' }).click();
  await expect(page.getByText('Din logbog er tom – endnu!')).toBeVisible();

  // Første sted → tilbage på kortet fejres "Første pin"
  await page.locator('.map').click({ position: { x: 380, y: 300 } });
  await page.getByRole('dialog', { name: 'Nyt sted' }).getByRole('button', { name: 'Gem sted' }).click();
  await expect(page.locator('.place-header h1')).toContainText('Lissabon');
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await page.locator('.gallery__item').click();
  await page.getByPlaceholder('Tilføj en billedtekst…').fill('Pastéis de nata i Belém');
  await page.getByPlaceholder('Tilføj en billedtekst…').press('Enter');
  await expect(page.locator('.toast', { hasText: 'Billedteksten er gemt' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/');
  const celebration = page.getByRole('dialog', { name: 'Ny milepæl!' });
  await expect(celebration).toBeVisible();
  await expect(celebration).toContainText('Første pin');
  await celebration.getByRole('button', { name: 'Fedt!' }).click();
  await expect(celebration).toHaveCount(0);
  // Kun én gang
  await page.reload();
  await expect(page.locator('.place-card')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: /milepæl/ })).toHaveCount(0);

  // Milepæle på statistiksiden
  await page.goto('/statistik#milepaele');
  const badges = page.locator('#milepaele');
  await expect(badges).toBeInViewport();
  await expect(badges.locator('.badge--on')).toContainText(['Første pin']);
  await expect(badges).toContainText('1/5'); // Grænsekrydser: 1 af 5 lande

  // ── Søg ──
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Søg i alt' });
  await expect(dialog).toBeVisible();
  const box = dialog.getByRole('combobox');
  await expect(box).toBeFocused();
  await box.fill('liss');
  const first = dialog.getByRole('option').first();
  await expect(first).toContainText('Lissabon');
  await expect(first.locator('mark')).toHaveText('Liss');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/sted\//);
  await expect(dialog).toHaveCount(0);

  // Billedtekst (uden accenter) og sider
  await page.keyboard.press('/');
  await box.fill('pasteis');
  await expect(dialog.getByRole('option', { name: /Pastéis de nata/ })).toBeVisible();
  await box.fill('statistik');
  await expect(dialog.getByRole('option').first()).toContainText('Statistik');
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/statistik/);

  // Ingen resultater og Escape
  await page.keyboard.press('Control+k');
  await box.fill('xyzxyz');
  await expect(dialog).toContainText('Ingen resultater for "xyzxyz"');
  await box.press('Escape');
  await expect(dialog).toHaveCount(0);

  await deleteAccount(page);
});
