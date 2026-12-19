// Installérbar app: uden net skal de senest hentede steder og billeder stadig kunne ses,
// og ved log ud skal intet fra kontoen blive liggende på enheden.
import { expect, test } from '@playwright/test';
import { PASSWORD, addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test.use({ serviceWorkers: 'allow' });

test('appen kan installeres og vises uden net', async ({ page, context }) => {
  await fakeExternal(context);

  // Manifest og ikoner er på plads
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'Rejselogbog', display: 'standalone', start_url: '/' });
  expect(manifest.icons.map((i: { purpose: string }) => i.purpose)).toEqual(expect.arrayContaining(['any', 'maskable']));
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);

  const email = uniqueEmail('offline');
  await signUp(page, 'Offline', email);
  await page.evaluate(() => navigator.serviceWorker.ready);

  const placeUrl = await addPlaceViaMap(page, 380, 300);
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);

  // Besøg siderne online, så de bliver gemt på enheden
  await page.goto('/');
  await expect(page.locator('.place-card')).toHaveCount(1);
  await page.goto(placeUrl);
  await expect(page.locator('.gallery__item img')).toBeVisible();
  await expect.poll(() => page.locator('.gallery__item img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // ── Uden net ──
  await context.setOffline(true);
  await page.goto('/');
  await expect(page.locator('.offline-banner')).toBeVisible();
  await expect(page.locator('.place-card')).toContainText('Lissabon');

  await page.goto(placeUrl);
  await expect(page.locator('.place-header h1')).toContainText('Lissabon');
  const img = page.locator('.gallery__item img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);

  // ── Online igen ──
  await context.setOffline(false);
  await expect(page.locator('.offline-banner')).toHaveCount(0);

  // Log ud: private caches og gemte billedlinks fjernes fra enheden
  await page.goto('/profil/indstillinger');
  await page.getByRole('button', { name: 'Log ud', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Log ind' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('rejselogbog-')).length))
    .toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('rejselogbog:urls'))).toBeNull();

  // Ryd op: log ind igen og slet testkontoen
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Adgangskode').fill(PASSWORD);
  await page.locator('form').getByRole('button', { name: 'Log ind' }).click();
  await expect(page.locator('.topbar')).toBeVisible();
  await deleteAccount(page);
});

test.afterEach(async ({ page }, info) => {
  // Testkontoen slettes, hvis vi stadig er logget ind (fx efter en fejl)
  if (info.status !== 'passed' && (await page.locator('.topbar').count())) await deleteAccount(page).catch(() => undefined);
});
