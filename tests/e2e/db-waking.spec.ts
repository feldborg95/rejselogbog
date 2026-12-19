// Når databasen er ved at vågne (fx efter en pause hos Supabase), prøver appen selv igen –
// og hvis den slet ikke svarer, vises en dansk forklaring med en "Prøv igen"-knap.
import { expect, test } from '@playwright/test';
import { addPlaceViaMap, deleteAccount, fakeExternal, signUp, uniqueEmail } from './helpers';

test('databasen vågner – appen venter og prøver igen', async ({ page, context }) => {
  test.setTimeout(90_000);
  await fakeExternal(context);
  await signUp(page, 'Søvnig', uniqueEmail('waking'));
  await addPlaceViaMap(page, 380, 300);

  // De første svar er "Service Unavailable", så svarer databasen igen
  let failures = 2;
  await page.route('**/rest/v1/places?**', (route) =>
    route.request().method() === 'GET' && failures-- > 0 ? route.fulfill({ status: 503, json: { message: 'The connection to the database timed out' } }) : route.continue(),
  );
  await page.goto('/');
  await expect(page.getByText('Databasen vågner op – et øjeblik…')).toBeVisible();
  await expect(page.locator('.place-card')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.getByText('Databasen vågner op')).toHaveCount(0);

  // Svarer den slet ikke, vises en dansk fejl med "Prøv igen" – og ingen misvisende 0'er
  await page.unrouteAll();
  await page.route('**/rest/v1/places?**', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ status: 503, json: { code: 'PGRST003', message: 'The connection to the database timed out' } }) : route.continue(),
  );
  await page.reload();
  const alert = page.locator('.load-error');
  await expect(alert).toContainText('Databasen svarer ikke lige nu', { timeout: 30_000 });
  await expect(page.locator('.stats')).toHaveCount(0);

  // Databasen er vågen igen → "Prøv igen" henter det hele
  await page.unrouteAll();
  await alert.getByRole('button', { name: 'Prøv igen' }).click();
  await expect(page.locator('.place-card')).toHaveCount(1);

  await deleteAccount(page);
});
