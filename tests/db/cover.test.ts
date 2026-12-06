// Forsidebillede og rækkefølge mod en rigtig database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JPEG, hasDb, newUser, placeInput, removeUser, type TestUser } from './helpers';

describe.skipIf(!hasDb)('forsidebillede og rækkefølge', async () => {
  const { supabase } = await import('../../src/lib/supabase');
  const api = await import('../../src/lib/api');
  let user: TestUser;
  let placeId: string;
  const ids: string[] = [];

  beforeAll(async () => {
    user = await newUser('cover');
    await supabase.auth.signInWithPassword({ email: user.email, password: user.password });
    placeId = (await api.createPlace(placeInput('Rom') as never)).id;
    for (const name of ['a', 'b', 'c']) {
      const path = `${user.id}/${placeId}/${name}.jpg`;
      await supabase.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' });
      const { data } = await supabase.from('photos').insert({ place_id: placeId, storage_path: path }).select('id').single();
      ids.push(data!.id);
    }
  });

  afterAll(async () => {
    await supabase.auth.signOut().catch(() => undefined);
    await removeUser(user);
  });

  it('uden valg er det første billede forside', async () => {
    const place = (await api.listPlaces()).find((p) => p.id === placeId)!;
    expect(place.cover_photo_id).toBeNull();
    expect(place.cover_url).toContain('a.jpg');
  });

  it('et valgt forsidebillede bruges på kort og lister', async () => {
    await api.setCoverPhoto(placeId, ids[2]);
    const place = (await api.listPlaces()).find((p) => p.id === placeId)!;
    expect(place.cover_photo_id).toBe(ids[2]);
    expect(place.cover_url).toContain('c.jpg');
  });

  it('peger forsiden på et slettet billede, bruges det første', async () => {
    const photos = await api.listPhotos(placeId);
    await api.deletePhoto(photos.find((p) => p.id === ids[2])!);
    const place = (await api.listPlaces()).find((p) => p.id === placeId)!;
    expect(place.cover_url).toContain('a.jpg');
  });

  it('egen rækkefølge gemmes og bruges overalt', async () => {
    const photos = await api.listPhotos(placeId); // a, b
    await api.savePhotoOrder([photos[1], photos[0]]);
    expect((await api.listPhotos(placeId)).map((p) => p.storage_path.split('/').pop())).toEqual(['b.jpg', 'a.jpg']);
    const timeline = (await api.listPlacesWithPhotos()).find((p) => p.id === placeId)!;
    expect(timeline.photos[0].url).toContain('b');
  });
});
