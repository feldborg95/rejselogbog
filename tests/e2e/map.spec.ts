// Kortsiden: billedpins, buede ruter, klik på et land og "Afspil dine rejser".
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

/** Et punkt på skærmen, hvor et farvet land faktisk er øverst (ikke dækket af en pin) */
async function pointOnCountry(page: Page) {
  return page.evaluate(() => {
    for (const path of document.querySelectorAll<SVGPathElement>('.leaflet-overlay-pane path.leaflet-interactive')) {
      const r = path.getBoundingClientRect();
      for (let y = r.top + 2; y < r.bottom; y += 4) {
        for (let x = r.left + 2; x < r.right; x += 4) {
          if (document.elementFromPoint(x, y) === path) return { x, y };
        }
      }
    }
    return null;
  });
}

test('billedpins, landepanel og afspilning af rejserne', async ({ browser }) => {
  // Reduceret bevægelse: kortet hopper i stedet for at flyve, så testen er stabil
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await fakeExternal(context, ['Lissabon', 'Rom']);
  await signUp(page, 'Kortfan', uniqueEmail('map'));

  await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-01');
    await d.getByLabel('Til').fill('2024-05-04');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await addPlaceViaMap(page, 650, 200, async (d) => {
    await d.getByLabel('Fra').fill('2024-06-10');
  });

  // Billedpin for stedet med billede, almindelig pin for det uden
  await page.goto('/');
  await expect(page.locator('.photo-pin img')).toHaveCount(1);
  await expect(page.locator('.pin--place')).toHaveCount(1);
  // Billedpins kan slås fra
  await page.getByRole('button', { name: 'Billedpins' }).click();
  await expect(page.locator('.photo-pin')).toHaveCount(0);
  await page.getByRole('button', { name: 'Billedpins' }).click();
  await expect(page.locator('.photo-pin')).toHaveCount(1);

  // Zoomet ud: klik på et farvet land åbner panelet med landets minder
  await expect(page.locator('.map-page__hint')).toContainText('sætte en pin');
  const hint = page.locator('.map-page__hint');
  for (let i = 0; i < 5 && !(await hint.textContent())?.includes('farvet land'); i++) {
    await page.locator('.leaflet-control-zoom-out').click();
    await page.waitForTimeout(400);
  }
  await expect(hint).toContainText('farvet land');
  await expect.poll(() => pointOnCountry(page)).not.toBeNull();
  const pt = (await pointOnCountry(page))!;
  await page.mouse.click(pt.x, pt.y);
  const panel = page.locator('.country-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('h2')).toHaveText(/Portugal|Italien/);
  await expect(panel).toContainText('1 sted');
  await expect(panel).toContainText(/Første besøg(maj|jun)\.? 2024/);

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('.country-panel').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // "Sæt en pin her" åbner formularen for et nyt sted
  await panel.getByRole('button', { name: 'Sæt en pin her' }).click();
  await expect(panel).toHaveCount(0);
  const dialog = page.getByRole('dialog', { name: 'Nyt sted' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuller' }).click();

  // Escape lukker panelet
  await page.mouse.click(pt.x, pt.y);
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  // Afspil dine rejser: Lissabon først, så Rom – med tællere
  await page.getByRole('button', { name: 'Afspil dine rejser' }).click();
  const player = page.getByRole('region', { name: 'Afspil dine rejser' });
  await expect(player).toBeVisible();
  await expect(player).toContainText('Lissabon');
  await expect(player).toContainText(/maj\.? 2024/);
  await expect(player).toContainText('1/2');
  await expect(player).toContainText('Rom');
  await expect(player).toContainText('2 lande');
  await expect(player).toContainText('2/2');
  await expect(player.getByRole('button', { name: 'Afspil' })).toBeVisible(); // færdig → pause-knappen bliver til afspil
  await expect(page.locator('.map-controls')).toHaveCount(0);

  const axePlayer = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include('.player').analyze();
  expect(axePlayer.violations.map((v) => v.id)).toEqual([]);

  // Skyderen spoler tilbage
  await player.getByRole('slider', { name: 'Tidspunkt' }).fill('1');
  await expect(player).toContainText('Lissabon');
  await expect(page.locator('.leaflet-marker-pane .photo-pin, .leaflet-marker-pane .pin')).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(player).toHaveCount(0);
  await expect(page.locator('.map-controls')).toBeVisible();
  await expect(page.locator('.leaflet-marker-pane .photo-pin, .leaflet-marker-pane .pin')).toHaveCount(2);

  await deleteAccount(page);
  await context.close();
});
