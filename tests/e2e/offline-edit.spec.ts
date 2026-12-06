// Fuldt offline: steder, billeder og dagbog kan laves uden net og sendes, når nettet er tilbage.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test.use({ serviceWorkers: 'allow' });

test('ændringer uden net gemmes på enheden og sendes bagefter', async ({ page, context }) => {
  test.setTimeout(120_000);
  await fakeExternal(context);
  await signUp(page, 'Offline', uniqueEmail('offline-edit'));
  await page.evaluate(() => navigator.serviceWorker.ready);

  // Online: ét sted, og siderne besøges, så de ligger på enheden
  const lisbonUrl = await addPlaceViaMap(page, 380, 300);
  await expect(page.locator('.journal')).toBeVisible();
  await page.goto('/');
  await expect(page.locator('.place-card')).toHaveCount(1);
  await page.goto(lisbonUrl);
  await expect(page.locator('.place-header h1')).toBeVisible();

  // ── Uden net ──
  await context.setOffline(true);
  await page.goto('/');
  await expect(page.locator('.offline-banner')).toContainText('Du kan stadig tilføje');

  // Nyt sted
  await page.locator('.map').click({ position: { x: 650, y: 200 } });
  const dialog = page.getByRole('dialog', { name: 'Nyt sted' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Navn på stedet').fill('Bjerghytten');
  await dialog.getByLabel('Fra').fill('2025-02-01');
  await dialog.getByRole('button', { name: 'Gem sted' }).click();
  await expect(page.locator('.place-header h1')).toContainText('Bjerghytten');
  await expect(page).toHaveURL(/\/sted\/local-/);
  await expect(page.locator('.pending-note')).toBeVisible();

  // Billede og dagbog på det nye sted
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await page.getByRole('button', { name: 'Skriv om dagen' }).first().click();
  await page.getByPlaceholder('Hvad skete der i dag?').fill('Ingen dækning heroppe, men sikke en udsigt');
  await page.getByRole('button', { name: 'Gem', exact: true }).click();
  await expect(page.locator('.journal__entry')).toContainText('sikke en udsigt');

  // Det nye sted ses også på kortet
  await page.goto('/');
  await expect(page.locator('.place-card')).toHaveCount(2);
  await expect(page.locator('.offline-banner')).toContainText('3 ændringer venter');

  // ── Online igen: alt sendes ──
  await context.setOffline(false);
  await expect(page.locator('.toast', { hasText: 'nu gemt' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.offline-banner')).toHaveCount(0);

  // Efter genindlæsning kommer det hele fra databasen
  await page.reload();
  await page.locator('.place-card', { hasText: 'Bjerghytten' }).click();
  await expect(page).not.toHaveURL(/local-/);
  await expect(page.locator('.pending-note')).toHaveCount(0);
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await expect(page.locator('.gallery__item img')).toHaveAttribute('src', /\/storage\/v1\/object\/sign\//);
  await expect(page.locator('.journal__entry')).toContainText('sikke en udsigt');

  await deleteAccount(page);
});

test.afterEach(async ({ page, context }, info) => {
  await context.setOffline(false);
  if (info.status !== 'passed' && (await page.locator('.topbar').count())) await deleteAccount(page).catch(() => undefined);
});
