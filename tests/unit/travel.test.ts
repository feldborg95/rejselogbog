import { describe, expect, it } from 'vitest';
import { chronological, distanceKm, onThisDay, routeKm, span, tagLabel } from '../../src/lib/travel';
import { COPENHAGEN, LISBON, ROME, place } from './fixtures';

describe('distanceKm', () => {
  it('måler storcirkel-afstand (København–Rom ca. 1.530 km)', () => {
    expect(distanceKm(COPENHAGEN, ROME)).toBeGreaterThan(1500);
    expect(distanceKm(COPENHAGEN, ROME)).toBeLessThan(1560);
  });
  it('er 0 for samme punkt', () => {
    expect(distanceKm(LISBON, LISBON)).toBe(0);
  });
});

describe('routeKm', () => {
  it('lægger strækningerne sammen i rækkefølge', () => {
    const direct = distanceKm(LISBON, ROME) + distanceKm(ROME, COPENHAGEN);
    expect(routeKm([LISBON, ROME, COPENHAGEN])).toBeCloseTo(direct, 6);
  });
  it('er 0 for ét eller ingen steder', () => {
    expect(routeKm([])).toBe(0);
    expect(routeKm([LISBON])).toBe(0);
  });
});

describe('chronological', () => {
  it('sorterer efter startdato med udaterede steder til sidst', () => {
    const a = place({ name: 'A', visited_from: '2023-05-01' });
    const b = place({ name: 'B', visited_from: null });
    const c = place({ name: 'C', visited_from: '2021-01-01' });
    expect(chronological([a, b, c]).map((p) => p.name)).toEqual(['C', 'A', 'B']);
  });
});

describe('span', () => {
  it('finder første og sidste dag og antal dage inkl. begge', () => {
    const s = span([
      place({ visited_from: '2023-07-02', visited_to: '2023-07-05' }),
      place({ visited_from: '2023-07-09', visited_to: '2023-07-13' }),
    ]);
    expect(s).toEqual({ from: '2023-07-02', to: '2023-07-13', days: 12 });
  });
  it('bruger startdatoen, når slutdato mangler', () => {
    expect(span([place({ visited_from: '2023-01-10' })]).days).toBe(1);
  });
  it('giver null uden datoer', () => {
    expect(span([place()])).toEqual({ from: null, to: null, days: null });
  });
});

describe('onThisDay', () => {
  const today = new Date(2026, 11, 4); // 4. december 2026

  it('finder besøg på samme tid af året i tidligere år', () => {
    const p = place({ visited_from: '2024-12-01', visited_to: '2024-12-08' });
    expect(onThisDay([p], today)).toEqual([{ place: p, yearsAgo: 2 }]);
  });
  it('tæller ikke ønsker eller besøg fra i år med', () => {
    const wish = place({ status: 'wishlist', visited_from: '2024-12-04' });
    const thisYear = place({ visited_from: '2026-12-04' });
    expect(onThisDay([wish, thisYear], today)).toEqual([]);
  });
  it('respekterer vinduet på ±3 dage', () => {
    expect(onThisDay([place({ visited_from: '2023-12-07' })], today)).toHaveLength(1);
    expect(onThisDay([place({ visited_from: '2023-12-08' })], today)).toHaveLength(0);
  });
});

describe('tagLabel', () => {
  it('giver kendte mærker deres emoji og ukendte et standardikon', () => {
    expect(tagLabel('Strand')).toBe('🏖️ Strand');
    expect(tagLabel('strand')).toBe('🏖️ Strand'); // faste mærker vises med deres rigtige navn
    expect(tagLabel('Kaffebarer')).toBe('🏷️ Kaffebarer');
  });
});
