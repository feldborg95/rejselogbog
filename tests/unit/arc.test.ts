import { describe, expect, it } from 'vitest';
import { arc, arcPath } from '../../src/lib/arc';
import { COPENHAGEN, LISBON, ROME } from './fixtures';

describe('arc', () => {
  it('starter og slutter i de to steder', () => {
    const pts = arc(LISBON, ROME, 20);
    expect(pts).toHaveLength(21);
    expect(pts[0]).toEqual([LISBON.lat, LISBON.lng]);
    expect(pts[20][0]).toBeCloseTo(ROME.lat, 9);
    expect(pts[20][1]).toBeCloseTo(ROME.lng, 9);
  });
  it('bøjer mod nord', () => {
    const pts = arc(LISBON, ROME, 20);
    const straightMid = (LISBON.lat + ROME.lat) / 2;
    expect(pts[10][0]).toBeGreaterThan(straightMid + 1);
  });
  it('tager den korte vej over datolinjen', () => {
    const pts = arc({ lat: 35, lng: 139 }, { lat: 21, lng: -157 }, 10); // Tokyo → Hawaii
    expect(pts[10][1]).toBeCloseTo(203, 6); // -157 + 360
    expect(pts.every(([, lng]) => lng >= 139)).toBe(true);
  });
  it('er ét punkt for samme sted', () => {
    expect(arc(ROME, ROME)).toEqual([[ROME.lat, ROME.lng]]);
  });
});

describe('arcPath', () => {
  it('sætter buerne sammen uden dubletter', () => {
    const pts = arcPath([LISBON, ROME, COPENHAGEN], 8);
    expect(pts).toHaveLength(1 + 8 + 8);
    expect(pts[8][0]).toBeCloseTo(ROME.lat, 9);
  });
});
