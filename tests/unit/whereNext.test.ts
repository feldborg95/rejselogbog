import { describe, expect, it } from 'vitest';
import { whereNext } from '../../src/lib/whereNext';
import type { Badge } from '../../src/lib/badges';
import { place } from './fixtures';

const v = (name: string, cc: string, lat: number, lng: number, extra = {}) => ({ ...place({ name, country_code: cc, lat, lng, status: 'visited', ...extra }), photo_count: 0, cover_url: null });
const w = (name: string, cc: string, lat: number, lng: number, created_at = '2020-01-01T00:00:00Z') => ({ ...place({ name, country_code: cc, lat, lng, status: 'wishlist', visited_from: null, visited_to: null }), created_at, photo_count: 0, cover_url: null });

const TODAY = new Date('2025-06-01T12:00:00Z');

describe('whereNext', () => {
  const places = [
    v('København', 'DK', 55.7, 12.6, { visited_from: '2024-01-01', visited_to: '2024-01-02' }),
    v('Stockholm', 'SE', 59.3, 18.1, { visited_from: '2024-02-01', visited_to: null }),
    v('Oslo', 'NO', 59.9, 10.7, { visited_from: '2024-03-01', visited_to: null }),
    v('Helsinki', 'FI', 60.2, 24.9, { visited_from: '2024-04-01', visited_to: '2024-04-03' }),
    w('Tallinn', 'EE', 59.4, 24.8),
    w('Tokyo', 'JP', 35.7, 139.7, '2018-01-01T00:00:00Z'),
  ];
  const badge: Badge = { id: 'countries-5', icon: '🎒', title: 'Grænsekrydser', description: 'Besøg 5 lande', current: 4, target: 5, achieved: false, achievedOn: null };
  const ids = (s: { id: string }[]) => s.map((x) => x.id);

  it('foreslår den manglende region, milepæl, nært ønske, verdensdel, gammelt ønske og pause', () => {
    const s = whereNext(places, [badge], null, TODAY);
    expect(ids(s)).toEqual(['region-nordic', 'badge-countries-5', 'wish-near', 'continent', 'wish-old', 'since']);
    expect(s[0].text).toContain('Island');
    expect(s[2].text).toContain('Tallinn');
    expect(s[2].text).toContain('Helsinki');
    expect(s[3].sub).toContain('Tokyo'); // Asien har et ønske
    expect(s[5].text).toContain('13');
  });

  it('hjemlandet tæller ikke med i regionerne', () => {
    const s = whereNext(places, [], 'DK', TODAY);
    expect(s.find((x) => x.id === 'region-nordic')!.text).toMatch(/3 af 5/);
  });

  it('opfordrer til en ønskeliste, når der intet er', () => {
    expect(ids(whereNext([], [], null, TODAY))).toEqual(['start-wish']);
  });
});
