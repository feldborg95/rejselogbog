// Delte rejser og tjeklister: hvad kan en fremmed (uden login) se – og hvad kan de ikke?
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANON, JPEG, URL, hasDb, newUser, placeInput, removeUser, type TestUser } from './helpers';

describe.skipIf(!hasDb)('delte rejser og tjeklister', () => {
  let a: TestUser;
  let b: TestUser;
  let tripId: string;
  let otherTripId: string;
  let lisbon: string;
  let secretPlace: string;
  let sharedPath: string;
  let privatePath: string;
  const token = 'test-token-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const anon = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });

  beforeAll(async () => {
    a = await newUser('share-a');
    b = await newUser('share-b');
    tripId = (await a.client.from('trips').insert({ name: 'Portugal' }).select().single()).data!.id;
    otherTripId = (await a.client.from('trips').insert({ name: 'Hemmelig' }).select().single()).data!.id;
    lisbon = (await a.client.from('places').insert(placeInput('Lissabon', { trip_id: tripId, notes: 'Privat note' })).select().single()).data!.id;
    await a.client.from('places').insert(placeInput('Ønske på rejsen', { trip_id: tripId, status: 'wishlist', visited_from: null, visited_to: null }));
    secretPlace = (await a.client.from('places').insert(placeInput('Hemmeligt sted', { trip_id: otherTripId })).select().single()).data!.id;

    sharedPath = `${a.id}/${lisbon}/delt.jpg`;
    privatePath = `${a.id}/${secretPlace}/privat.jpg`;
    for (const [path, place] of [[sharedPath, lisbon], [privatePath, secretPlace]]) {
      expect((await a.client.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' })).error).toBeNull();
      expect((await a.client.from('photos').insert({ place_id: place, storage_path: path, caption: 'Belém' })).error).toBeNull();
    }
    await a.client.from('journal_entries').insert({ place_id: lisbon, entry_date: '2024-12-02', body: 'Fado' });
    const share = await a.client.from('trip_shares').insert({ trip_id: tripId, token, show_journal: true });
    expect(share.error).toBeNull();
  });

  afterAll(async () => {
    await removeUser(a);
    await removeUser(b);
  });

  it('en fremmed med linket ser rejsens besøgte steder, billeder og dagbog', async () => {
    const { data, error } = await anon.rpc('get_shared_trip', { share_token: token });
    expect(error).toBeNull();
    expect(data.trip.name).toBe('Portugal');
    expect(data.places.map((p: { name: string }) => p.name)).toEqual(['Lissabon']); // ikke ønsker
    expect(data.places[0].notes).toBe('Privat note');
    expect(data.places[0].journal[0].body).toBe('Fado');
    expect(data.places[0].photos[0].path).toBe(sharedPath);
  });

  it('noter og dagbog kan holdes ude af delingen', async () => {
    await a.client.from('trip_shares').update({ show_journal: false }).eq('trip_id', tripId);
    const { data } = await anon.rpc('get_shared_trip', { share_token: token });
    expect(data.places[0].notes).toBeNull();
    expect(data.places[0].journal).toEqual([]);
    await a.client.from('trip_shares').update({ show_journal: true }).eq('trip_id', tripId);
  });

  it('livstegnet (ping) kan kaldes uden login og afslører intet', async () => {
    const { data, error } = await anon.rpc('ping');
    expect(error).toBeNull();
    expect(data).toMatch(/^pong /);
  });

  it('et forkert token giver intet', async () => {
    const { data, error } = await anon.rpc('get_shared_trip', { share_token: 'forkert-token-1234567890' });
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('en fremmed kan hente delte billeder – men ikke private', async () => {
    const shared = await anon.storage.from('photos').createSignedUrl(sharedPath, 60);
    expect(shared.error).toBeNull();
    const priv = await anon.storage.from('photos').createSignedUrl(privatePath, 60);
    expect(priv.error).not.toBeNull();
  });

  it('en fremmed kan ikke læse tabellerne direkte', async () => {
    for (const table of ['trip_shares', 'places', 'photos', 'journal_entries', 'checklist_items']) {
      const { data } = await anon.from(table).select('*');
      expect(data ?? []).toEqual([]);
    }
  });

  it('en anden bruger kan ikke dele, se eller stoppe Alices deling', async () => {
    const steal = await b.client.from('trip_shares').insert({ trip_id: otherTripId, token: 'tyv-token-12345678901234' });
    expect(steal.error).not.toBeNull();
    const { data } = await b.client.from('trip_shares').select('*');
    expect(data).toEqual([]);
    await b.client.from('trip_shares').delete().eq('trip_id', tripId);
    expect((await anon.rpc('get_shared_trip', { share_token: token })).data).not.toBeNull();
  });

  it('stoppes delingen, virker linket og billederne ikke længere', async () => {
    await a.client.from('trip_shares').delete().eq('trip_id', tripId);
    expect((await anon.rpc('get_shared_trip', { share_token: token })).data).toBeNull();
    expect((await anon.storage.from('photos').createSignedUrl(sharedPath, 60)).error).not.toBeNull();
  });

  it('tjeklister er private', async () => {
    const wish = (await a.client.from('places').insert(placeInput('Tokyo', { status: 'wishlist', visited_from: '2030-01-01', visited_to: null })).select().single()).data!.id;
    expect((await a.client.from('checklist_items').insert({ place_id: wish, text: 'Pas' })).error).toBeNull();
    expect((await b.client.from('checklist_items').select('*')).data).toEqual([]);
    expect((await b.client.from('checklist_items').insert({ place_id: wish, text: 'Snyd' })).error).not.toBeNull();
    await b.client.from('checklist_items').update({ done: true }).eq('place_id', wish);
    const { data } = await a.client.from('checklist_items').select('text, done').eq('place_id', wish);
    expect(data).toEqual([{ text: 'Pas', done: false }]);
  });
});
