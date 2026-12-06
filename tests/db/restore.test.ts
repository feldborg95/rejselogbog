// Eksportér fra én konto og gendan på en anden – mod en rigtig database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasDb, newUser, placeInput, removeUser, type TestUser } from './helpers';

describe.skipIf(!hasDb)('gendan fra backup', async () => {
  const { supabase } = await import('../../src/lib/supabase');
  const api = await import('../../src/lib/api');
  const myData = await import('../../src/lib/myData');
  const restore = await import('../../src/lib/restore');

  let a: TestUser;
  let b: TestUser;
  const signIn = (u: TestUser) => supabase.auth.signInWithPassword({ email: u.email, password: u.password });

  beforeAll(async () => {
    a = await newUser('backup-a');
    b = await newUser('backup-b');
    await signIn(a);
    const t = await api.createTrip('Sommer', 'Med familien');
    const l = await api.createPlace(placeInput('Lissabon', { trip_id: t.id, rating: 5, tags: ['Mad'], notes: 'Pastéis!' }) as never);
    await api.createJournalEntry(l.id, '2024-12-02', 'Sporvogn 28 op ad bakkerne');
    await api.createPlace(placeInput('Tokyo', { status: 'wishlist', visited_from: null, visited_to: null }) as never);
  });

  afterAll(async () => {
    await supabase.auth.signOut().catch(() => undefined);
    await removeUser(a);
    await removeUser(b);
  });

  it('gendanner alt på en ny konto – og springer det hele over anden gang', async () => {
    const { blob } = await myData.exportMyData(false, () => undefined);
    const backup = await restore.parseBackup(blob);

    await supabase.auth.signOut();
    await signIn(b);
    const plan = restore.planRestore(backup, await api.listPlaces(), await api.listTrips());
    expect(plan.toCreate).toHaveLength(2);
    expect(plan.newTrips).toEqual([{ name: 'Sommer', description: 'Med familien' }]);

    const result = await restore.restoreBackup(b.id, backup, plan, { profile: false }, () => undefined);
    expect(result).toMatchObject({ places: 2, trips: 1, photos: 0, journal: 1, skipped: 0, failed: [] });

    const places = await api.listPlaces();
    const lisbon = places.find((p) => p.name === 'Lissabon')!;
    expect(lisbon).toMatchObject({ rating: 5, tags: ['Mad'], notes: 'Pastéis!', status: 'visited' });
    expect(lisbon.trip_id).toBe((await api.listTrips())[0].id);
    expect(places.find((p) => p.name === 'Tokyo')?.status).toBe('wishlist');
    const journal = await api.listJournal([lisbon.id]);
    expect(journal.map((e) => [e.entry_date, e.body])).toEqual([['2024-12-02', 'Sporvogn 28 op ad bakkerne']]);

    // Anden gang: intet nyt
    const again = restore.planRestore(backup, await api.listPlaces(), await api.listTrips());
    expect(again.toCreate).toEqual([]);
    expect(again.duplicates).toHaveLength(2);
  });
});
