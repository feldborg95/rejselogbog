import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseBackup, placeKey, planRestore } from '../../src/lib/restore';
import { place, trip } from './fixtures';

const zip = (files: Record<string, Uint8Array>) => new Blob([zipSync(files) as BlobPart]);
const dataJson = (extra: object = {}) =>
  strToU8(JSON.stringify({ app: 'Rejselogbog', format: 1, exported_at: '2026-12-04T20:00:00Z', profile: null, trips: [], places: [], ...extra }));

describe('parseBackup', () => {
  it('læser en gyldig backup med billeder', async () => {
    const p = { ...place({ name: 'Lissabon' }), trip_name: null, photos: [{ id: 'f1', file: 'billeder/x/001.jpg', caption: 'Hej', taken_at: null }] };
    const b = await parseBackup(zip({ 'data.json': dataJson({ places: [p] }), 'billeder/x/001.jpg': new Uint8Array([1, 2, 3]) }));
    expect(b.places).toHaveLength(1);
    expect(b.photoCount).toBe(1);
    expect(b.filesIncluded).toBe(1);
    expect(b.files.get('billeder/x/001.jpg')).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('afviser filer, der ikke er en backup', async () => {
    await expect(parseBackup(new Blob(['ikke en zip']))).rejects.toThrow(/kunne ikke åbnes/);
    await expect(parseBackup(zip({ 'andet.txt': strToU8('x') }))).rejects.toThrow(/data.json mangler/);
    await expect(parseBackup(zip({ 'data.json': strToU8('{"app":"Andet"}') }))).rejects.toThrow(/ligner ikke/);
    await expect(parseBackup(zip({ 'data.json': strToU8('{ødelagt') }))).rejects.toThrow(/beskadiget/);
  });
});

describe('planRestore', () => {
  const t1 = trip('t1', 'Sommer');
  const a = { ...place({ name: 'Rom', lat: 41.9028, lng: 12.4964, visited_from: '2024-07-01', trip_id: 't1' }), trip_name: 'Sommer', photos: [{ id: 'x', file: null, caption: null, taken_at: null }] };
  const b = { ...place({ name: 'Paris', lat: 48.8566, lng: 2.3522 }), trip_name: null, photos: [] };

  it('springer steder over, der allerede findes (samme navn, sted og dato)', () => {
    const existing = [place({ name: ' rom ', lat: 41.90281, lng: 12.49639, visited_from: '2024-07-01' })];
    const plan = planRestore({ places: [a, b], trips: [t1] }, existing, []);
    expect(plan.toCreate.map((p) => p.name)).toEqual(['Paris']);
    expect(plan.duplicates.map((p) => p.name)).toEqual(['Rom']);
    expect(plan.newTrips).toEqual([]); // rejsen bruges kun af dubletten
  });

  it('genbruger en eksisterende rejse med samme navn og opretter resten', () => {
    expect(planRestore({ places: [a], trips: [t1] }, [], [{ id: 'eksisterende', name: 'sommer' }]).existingTrips.get('t1')).toBe('eksisterende');
    expect(planRestore({ places: [a], trips: [t1] }, [], []).newTrips).toEqual([{ name: 'Sommer', description: null }]);
  });

  it('fjerner dubletter inde i selve backuppen og tæller billeder', () => {
    const plan = planRestore({ places: [a, { ...a, id: 'kopi' }], trips: [t1] }, [], []);
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.photos).toBe(1);
  });

  it('placeKey er ufølsom for store/små bogstaver og små koordinatforskelle', () => {
    expect(placeKey({ name: 'ROM', lat: 41.90281, lng: 12.4964, visited_from: null })).toBe(placeKey({ name: 'rom', lat: 41.9029, lng: 12.49641, visited_from: null }));
  });
});
