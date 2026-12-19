// Tilgængelighed: alle hovedsider tjekkes med axe (WCAG 2.1 A og AA) i lys og mørk tilstand.
// Fanger fx for lav kontrast, knapper uden navn og felter uden label.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

let page: Page;
let placeUrl = '';

async function audit(name: string) {
  // Vent til siden er færdig med at hente
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // Leaflets egne kortkontroller og kortbilleder er uden for vores kontrol
    .exclude('.leaflet-control-attribution')
    .exclude('.leaflet-tile-pane')
    .analyze();
  const problems = result.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    help: v.help,
    where: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
  }));
  expect(problems, `${name}: ${JSON.stringify(problems, null, 2)}`).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
  // axe kræver en side fra en egen context. Reduceret bevægelse: ingen halvgennemsigtige
  // elementer midt i en animation, når kontrasten måles.
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await fakeExternal(context);
});

test.afterAll(async () => {
  // Slet testkontoen, hvis den nåede at blive oprettet
  if (placeUrl) await deleteAccount(page).catch(() => undefined);
  await page.context().close();
});

test('login-siden', async () => {
  await page.goto('/');
  await audit('login');
  await page.getByRole('tab', { name: 'Opret profil' }).click();
  await audit('opret profil');
});

test('opret data at tjekke', async () => {
  await signUp(page, 'Axe', uniqueEmail('axe'));
  placeUrl = await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-01');
    await d.getByLabel('Til').fill('2024-05-05');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
});

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme === 'light' ? 'lys' : 'mørk'} tilstand`, () => {
    test.beforeAll(async () => {
      await page.evaluate((t) => localStorage.setItem('rejselogbog:prefs', JSON.stringify({ theme: t })), theme);
    });

    const pages: [string, () => string][] = [
      ['kort', () => '/'],
      ['sted', () => new URL(placeUrl).pathname],
      ['rejser', () => '/rejser'],
      ['tidslinje', () => '/tidslinje'],
      ['statistik', () => '/statistik'],
      ['rejseår', () => '/rejsear/2024'],
      ['importér', () => '/importer'],
      ['importér google', () => '/importer?kilde=google'],
      ['profil', () => '/profil'],
      ['indstillinger', () => '/profil/indstillinger'],
      ['privatliv', () => '/privatliv'],
    ];
    for (const [name, path] of pages) {
      test(name, async () => {
        await page.goto(path());
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await audit(`${name} (${theme})`);
      });
    }

    test('google-import: gennemsyn', async () => {
      await page.goto('/importer?kilde=google');
      await page.getByLabel('Vælg historik-fil').setInputFiles('tests/fixtures/Timeline.json');
      await expect(page.locator('.google-trip').first()).toBeVisible();
      await audit(`google-gennemsyn (${theme})`);
    });

    test('dialog: nyt sted', async () => {
      await page.goto('/');
      await page.locator('.map').click({ position: { x: 650, y: 200 } });
      await expect(page.getByRole('dialog', { name: 'Nyt sted' })).toBeVisible();
      await audit(`nyt sted (${theme})`);
      await page.keyboard.press('Escape');
    });
  });
}
