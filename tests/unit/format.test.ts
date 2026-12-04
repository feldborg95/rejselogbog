import { describe, expect, it } from 'vitest';
import { formatPeriod, nights, plural } from '../../src/lib/format';
import { dayRange, isoDay } from '../../src/lib/exif';
import { flagEmoji } from '../../src/lib/geocode';
import { continentOf } from '../../src/lib/continents';

describe('formatPeriod', () => {
  it('forkorter perioder inden for samme måned', () => {
    expect(formatPeriod('2024-12-01', '2024-12-08')).toBe('1.–8. dec. 2024');
  });
  it('viser én dato, når der kun er én', () => {
    expect(formatPeriod('2021-05-01', null)).toBe('1. maj 2021');
  });
  it('er tom uden datoer', () => {
    expect(formatPeriod(null, null)).toBe('');
  });
});

describe('nights og plural', () => {
  it('tæller nætter', () => {
    expect(nights('2024-12-01', '2024-12-08')).toBe(7);
    expect(nights('2024-12-01', null)).toBeNull();
  });
  it('bøjer ord', () => {
    expect(plural(1, 'sted', 'steder')).toBe('1 sted');
    expect(plural(3, 'sted', 'steder')).toBe('3 steder');
  });
});

describe('EXIF-datoer', () => {
  it('giver lokal dato og interval', () => {
    expect(isoDay(new Date(2024, 11, 2, 23, 59))).toBe('2024-12-02');
    expect(dayRange([new Date(2024, 11, 4), null, new Date(2024, 11, 2)])).toEqual({ from: '2024-12-02', to: '2024-12-04' });
    expect(dayRange([])).toEqual({ from: null, to: null });
  });
});

describe('lande', () => {
  it('laver flag og finder verdensdel', () => {
    expect(flagEmoji('DK')).toBe('🇩🇰');
    expect(flagEmoji(null)).toBe('🏳️');
    expect(continentOf('dk')).toBe('Europa');
    expect(continentOf('BR')).toBe('Sydamerika');
    expect(continentOf('XX')).toBeNull();
  });
});
