import { describe, expect, it } from 'vitest';
import { nearestSnap } from '../../src/components/BottomSheet';

const heights = { peek: 150, half: 400, full: 700 };

describe('nearestSnap', () => {
  it('vælger det nærmeste stop, når man slipper roligt', () => {
    expect(nearestSnap(180, 0, heights)).toBe('peek');
    expect(nearestSnap(380, 0, heights)).toBe('half');
    expect(nearestSnap(650, 0, heights)).toBe('full');
  });

  it('et hurtigt svirp går et stop videre i den retning', () => {
    expect(nearestSnap(260, 1.2, heights)).toBe('half');
    expect(nearestSnap(420, 1.8, heights)).toBe('full');
    expect(nearestSnap(420, -1.8, heights)).toBe('peek');
  });
});
