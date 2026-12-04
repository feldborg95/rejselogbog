import { describe, expect, it } from 'vitest';
import { availableYears, buildYearReview } from '../../src/lib/yearReview';
import { LISBON, ROME, place, trip } from './fixtures';

const t1 = trip('t1', 'Sommerferie');
const places = [
  place({ name: 'Lissabon', country_code: 'PT', ...LISBON, visited_from: '2023-04-01', visited_to: '2023-04-05', rating: 4 }),
  place({ name: 'Rom', country_code: 'IT', ...ROME, visited_from: '2024-07-01', visited_to: '2024-07-04', trip_id: 't1', rating: 5, photo_count: 3, tags: ['Mad', 'Storby'] }),
  place({ name: 'Firenze', country_code: 'IT', lat: 43.77, lng: 11.25, visited_from: '2024-07-04', visited_to: '2024-07-10', trip_id: 't1', tags: ['Mad'] }),
  place({ name: 'Porto', country_code: 'PT', lat: 41.15, lng: -8.61, visited_from: '2024-02-10', visited_to: '2024-02-12' }),
  place({ name: 'Kbh', country_code: 'DK', lat: 55.68, lng: 12.57, visited_from: '2024-12-24' }),
  place({ name: 'Drøm', country_code: 'JP', status: 'wishlist', visited_from: '2024-05-01' }),
  place({ name: 'Udateret', country_code: 'FR' }),
];

describe('availableYears', () => {
  it('giver år med daterede besøg, nyeste først, uden ønsker', () => {
    expect(availableYears(places)).toEqual([2024, 2023]);
  });
});

describe('buildYearReview', () => {
  const r = buildYearReview(2024, places, [t1]);

  it('tager kun besøgte steder fra året med, kronologisk', () => {
    expect(r.places.map((p) => p.name)).toEqual(['Porto', 'Rom', 'Firenze', 'Kbh']);
  });
  it('tæller lande og finder nye lande (aldrig besøgt før)', () => {
    expect(r.countries.sort()).toEqual(['DK', 'IT', 'PT']);
    expect(r.newCountries.sort()).toEqual(['DK', 'IT']); // Portugal blev besøgt i 2023
  });
  it('beregner måneder, nætter og billeder', () => {
    expect(r.months[1]).toBe(1); // februar
    expect(r.months[6]).toBe(2); // juli
    expect(r.months[11]).toBe(1); // december
    expect(r.nights).toBe(2 + 3 + 6);
    expect(r.photos).toBe(3);
  });
  it('finder årets rejse, længste tur og højdepunkt', () => {
    expect(r.trips).toEqual([expect.objectContaining({ id: 't1', stops: 2, days: 10 })]);
    expect(r.longest).toEqual({ name: 'Sommerferie', days: 10, link: '/rejser/t1' });
    expect(r.favourite?.name).toBe('Rom');
  });
  it('finder mest besøgte land og rejsestil', () => {
    expect(r.topCountry).toEqual({ code: 'IT', count: 2 });
    expect(r.topTags[0]).toEqual(['Mad', 2]);
  });
  it('kan udelade hjemlandet fra landetallet', () => {
    const noHome = buildYearReview(2024, places, [t1], 'DK');
    expect(noHome.countries).not.toContain('DK');
    expect(noHome.places).toHaveLength(4); // stedet tæller stadig som et sted
  });
  it('giver et tomt år uden at fejle', () => {
    const empty = buildYearReview(1999, places, [t1]);
    expect(empty.places).toEqual([]);
    expect(empty.km).toBe(0);
    expect(empty.favourite).toBeNull();
    expect(empty.longest).toBeNull();
  });
});
