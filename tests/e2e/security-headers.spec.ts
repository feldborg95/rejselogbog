// Sikkerheds-headers: siden sendes med en streng CSP m.m. – og appen virker stadig fuldt ud under den.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('headers er på plads, og intet i appen blokeres af sikkerhedsreglen', async ({ page, context, request }) => {
  test.setTimeout(90_000);
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'unsafe-eval';/); // ingen inline-scripts eller fremmede domæner
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['cross-origin-opener-policy']).toBe('same-origin');

  // Saml alle brud på sikkerhedsreglen, mens vi bruger appen
  await context.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  const violations = async () => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);

  await fakeExternal(context);
  await signUp(page, 'Sikker', uniqueEmail('csp'));
  // Temaet sættes stadig før siden tegnes (scriptet ligger nu i sin egen fil)
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/light|dark/);

  await addPlaceViaMap(page, 380, 300, async (d) => {
    await d.getByLabel('Fra').fill('2024-05-01');
    await d.getByLabel('Del af en rejse').selectOption({ label: '➕ Ny rejse…' });
    await d.getByLabel('Navn på den nye rejse').fill('Testrejse');
  });
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/lissabon.jpg');
  await expect(page.locator('.gallery__item img')).toHaveCount(1);
  await expect.poll(() => page.locator('.gallery__item img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await violations()).toEqual([]);

  for (const path of ['/', '/tidslinje', '/statistik', '/rejser', '/profil', '/rejsear/2024']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await violations(), path).toEqual([]);
  }

  await page.goto('/rejser');
  await page.getByRole('link', { name: /Testrejse/ }).click();
  await page.getByRole('link', { name: 'Se rejsefilm' }).click();
  await expect(page.getByRole('dialog', { name: /Rejsefilm/ })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await violations()).toEqual([]);
  await page.keyboard.press('Escape');

  await deleteAccount(page);
});
