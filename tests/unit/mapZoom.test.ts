import { describe, expect, it } from 'vitest';
import { fillZoom } from '../../src/lib/mapZoom';

describe('fillZoom', () => {
  it('holder zoom 2 på små og mellemstore kort', () => {
    expect(fillZoom(320)).toBe(2);
    expect(fillZoom(1024)).toBe(2);
  });

  it('zoomer nok ind til, at verden fylder et højt kort', () => {
    const z = fillZoom(1220);
    expect(256 * 2 ** z).toBeGreaterThanOrEqual(1220);
    expect(z).toBe(2.5);
    expect(fillZoom(2048)).toBe(3);
  });

  it('falder tilbage til 2, når højden er ukendt', () => {
    expect(fillZoom(0)).toBe(2);
    expect(fillZoom(Number.NaN)).toBe(2);
  });
});
