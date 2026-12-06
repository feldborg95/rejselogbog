// Import af placeringshistorik fra Google Maps (ny Android-eksport, Timeline.json).
import { expect, test } from '@playwright/test';
import { deleteAccount, signUp, uniqueEmail } from './helpers';

const NAMES: [number, string, string, string][] = [
  [41.9, 'Rom', 'Italien', 'it'],
  [43.77, 'Firenze', 'Italien', 'it'],
  [38.72, 'Lissabon', 'Portugal', 'pt'],
];

test('importér rejser fra Google Maps-historik', async ({ page }) => {
  test.setTimeout(90_000);
  // Stednavne svares lokalt ud fra breddegraden
  await page.route('https://nominatim.openstreetmap.org/**', (route) => {
    const u = new URL(route.request().url());
    const lat = Number(u.searchParams.get('lat'));
    const [, name, country, cc] = NAMES.find(([l]) => Math.abs(l - lat) < 0.2) ?? [0, 'Ukendt', 'Danmark', 'dk'];
    return route.fulfill({ json: { lat: String(lat), lon: u.searchParams.get('lon'), name, display_name: name, address: { country, country_code: cc } } });
  });
  await page.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) => route.abort());

  await signUp(page, 'Google', uniqueEmail('google'));
  await page.goto('/importer?kilde=google');
  await expect(page.getByRole('tab', { name: /Google Maps-historik/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Vælg historik-fil').setInputFiles('tests/fixtures/Timeline.json');

  // Hjemmet (København) genkendes, og to rejser findes
  await expect(page.locator('.google-summary')).toContainText('2 rejser');
  await expect(page.locator('.google-summary')).toContainText('3 steder');
  await expect(page.locator('.google-trip')).toHaveCount(2);

  // Find navne
  await page.getByRole('button', { name: /Find navne/ }).click();
  await expect(page.locator('.google-summary')).toBeVisible({ timeout: 20_000 });
  const names = page.getByLabel('Stedets navn');
  await expect(names).toHaveCount(3);
  await expect(names.nth(0)).toHaveValue('Lissabon'); // nyeste rejse først
  await expect(names.nth(1)).toHaveValue('Rom');
  await expect(names.nth(2)).toHaveValue('Firenze');
  await expect(page.getByLabel('Rejsens navn')).toHaveAttribute('placeholder', 'Italien, juli 2024');

  // Importér
  await page.getByRole('button', { name: 'Importér 3 steder' }).click();
  await expect(page.getByText('3 steder og 1 rejse er lagt i din logbog')).toBeVisible();

  await page.goto('/rejser');
  await page.getByRole('link', { name: /Italien, juli 2024/ }).click();
  await expect(page.locator('.route .place-card')).toHaveCount(2);

  await page.goto('/rejsear/2024');
  await expect(page.locator('.year-stat').first()).toContainText('2lande');

  // Samme fil igen: alt findes allerede og er fravalgt
  await page.goto('/importer?kilde=google');
  await page.getByLabel('Vælg historik-fil').setInputFiles('tests/fixtures/Timeline.json');
  await expect(page.locator('.google-stays .tag')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Importér 0 steder' })).toBeDisabled();

  await deleteAccount(page);
});

test('forklarer, hvis filen ikke kan bruges', async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) => route.abort());
  await signUp(page, 'Google2', uniqueEmail('google2'));
  await page.goto('/importer?kilde=google');
  await page.getByLabel('Vælg historik-fil').setInputFiles({
    name: 'Records.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ locations: [{ latitudeE7: 556761000, longitudeE7: 125683000, timestamp: '2024-01-01T00:00:00Z' }] })),
  });
  await expect(page.locator('.alert--error')).toContainText('rå GPS-punkter');
  await deleteAccount(page);
});
