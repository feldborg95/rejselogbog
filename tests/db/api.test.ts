// Appens egne datafunktioner (src/lib/api.ts m.fl.) mod en rigtig database.
// Fanger fx forespørgsler, som PostgREST afviser – som tidslinjefejlen.
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JPEG, admin, hasDb, newUser, placeInput, removeUser, type TestUser } from './helpers';

describe.skipIf(!hasDb)('appens datafunktioner', async () => {
  // Importeres først her, så klienten bygges med de rigtige miljøvariabler
  const { supabase } = await import('../../src/lib/supabase');
  const api = await import('../../src/lib/api');
  const account = await import('../../src/lib/account');
  const myData = await import('../../src/lib/myData');

  let user: TestUser;
  let lisbon: string;
  let rome: string;
  let tripId: string;

  /** Upload en fil direkte (appens uploadPhoto kræver en browser til at formindske billedet) */
  async function addPhoto(placeId: string, name: string, withThumb: boolean, takenAt: string | null = null) {
    const path = `${user.id}/${placeId}/${name}.jpg`;
    await supabase.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' });
    if (withThumb) await supabase.storage.from('photos').upload(api.thumbPath(path), JPEG, { contentType: 'image/jpeg' });
    const { error } = await supabase.from('photos').insert({ place_id: placeId, storage_path: path, taken_at: takenAt });
    expect(error).toBeNull();
    return path;
  }

  beforeAll(async () => {
    user = await newUser('api');
    const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: user.password });
    expect(error).toBeNull();

    tripId = (await api.createTrip('Sydeuropa')).id;
    lisbon = (await api.createPlace(placeInput('Lissabon', { trip_id: tripId, rating: 5, tags: ['Mad'] }) as never)).id;
    rome = (
      await api.createPlace(
        placeInput('Rom', { country: 'Italien', country_code: 'IT', lat: 41.9, lng: 12.5, visited_from: '2025-06-10', visited_to: null }) as never,
      )
    ).id;
    await api.createPlace(placeInput('Tokyo', { status: 'wishlist', visited_from: null, visited_to: null }) as never);

    await addPhoto(lisbon, 'a', true, '2024-12-02T10:00:00Z');
    await addPhoto(lisbon, 'b', false, '2024-12-03T10:00:00Z');
    await addPhoto(rome, 'c', false);
  });

  afterAll(async () => {
    await supabase.auth.signOut().catch(() => undefined);
    await removeUser(user);
  });

  it('listPlaces henter steder med antal billeder og forsidebillede', async () => {
    const places = await api.listPlaces();
    expect(places.map((p) => p.name).sort()).toEqual(['Lissabon', 'Rom', 'Tokyo']);
    const l = places.find((p) => p.id === lisbon)!;
    expect(l.photo_count).toBe(2);
    expect(l.tags).toEqual(['Mad']);
    expect(l.trip_id).toBe(tripId);
    // Lissabons første billede har en miniature – den skal bruges
    expect(l.cover_url).toContain('a.thumb.jpg');
    // Roms billede har ingen miniature – så bruges originalen
    expect(places.find((p) => p.id === rome)!.cover_url).toContain('c.jpg');
  });

  it('listPlacesWithPhotos (tidslinjen) virker og udelader ønsker', async () => {
    const rows = await api.listPlacesWithPhotos(8);
    expect(rows.map((r) => r.name).sort()).toEqual(['Lissabon', 'Rom']);
    const l = rows.find((r) => r.id === lisbon)!;
    expect(l.photo_count).toBe(2);
    expect(l.photos).toHaveLength(2);
    expect(l.photos.every((p) => p.url)).toBe(true);
  });

  it('listPhotos sorterer efter optagelsestid og giver miniature-links', async () => {
    const photos = await api.listPhotos(lisbon);
    expect(photos.map((p) => p.storage_path.split('/').pop())).toEqual(['a.jpg', 'b.jpg']);
    expect(photos[0].thumb_url).toContain('a.thumb.jpg');
    expect(photos[1].thumb_url).toContain('b.jpg'); // fallback til original
  });

  it('createMissingThumbnails finder billeder uden miniature', async () => {
    // Uden browser kan miniaturen ikke tegnes, men den skal finde de to manglende
    const totals: number[] = [];
    await api.createMissingThumbnails((_, total) => totals.push(total));
    expect(totals[0]).toBe(2);
  });

  it('patchPlace flytter et ønske til besøgt og lægger det i en rejse', async () => {
    const tokyo = (await api.listPlaces()).find((p) => p.name === 'Tokyo')!;
    const updated = await api.patchPlace(tokyo.id, { status: 'visited', trip_id: tripId, visited_from: '2025-01-01' });
    expect(updated.status).toBe('visited');
    expect(updated.trip_id).toBe(tripId);
  });

  it('databasen afviser ugyldige værdier', async () => {
    const bad = [
      { rating: 6 },
      { status: 'måske' },
      { visited_from: '2024-12-10', visited_to: '2024-12-01' },
      { country_code: 'dk' },
    ];
    for (const extra of bad) {
      const { error } = await supabase.from('places').insert(placeInput('Ugyldig', extra));
      expect(error, JSON.stringify(extra)).not.toBeNull();
    }
    const { error } = await supabase.from('profiles').upsert({ id: user.id, settings: [1, 2, 3] });
    expect(error).not.toBeNull();
  });

  it('indstillinger gemmes på kontoen og hentes igen', async () => {
    await account.loadAccount(user.id);
    await account.saveSettings(user.id, { avatar: '🦊', lookupNames: false });
    await account.saveProfile(user.id, { display_name: 'Test', home_country_code: 'DK' });
    account.resetAccount();
    await account.loadAccount(user.id);
    expect(account.getSettings()).toMatchObject({ avatar: '🦊', lookupNames: false, countHomeCountry: true });
  });

  it('countMyData tæller rigtigt', async () => {
    expect(await myData.countMyData()).toEqual({ places: 3, wishes: 0, trips: 1, photos: 3 });
  });

  it('eksporten indeholder alle data i åbne formater', async () => {
    const { blob, filename } = await myData.exportMyData(true, () => undefined);
    expect(filename).toMatch(/^rejselogbog-alt-\d{4}-\d{2}-\d{2}\.zip$/);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const names = Object.keys(files);
    expect(names).toEqual(expect.arrayContaining(['LÆS MIG.txt', 'data.json', 'steder.csv', 'steder.geojson']));
    expect(names.filter((n) => n.startsWith('billeder/') && n.endsWith('.jpg'))).toHaveLength(3);
    expect(names.some((n) => n.includes('.thumb.'))).toBe(false); // miniaturer er ikke dine data – kun originalerne
    const data = JSON.parse(strFromU8(files['data.json']));
    expect(data.places).toHaveLength(3);
    expect(data.trips[0].name).toBe('Sydeuropa');
    expect(strFromU8(files['steder.csv'])).toContain('Lissabon;Portugal;PT');
  });

  it('deletePlace fjerner stedet og dets filer inkl. miniaturer', async () => {
    await api.deletePlace(lisbon);
    const { data } = await supabase.storage.from('photos').list(`${user.id}/${lisbon}`);
    expect(data ?? []).toEqual([]);
    const { data: rows } = await supabase.from('photos').select('id').eq('place_id', lisbon);
    expect(rows).toEqual([]);
  });

  it('slet konto fjerner alt – rækker, filer og selve brugeren', async () => {
    await myData.deleteMyAccount(user.id, () => undefined);
    const a = admin();
    for (const table of ['places', 'trips', 'photos', 'profiles']) {
      const col = table === 'profiles' ? 'id' : 'user_id';
      const { data } = await a.from(table).select('id').eq(col, user.id);
      expect(data, table).toEqual([]);
    }
    const { data: files } = await a.storage.from('photos').list(user.id);
    expect(files ?? []).toEqual([]);
    const { data: u } = await a.auth.admin.getUserById(user.id);
    expect(u.user).toBeNull();
  });
});
