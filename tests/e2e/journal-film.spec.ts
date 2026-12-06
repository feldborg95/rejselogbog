// Dagbog, rejsefilm, rejsekalender og "Hvor nu?".
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

async function axe(page: Page, selector: string) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).include(selector).exclude('.leaflet-tile-pane').analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('dagbog, rejsefilm, kalender og hvor nu', async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await fakeExternal(context, ['Lissabon', 'Rom']);
  await signUp(page, 'Dagbogsfan', uniqueEmail('journal'));

  // Lissabon på rejsen "Sydeuropa", 1.–3. maj
  await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-01');
    await d.getByLabel('Til').fill('2024-05-03');
    await d.getByLabel('Del af en rejse').selectOption({ label: '➕ Ny rejse…' });
    await d.getByLabel('Navn på den nye rejse').fill('Sydeuropa');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);

  // Dagbogen viser hver dag på besøget (og dagen billedet er taget)
  const journal = page.locator('.journal');
  await expect(journal.locator('.journal__day')).toHaveCount(4);
  await expect(journal.locator('.journal__day').first()).toContainText('Dag 1');
  await expect(journal.locator('.journal__photos img')).toHaveCount(1);
  await journal.getByRole('button', { name: 'Skriv om dagen' }).first().click();
  await journal.getByPlaceholder('Hvad skete der i dag?').fill('Sporvogn 28 op ad bakkerne og pastéis i Belém');
  await journal.getByRole('button', { name: 'Gem', exact: true }).click();
  await expect(page.locator('.toast', { hasText: 'Dagbogen er gemt' })).toBeVisible();
  await expect(journal.locator('.journal__entry')).toContainText('Sporvogn 28');

  // Redigér
  await journal.getByRole('button', { name: 'Redigér indlægget' }).click();
  await journal.locator('textarea').fill('Sporvogn 28 op ad bakkerne, pastéis i Belém og fado om aftenen');
  await journal.getByRole('button', { name: 'Gem', exact: true }).click();
  await expect(journal.locator('.journal__entry')).toContainText('fado om aftenen');

  // En anden dag uden for besøget
  await journal.getByRole('button', { name: 'Skriv om en anden dag' }).click();
  await journal.getByLabel('Dato').fill('2024-05-04');
  await journal.getByPlaceholder('Hvad skete der i dag?').last().fill('Toget mod Rom');
  await journal.getByRole('button', { name: 'Gem', exact: true }).click();
  await expect(journal.locator('.journal__entry')).toHaveCount(2);
  await axe(page, '.journal');

  // Bliver efter genindlæsning
  await page.reload();
  await expect(page.locator('.journal__entry')).toHaveCount(2);

  // Rom på samme rejse
  await addPlaceViaMap(page, 650, 200, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-05');
    await d.getByLabel('Del af en rejse').selectOption({ label: '🧳 Sydeuropa' });
  });

  // Rejsen: dag for dag
  await page.goto('/rejser');
  await page.getByRole('link', { name: /Sydeuropa/ }).click();
  const days = page.locator('.trip-journal');
  await expect(days).toContainText('Dag for dag');
  await expect(days.locator('.journal__day')).toHaveCount(2);
  await expect(days.locator('.journal__day').first()).toContainText('Dag 1');
  await expect(days.locator('.journal__day').last()).toContainText('Dag 4');

  // Rejsefilmen
  const tripUrl = page.url();
  await page.getByRole('link', { name: 'Se rejsefilm' }).click();
  const film = page.getByRole('dialog', { name: 'Rejsefilm: Sydeuropa' });
  await expect(film).toBeVisible();
  await expect(film.locator('h1')).toHaveText('Sydeuropa');
  await expect(film).toContainText('2 stop');
  // Filmen kører af sig selv videre til første stop
  await expect(film.locator('.film__label')).toContainText('Lissabon', { timeout: 8000 });
  await page.keyboard.press('Space'); // pause, så testen styrer tempoet
  await expect(film.getByRole('button', { name: 'Afspil' })).toBeVisible();
  await expect(film.locator('.film__label')).toContainText('Dag 1');
  await page.keyboard.press('ArrowRight');
  await expect(film.locator('blockquote')).toContainText('Sporvogn 28');
  await page.keyboard.press('ArrowRight');
  await expect(film.locator('blockquote')).toContainText('Toget mod Rom');
  await page.keyboard.press('ArrowRight');
  await expect(film.locator('.film__photo')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(film.locator('.film__label')).toContainText('Rom');
  await page.keyboard.press('ArrowRight');
  await expect(film.locator('.film__stats')).toContainText('2 stop');
  await axe(page, '.film');
  // Slutningen: se igen eller luk
  await expect(film.getByRole('button', { name: 'Se igen' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  expect(page.url()).toBe(tripUrl);

  // Årets film
  await page.goto('/rejsear/2024');
  await page.getByRole('link', { name: 'Se årets film' }).click();
  await expect(page.getByRole('dialog', { name: 'Rejsefilm: Dit rejseår 2024' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/rejsear\/2024$/);

  // Tidslinjen viser dagbogen
  await page.goto('/tidslinje');
  await expect(page.locator('.timeline__journal')).toContainText('fado om aftenen');

  // Søgning finder dagbogen
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('fado');
  await expect(page.getByRole('option', { name: /fado om aftenen/ })).toBeVisible();
  await page.keyboard.press('Escape');

  // Statistik: rejsekalender og hvor nu
  await page.goto('/statistik');
  const calendar = page.locator('#kalender');
  await expect(calendar).toContainText('4 dage af sted');
  await expect(calendar).toContainText('3 dage i træk');
  await expect(calendar).toContainText('Mest på farten i maj');
  await expect(calendar.locator('.calendar__cell--on')).toHaveCount(4);
  await expect(page.locator('#hvor-nu')).toContainText('Hvor nu?');
  await axe(page, '#kalender');
  await axe(page, '#hvor-nu');

  // Kortet har også et "Hvor nu?"-kort
  await page.goto('/');
  await expect(page.locator('.where-next--compact')).toBeVisible();

  await deleteAccount(page);
  await context.close();
});
