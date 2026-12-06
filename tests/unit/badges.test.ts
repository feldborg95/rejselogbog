import { beforeEach, describe, expect, it } from 'vitest';
import { BADGE_COUNT, computeBadges, markSeen, newlyAchieved } from '../../src/lib/badges';
import { place, trip } from './fixtures';

const get = (badges: ReturnType<typeof computeBadges>, id: string) => badges.find((b) => b.id === id)!;

const places = [
  place({ name: 'København', country_code: 'DK', lat: 55.68, lng: 12.57, visited_from: '2019-05-01', rating: 4 }),
  place({ name: 'Stockholm', country_code: 'SE', lat: 59.33, lng: 18.07, visited_from: '2020-06-01' }),
  place({ name: 'Oslo', country_code: 'NO', lat: 59.91, lng: 10.75, visited_from: '2021-07-01' }),
  place({ name: 'Tromsø', country_code: 'NO', lat: 69.65, lng: 18.96, visited_from: '2021-07-05' }),
  place({ name: 'Helsinki', country_code: 'FI', lat: 60.17, lng: 24.94, visited_from: '2022-08-01', trip_id: 't1' }),
  place({ name: 'Reykjavik', country_code: 'IS', lat: 64.15, lng: -21.94, visited_from: '2023-09-01', trip_id: 't1' }),
  place({ name: 'Sydney', country_code: 'AU', lat: -33.87, lng: 151.21, visited_from: '2024-01-10', visited_to: '2024-01-30', photo_count: 120 }),
  place({ name: 'Drøm', country_code: 'JP', status: 'wishlist' }),
];

describe('computeBadges', () => {
  const b = computeBadges(places, [trip('t1', 'Nord')]);

  it('giver alle milepæle med fremdrift', () => {
    expect(b).toHaveLength(BADGE_COUNT);
    expect(get(b, 'countries-10')).toMatchObject({ current: 6, target: 10, achieved: false }); // Norge to gange tæller én
  });

  it('låser milepæle op og husker datoen for besøget, der gjorde det', () => {
    expect(get(b, 'first-pin')).toMatchObject({ achieved: true, achievedOn: '2019-05-01' });
    expect(get(b, 'countries-5')).toMatchObject({ achieved: true, achievedOn: '2023-09-01' }); // Island var land nr. 5
    expect(get(b, 'nordic')).toMatchObject({ achieved: true, achievedOn: '2023-09-01' });
  });

  it('kender geografien', () => {
    expect(get(b, 'arctic').achieved).toBe(true); // Tromsø
    expect(get(b, 'south').achieved).toBe(true); // Sydney
    expect(get(b, 'hemispheres')).toMatchObject({ current: 4, achieved: true }); // Reykjavik er vest
    expect(get(b, 'continents-3').current).toBe(2); // Europa og Oceanien
  });

  it('tæller km, år, billeder og ønsker', () => {
    expect(get(b, 'km-10000').achieved).toBe(true); // turen til Sydney
    expect(get(b, 'years-5')).toMatchObject({ achieved: true, achievedOn: '2023-09-01' });
    expect(get(b, 'photos-100').achieved).toBe(true);
    expect(get(b, 'wishes-10').current).toBe(1);
    expect(get(b, 'trip-first').achieved).toBe(true);
    expect(get(b, 'trip-5-stops').current).toBe(2);
  });

  it('kan udelade hjemlandet', () => {
    expect(get(computeBadges(places, [], 'DK'), 'nordic').current).toBe(4);
  });

  it('virker uden steder', () => {
    const empty = computeBadges([], []);
    expect(empty.every((x) => !x.achieved && x.current === 0)).toBe(true);
  });
});

describe('nye milepæle', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as Storage;
  });

  it('fejrer ikke gamle milepæle første gang, men nye bagefter', () => {
    const before = computeBadges(places.slice(0, 4), []);
    expect(newlyAchieved('u1', before)).toEqual([]); // første gang: huskes stille
    const after = computeBadges(places, [trip('t1', 'Nord')]);
    const fresh = newlyAchieved('u1', after).map((x) => x.id);
    expect(fresh).toContain('countries-5');
    expect(fresh).not.toContain('first-pin');
    markSeen('u1', after.filter((x) => x.achieved));
    expect(newlyAchieved('u1', after)).toEqual([]);
  });
});
