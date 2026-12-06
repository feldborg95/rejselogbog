import { describe, expect, it } from 'vitest';
import { highlight, normalize, score, search, type SearchItem } from '../../src/lib/search';

describe('normalize', () => {
  it('ignorerer store bogstaver og accenter, men beholder æ og ø', () => {
    expect(normalize('Malmö Côte')).toBe('malmo cote');
    expect(normalize('Ærø')).toBe('ærø');
  });
});

describe('score', () => {
  const lisbon = [{ text: 'Lissabon', weight: 3 }, { text: 'Portugal', weight: 1 }, { text: 'Pastéis de nata ved Belém', weight: 0.5 }];
  it('foretrækker match i starten af navnet', () => {
    expect(score('lis', lisbon)).toBeGreaterThan(score('port', lisbon));
    expect(score('port', lisbon)).toBeGreaterThan(score('belem', lisbon));
  });
  it('kræver at alle ord matcher', () => {
    expect(score('lissabon portugal', lisbon)).toBeGreaterThan(0);
    expect(score('lissabon spanien', lisbon)).toBe(0);
  });
  it('finder ord uden accenter', () => {
    expect(score('pasteis', lisbon)).toBeGreaterThan(0);
  });
  it('giver 0 for tom søgning', () => {
    expect(score('   ', lisbon)).toBe(0);
  });
});

describe('search', () => {
  const item = (kind: SearchItem['kind'], title: string, extra = ''): SearchItem => ({
    kind,
    id: title,
    title,
    icon: '',
    to: '/',
    fields: [{ text: title, weight: 3 }, { text: extra, weight: 1 }],
  });
  it('sorterer efter relevans og begrænser antal pr. slags', () => {
    const items = [item('place', 'Roskilde'), item('place', 'Rom'), item('trip', 'Sommer i Rom'), ...Array.from({ length: 10 }, (_, i) => item('place', `Romsø ${i}`))];
    const r = search('rom', items, 3);
    expect(r.filter((x) => x.kind === 'place')).toHaveLength(3);
    expect(r[0].title).toBe('Rom');
    expect(r.some((x) => x.kind === 'trip')).toBe(true);
    expect(r.some((x) => x.title === 'Roskilde')).toBe(false);
  });
});

describe('highlight', () => {
  it('markerer de matchende dele', () => {
    expect(highlight('Malmö Centralstation', 'malmo cent')).toEqual([
      { text: 'Malmö', match: true },
      { text: ' ', match: false },
      { text: 'Cent', match: true },
      { text: 'ralstation', match: false },
    ]);
  });
});
