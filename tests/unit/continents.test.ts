import { describe, expect, it } from 'vitest';
import { WORLD_COUNTRIES, continentProgress } from '../../src/lib/continents';

describe('continentProgress', () => {
  it('fordeler alle selvstændige lande på verdensdelene', () => {
    const all = continentProgress([]);
    expect(all.reduce((n, c) => n + c.total, 0)).toBe(WORLD_COUNTRIES);
    expect(all.map((c) => c.continent)).not.toContain('Antarktis');
    expect(all.every((c) => c.visited === 0)).toBe(true);
  });

  it('tæller kun selvstændige lande med', () => {
    const europe = (codes: string[]) => continentProgress(codes).find((c) => c.continent === 'Europa')!;
    expect(europe(['DK', 'se', 'FR']).visited).toBe(3);
    // Færøerne og Grønland er ikke selvstændige lande
    expect(europe(['DK', 'FO']).visited).toBe(1);
    expect(continentProgress(['GL']).find((c) => c.continent === 'Nordamerika')!.visited).toBe(0);
  });
});
