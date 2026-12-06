import { describe, expect, it } from 'vitest';
import { dayNumber, daysBetween, journalDays, localDay } from '../../src/lib/journal';

describe('dayNumber', () => {
  it('tæller fra første dag', () => {
    expect(dayNumber('2024-05-01', '2024-05-01')).toBe(1);
    expect(dayNumber('2024-05-01', '2024-05-03')).toBe(3);
    expect(dayNumber('2024-02-28', '2024-03-01')).toBe(3); // skudår
  });
  it('er null før turen eller uden start', () => {
    expect(dayNumber('2024-05-01', '2024-04-30')).toBeNull();
    expect(dayNumber(null, '2024-04-30')).toBeNull();
  });
});

describe('daysBetween', () => {
  it('giver hver dag inkl. begge ender – også over sommertid', () => {
    expect(daysBetween('2024-03-30', '2024-04-01')).toEqual(['2024-03-30', '2024-03-31', '2024-04-01']);
  });
  it('én dag uden slutdato, ingen uden start, ingen for lange perioder', () => {
    expect(daysBetween('2024-05-01', null)).toEqual(['2024-05-01']);
    expect(daysBetween(null, '2024-05-01')).toEqual([]);
    expect(daysBetween('2024-01-01', '2024-12-31')).toEqual([]);
  });
});

describe('journalDays', () => {
  it('samler besøgets dage, indlæg og billeddage uden dubletter', () => {
    expect(journalDays('2024-05-01', '2024-05-02', ['2024-05-02', '2024-05-09'], ['2024-04-30'])).toEqual([
      '2024-04-30',
      '2024-05-01',
      '2024-05-02',
      '2024-05-09',
    ]);
  });
});

describe('localDay', () => {
  it('bruger enhedens tidszone', () => {
    const d = new Date(2024, 4, 2, 23, 30);
    expect(localDay(d.toISOString())).toBe('2024-05-02');
  });
});

describe('dayNumber med slutdato', () => {
  it('er null efter turen', () => {
    expect(dayNumber('2024-05-01', '2024-05-03', '2024-05-03')).toBe(3);
    expect(dayNumber('2024-05-01', '2024-12-02', '2024-05-03')).toBeNull();
  });
});
