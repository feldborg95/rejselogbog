import { describe, expect, it } from 'vitest';
import { groupPhotos, matchPlace, placesByDistance, type ImportPhoto } from '../../src/lib/importer';
import { COPENHAGEN, LISBON, ROME, place } from './fixtures';

let i = 0;
function photo(at: { lat: number; lng: number } | null, date: string | null): ImportPhoto {
  i++;
  return {
    id: `f${i}`,
    file: new File([], `f${i}.jpg`),
    takenAt: date ? new Date(date) : null,
    lat: at?.lat ?? null,
    lng: at?.lng ?? null,
  };
}

describe('groupPhotos', () => {
  it('samler billeder taget tæt på hinanden til ét sted', () => {
    const groups = groupPhotos([
      photo(LISBON, '2024-12-02T10:00:00'),
      photo({ lat: LISBON.lat + 0.05, lng: LISBON.lng }, '2024-12-03T10:00:00'),
      photo(ROME, '2025-06-10T09:00:00'),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].photos).toHaveLength(2);
    expect(groups[0].from).toBe('2024-12-02');
    expect(groups[0].to).toBe('2024-12-03');
    expect(groups[1].photos).toHaveLength(1);
  });

  it('deler samme by op i to besøg, når der er mere end 14 dage imellem', () => {
    const groups = groupPhotos([photo(LISBON, '2024-01-01T10:00:00'), photo(LISBON, '2024-06-01T10:00:00')]);
    expect(groups).toHaveLength(2);
  });

  it('lægger billeder uden GPS i en særskilt gruppe til sidst', () => {
    const groups = groupPhotos([photo(null, '2024-01-01T10:00:00'), photo(ROME, null)]);
    expect(groups.map((g) => g.id)).toEqual(['g0', 'no-gps']);
    expect(groups[1].lat).toBeNull();
  });
});

describe('matchPlace', () => {
  const [lisbonGroup] = groupPhotos([photo(LISBON, '2024-12-03T10:00:00')]);

  it('finder et eksisterende sted tæt på med overlappende datoer', () => {
    const existing = place({ ...LISBON, visited_from: '2024-12-01', visited_to: '2024-12-08' });
    expect(matchPlace(lisbonGroup, [existing])?.id).toBe(existing.id);
  });
  it('ignorerer steder langt væk eller fra et andet tidspunkt', () => {
    const far = place({ ...COPENHAGEN, visited_from: '2024-12-01' });
    const otherTrip = place({ ...LISBON, visited_from: '2020-05-01', visited_to: '2020-05-04' });
    expect(matchPlace(lisbonGroup, [far, otherTrip])).toBeNull();
  });
  it('matcher et sted uden datoer, hvis det ligger tæt på', () => {
    const undated = place({ ...LISBON });
    expect(matchPlace(lisbonGroup, [undated])?.id).toBe(undated.id);
  });
});

describe('placesByDistance', () => {
  it('sorterer stederne efter afstand til gruppen', () => {
    const [g] = groupPhotos([photo(ROME, null)]);
    const list = placesByDistance(g, [place({ name: 'K', ...COPENHAGEN }), place({ name: 'R', ...ROME })]);
    expect(list.map((x) => x.place.name)).toEqual(['R', 'K']);
    expect(list[0].km).toBeLessThan(1);
  });
});
