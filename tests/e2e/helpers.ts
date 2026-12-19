import { expect, type BrowserContext, type Page } from '@playwright/test';

export const PASSWORD = 'test-password-123';
export const uniqueEmail = (label: string) => `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.local`;

/**
 * Stednavne slås op hos OpenStreetMap – i tests svarer vi selv. Kortbilleder blokeres,
 * så testene ikke belaster OpenStreetMap og Esri. (På context-niveau, så det også
 * gælder kald fra service workeren.)
 */
export async function fakeExternal(target: Page | BrowserContext, names = ['Lissabon', 'Rom', 'Paris']) {
  const countries: Record<string, [string, string]> = { Lissabon: ['Portugal', 'pt'], Rom: ['Italien', 'it'], Paris: ['Frankrig', 'fr'] };
  let i = 0;
  await target.route('https://nominatim.openstreetmap.org/**', (route) => {
    const name = names[Math.min(i++, names.length - 1)];
    const [country, cc] = countries[name] ?? ['Danmark', 'dk'];
    const u = new URL(route.request().url());
    return route.fulfill({
      json: { lat: u.searchParams.get('lat'), lon: u.searchParams.get('lon'), name, display_name: name, address: { country, country_code: cc } },
    });
  });
  await target.route(/tile\.openstreetmap\.org|arcgisonline\.com/, (route) => route.abort());
}

/** Luk fejringen af nye milepæle automatisk, når den dukker op midt i en test */
export async function autoDismissCelebrations(p: Page) {
  await p.addLocatorHandler(p.getByRole('button', { name: /^(Fedt!|Great!)$/ }), (btn) => btn.click());
}

export async function signUp(p: Page, name: string, email: string) {
  await autoDismissCelebrations(p);
  await p.goto('/');
  await p.getByRole('tab', { name: 'Opret profil' }).click();
  await p.getByLabel('Dit navn').fill(name);
  await p.getByLabel('E-mail').fill(email);
  await p.getByLabel('Adgangskode').fill(PASSWORD);
  await p.locator('form').getByRole('button', { name: 'Opret profil' }).click();
  await expect(p.getByText('Din logbog er tom – endnu!')).toBeVisible();
}

/** Klik på kortet og gem stedet (navnet kommer fra fakeExternal) */
export async function addPlaceViaMap(p: Page, x: number, y: number, extra?: (dialog: ReturnType<Page['getByRole']>) => Promise<void>) {
  await p.goto('/');
  await p.locator('.map').click({ position: { x, y } });
  const dialog = p.getByRole('dialog', { name: 'Nyt sted' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Navn på stedet')).not.toHaveValue('');
  if (extra) await extra(dialog);
  await dialog.getByRole('button', { name: 'Gem sted' }).click();
  await expect(p.locator('.place-header h1')).toBeVisible();
  return p.url();
}

export async function deleteAccount(p: Page) {
  await p.goto('/profil/indstillinger');
  await p.getByRole('button', { name: 'Slet konto…' }).click();
  await p.getByLabel(/for at bekræfte/).fill('SLET');
  await p.getByRole('button', { name: 'Slet alt permanent' }).click();
  await expect(p.getByRole('tab', { name: 'Log ind' })).toBeVisible();
}
