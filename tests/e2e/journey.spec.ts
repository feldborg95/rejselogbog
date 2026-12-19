// Hele rejsen gennem appen, som en rigtig bruger: opret profil, sæt pins, upload
// billeder, lav en rejse, se tidslinje, statistik og rejseår, eksportér og slet.
// Kører mod den byggede app og en rigtig (lokal) Supabase.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const FIXTURE = 'tests/fixtures/lissabon.jpg'; // EXIF: taget 2. dec. 2024 i Lissabon
const password = 'test-password-123';
const emailA = `e2e-a-${Date.now()}@test.local`;
const emailB = `e2e-b-${Date.now()}@test.local`;

let page: Page;
let lisbonUrl = '';

/** Stednavne slås op hos OpenStreetMap – i tests svarer vi selv, så de er stabile */
async function fakeGeocoding(p: Page) {
  const answers = [
    { name: 'Lissabon', country: 'Portugal', cc: 'pt' },
    { name: 'Rom', country: 'Italien', cc: 'it' },
  ];
  let i = 0;
  await p.route('https://nominatim.openstreetmap.org/**', (route) => {
    const a = answers[Math.min(i++, answers.length - 1)];
    const u = new URL(route.request().url());
    return route.fulfill({
      json: { lat: u.searchParams.get('lat'), lon: u.searchParams.get('lon'), name: a.name, display_name: a.name, address: { country: a.country, country_code: a.cc } },
    });
  });
  // Spar OpenStreetMap og Esri for kortbilleder under test
  await p.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) => route.abort());
}

async function signUp(p: Page, name: string, email: string) {
  await p.addLocatorHandler(p.getByRole('button', { name: /^(Fedt!|Great!)$/ }), (btn) => btn.click());
  await p.goto('/');
  await p.getByRole('tab', { name: 'Opret profil' }).click();
  await p.getByLabel('Dit navn').fill(name);
  await p.getByLabel('E-mail').fill(email);
  await p.getByLabel('Adgangskode').fill(password);
  await p.locator('form').getByRole('button', { name: 'Opret profil' }).click();
  await expect(p.getByText('Din logbog er tom – endnu!')).toBeVisible();
}

async function pinOnMap(p: Page, x: number, y: number) {
  await p.goto('/');
  await p.locator('.map').click({ position: { x, y } });
  await expect(p.getByRole('dialog', { name: 'Nyt sted' })).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await fakeGeocoding(page);
});

test.afterAll(async () => {
  await page.close();
});

test('opret profil', async () => {
  await signUp(page, 'Alice', emailA);
});

test('sæt en pin ved at klikke på kortet', async () => {
  await pinOnMap(page, 380, 300);
  await expect(page.getByLabel('Navn på stedet')).toHaveValue('Lissabon');
  await page.getByRole('button', { name: 'Gem sted' }).click();
  await expect(page.getByText('Stedet er gemt! Tilføj nu nogle billeder')).toBeVisible();
  await expect(page.locator('h1')).toContainText('Lissabon');
  lisbonUrl = page.url();
});

test('upload et billede – miniature og datoforslag fra EXIF', async () => {
  await page.locator('input[type=file]').setInputFiles(FIXTURE);
  const img = page.locator('.gallery__item img');
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute('src', /\.thumb\.jpg/);
  await expect(page.getByText('Dine billeder er taget')).toContainText('2. dec. 2024');
  await page.getByRole('button', { name: 'Brug datoerne' }).click();
  await expect(page.locator('.place-header p').first()).toContainText('2. dec. 2024');
});

test('redigér: ny rejse, stjerner og mærke', async () => {
  await page.getByRole('button', { name: 'Redigér' }).click();
  const dialog = page.getByRole('dialog', { name: 'Redigér sted' });
  await dialog.getByLabel('Del af en rejse').selectOption({ label: '➕ Ny rejse…' });
  await dialog.getByLabel('Navn på den nye rejse').fill('Sydeuropa');
  await dialog.getByRole('radio', { name: '5 stjerner' }).click();
  await dialog.getByRole('button', { name: /Mad/ }).click();
  await dialog.getByRole('button', { name: 'Gem ændringer' }).click();
  await expect(page.locator('.toast', { hasText: 'Stedet er gemt' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sydeuropa/ })).toBeVisible();
});

test('andet sted i samme rejse med datoer', async () => {
  await pinOnMap(page, 650, 200) // væk fra Lissabons billedpin;
  const dialog = page.getByRole('dialog', { name: 'Nyt sted' });
  await expect(dialog.getByLabel('Navn på stedet')).toHaveValue('Rom');
  await dialog.getByLabel('Fra').fill('2024-12-10');
  await dialog.getByLabel('Til').fill('2024-12-12');
  await dialog.getByLabel('Del af en rejse').selectOption({ label: '🧳 Sydeuropa' });
  await dialog.getByRole('button', { name: 'Gem sted' }).click();
  await expect(page.locator('h1')).toContainText('Rom');
});

test('rejsen viser ruten med begge stop', async () => {
  await page.goto('/rejser');
  await page.getByRole('link', { name: /Sydeuropa/ }).click();
  await expect(page.locator('.route .place-card')).toHaveCount(2);
  await expect(page.locator('.route__leg')).toContainText('km');
});

test('tidslinjen viser 2024 med begge steder og billedet', async () => {
  await page.goto('/tidslinje');
  await expect(page.locator('#aar-2024')).toBeVisible();
  await expect(page.locator('.timeline__entry')).toHaveCount(2);
  await expect(page.locator('.timeline__photos img')).toHaveCount(1);
});

test('statistikken tæller lande', async () => {
  await page.goto('/statistik');
  await expect(page.locator('.stats').first()).toContainText('2lande');
  await expect(page.getByRole('link', { name: /Se dit rejseår/ })).toBeVisible();
});

test('rejseåret 2024 – og et billede, der kan deles', async () => {
  await page.goto('/rejsear/2024');
  await expect(page.locator('.year-hero h1')).toHaveText('2024');
  await expect(page.getByText('Alices rejseår')).toBeVisible();
  await expect(page.locator('.year-stat').first()).toContainText('2lande');
  await expect(page.getByRole('heading', { name: 'Nye lande i år' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Årets rejser' })).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Gem som billede' }).click()]);
  expect(download.suggestedFilename()).toBe('mit-rejsear-2024.png');
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.length).toBeGreaterThan(20_000);
});

test('en anden bruger kan ikke se Alices sted', async ({ browser }) => {
  const other = await browser.newPage();
  await fakeGeocoding(other);
  await signUp(other, 'Bob', emailB);
  await other.goto(new URL(lisbonUrl).pathname);
  await expect(other.getByText('Stedet kunne ikke hentes')).toBeVisible();
  // Ryd op efter Bob
  await other.goto('/profil/indstillinger');
  await other.getByRole('button', { name: 'Slet konto…' }).click();
  await other.getByLabel(/for at bekræfte/).fill('SLET');
  await other.getByRole('button', { name: 'Slet alt permanent' }).click();
  await expect(other.getByRole('tab', { name: 'Log ind' })).toBeVisible();
  await other.close();
});

test('indstillinger huskes efter genindlæsning', async () => {
  await page.goto('/profil/indstillinger');
  const toggle = page.getByRole('switch', { name: /Find stednavne automatisk/ });
  await expect(toggle).toBeChecked();
  await toggle.uncheck({ force: true });
  await expect(page.locator('.toast', { hasText: 'Indstillingen er gemt' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('switch', { name: /Find stednavne automatisk/ })).not.toBeChecked();
});

test('eksportér data', async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Kun data/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^rejselogbog-data-.*\.zip$/);
});

test('slet konto', async () => {
  await page.getByRole('button', { name: 'Slet konto…' }).click();
  await page.getByLabel(/for at bekræfte/).fill('SLET');
  await page.getByRole('button', { name: 'Slet alt permanent' }).click();
  await expect(page.getByRole('tab', { name: 'Log ind' })).toBeVisible();
  // Kan ikke logge ind igen
  await page.getByLabel('E-mail').fill(emailA);
  await page.getByLabel('Adgangskode').fill(password);
  await page.locator('form').getByRole('button', { name: 'Log ind' }).click();
  await expect(page.getByText('Forkert e-mail eller adgangskode.')).toBeVisible();
});
