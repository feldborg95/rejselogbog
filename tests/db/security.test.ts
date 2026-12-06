// Sikkerhed: kan en bruger se eller ændre en andens data? Svaret skal altid være nej.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANON, JPEG, URL, hasDb, newUser, placeInput, removeUser, type TestUser } from './helpers';

describe.skipIf(!hasDb)('sikkerhed (RLS) mellem brugere', () => {
  let a: TestUser;
  let b: TestUser;
  let placeId: string;
  let tripId: string;
  let path: string;

  beforeAll(async () => {
    a = await newUser('alice');
    b = await newUser('bob');

    const trip = await a.client.from('trips').insert({ name: 'Alices rejse' }).select().single();
    expect(trip.error).toBeNull();
    tripId = trip.data!.id;

    const place = await a.client.from('places').insert(placeInput('Lissabon', { trip_id: tripId })).select().single();
    expect(place.error).toBeNull();
    placeId = place.data!.id;

    path = `${a.id}/${placeId}/test.jpg`;
    const up = await a.client.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' });
    expect(up.error).toBeNull();
    const photo = await a.client.from('photos').insert({ place_id: placeId, storage_path: path }).select().single();
    expect(photo.error).toBeNull();
    const entry = await a.client.from('journal_entries').insert({ place_id: placeId, entry_date: '2024-12-02', body: 'Pastéis!' }).select().single();
    expect(entry.error).toBeNull();
  });

  afterAll(async () => {
    await removeUser(a);
    await removeUser(b);
  });

  it('en anden bruger kan ikke se stedet, rejsen, billedet eller profilen', async () => {
    for (const table of ['places', 'trips', 'photos', 'journal_entries']) {
      const { data, error } = await b.client.from(table).select('id');
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
    const { data: profile } = await b.client.from('profiles').select('*').eq('id', a.id);
    expect(profile).toEqual([]);
  });

  it('en anden bruger kan ikke ændre eller slette stedet', async () => {
    await b.client.from('places').update({ name: 'Hacket' }).eq('id', placeId);
    await b.client.from('places').delete().eq('id', placeId);
    const { data } = await a.client.from('places').select('name').eq('id', placeId).single();
    expect(data?.name).toBe('Lissabon');
  });

  it('en anden bruger kan ikke lægge sine steder i en andens rejse', async () => {
    const { error } = await b.client.from('places').insert(placeInput('Snyd', { trip_id: tripId }));
    expect(error).not.toBeNull();
  });

  it('dagbogen: en anden bruger kan hverken skrive i, ændre eller slette en andens', async () => {
    const insert = await b.client.from('journal_entries').insert({ place_id: placeId, entry_date: '2024-12-03', body: 'Snyd' });
    expect(insert.error).not.toBeNull();
    await b.client.from('journal_entries').update({ body: 'Hacket' }).eq('place_id', placeId);
    await b.client.from('journal_entries').delete().eq('place_id', placeId);
    const { data } = await a.client.from('journal_entries').select('body').eq('place_id', placeId);
    expect(data).toEqual([{ body: 'Pastéis!' }]);
  });

  it('dagbogsindlæg slettes sammen med stedet', async () => {
    const tmp = await a.client.from('places').insert(placeInput('Midlertidig')).select().single();
    await a.client.from('journal_entries').insert({ place_id: tmp.data!.id, entry_date: '2024-01-01', body: 'x' });
    await a.client.from('places').delete().eq('id', tmp.data!.id);
    const { data } = await a.client.from('journal_entries').select('id').eq('place_id', tmp.data!.id);
    expect(data).toEqual([]);
  });

  it('en anden bruger kan ikke tilføje billed-rækker til en andens sted', async () => {
    const { error } = await b.client.from('photos').insert({ place_id: placeId, storage_path: `${b.id}/x/y.jpg` });
    expect(error).not.toBeNull();
  });

  it('en anden bruger kan ikke hente, liste eller uploade i en andens billedmappe', async () => {
    const download = await b.client.storage.from('photos').download(path);
    expect(download.error).not.toBeNull();

    const list = await b.client.storage.from('photos').list(`${a.id}/${placeId}`);
    expect(list.data ?? []).toEqual([]);

    const upload = await b.client.storage.from('photos').upload(`${a.id}/${placeId}/ond.jpg`, JPEG, { contentType: 'image/jpeg' });
    expect(upload.error).not.toBeNull();

    const signed = await b.client.storage.from('photos').createSignedUrl(path, 60);
    expect(signed.data?.signedUrl ?? null).toBeNull();
  });

  it('en bruger, der ikke er logget ind, kan ikke se noget', async () => {
    const anon = createClient(URL, ANON, { auth: { persistSession: false } });
    for (const table of ['places', 'trips', 'photos', 'profiles']) {
      const { data } = await anon.from(table).select('id');
      expect(data ?? []).toEqual([]);
    }
    const { error } = await anon.rpc('delete_my_account');
    expect(error).not.toBeNull();
  });

  it('ejeren kan se sine egne data og hente sit billede', async () => {
    const { data } = await a.client.from('places').select('id, trip_id').eq('id', placeId).single();
    expect(data).toEqual({ id: placeId, trip_id: tripId });
    const download = await a.client.storage.from('photos').download(path);
    expect(download.error).toBeNull();
  });
});
