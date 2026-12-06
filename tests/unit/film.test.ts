import { describe, expect, it } from 'vitest';
import { buildSlides, sample, shorten, textDuration, type FilmPhoto } from '../../src/lib/film';

const stop = (id: string) => ({ id, name: id, country_code: 'PT', lat: 38.7, lng: -9.1, visited_from: '2024-05-01', visited_to: '2024-05-03' });
const photo = (id: string, taken_at: string | null): FilmPhoto => ({ id, url: `${id}.jpg`, caption: null, taken_at });

describe('sample', () => {
  it('spreder udvalget jævnt og tager første og sidste med', () => {
    expect(sample([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 5, 9]);
    expect(sample([1, 2], 5)).toEqual([1, 2]);
  });
});

describe('shorten og textDuration', () => {
  it('forkorter ved et mellemrum', () => {
    const s = shorten('ord '.repeat(200), 50);
    expect(s.length).toBeLessThanOrEqual(52);
    expect(s.endsWith(' …')).toBe(true);
  });
  it('giver mellem 4 og 10 sekunder', () => {
    expect(textDuration('kort')).toBe(4000);
    expect(textDuration('x'.repeat(1000))).toBe(10_000);
  });
});

describe('buildSlides', () => {
  it('intro, kort, dagbog før dagens billeder, afslutning', () => {
    const slides = buildSlides(
      [stop('a'), stop('b')],
      new Map([['a', [photo('p2', new Date(2024, 4, 2, 12).toISOString()), photo('p1', new Date(2024, 4, 1, 12).toISOString())]]]),
      new Map([['a', [{ id: 'e', entry_date: '2024-05-02', body: 'Regn i Porto' }]]]),
    );
    expect(slides.map((s) => s.kind + ('photo' in s ? `:${s.photo.id}` : ''))).toEqual([
      'intro',
      'map',
      'photo:p1',
      'text',
      'photo:p2',
      'map',
      'outro',
    ]);
  });
});
