import { describe, expect, it } from 'vitest';
import { daysUntil, finishedPlans, nextCountdown, upcoming } from '../../src/lib/planned';
import { place } from './fixtures';

const wish = (name: string, from: string | null, to: string | null = null, trip_id: string | null = null) =>
  place({ name, status: 'wishlist', visited_from: from, visited_to: to, trip_id });

describe('daysUntil', () => {
  it('tæller dage, også over sommertid', () => {
    expect(daysUntil('2025-03-31', '2025-03-29')).toBe(2);
    expect(daysUntil('2025-03-29', '2025-03-31')).toBe(-2);
  });
});

describe('planlagte rejser', () => {
  const today = '2025-06-10';
  const places = [
    wish('Tokyo', '2025-07-01', '2025-07-10', 't1'),
    wish('Kyoto', '2025-07-11', '2025-07-14', 't1'),
    wish('Rom', '2025-06-01', '2025-06-05'),
    wish('Paris', '2025-06-09', '2025-06-12'),
    wish('Drøm', null),
    place({ name: 'Besøgt', visited_from: '2025-08-01' }),
  ];
  it('kommende og overståede', () => {
    expect(upcoming(places, today).map((p) => p.name)).toEqual(['Paris', 'Tokyo', 'Kyoto']);
    expect(finishedPlans(places, today).map((p) => p.name)).toEqual(['Rom']);
  });
  it('nedtælling til en rejse i gang', () => {
    const c = nextCountdown(places, [], today)!;
    expect(c).toMatchObject({ title: 'Paris', daysLeft: null, dayOfTrip: 2, totalDays: 4 });
  });
  it('samler stop på samme rejse', () => {
    const c = nextCountdown(places.filter((p) => p.name !== 'Paris'), [{ id: 't1', name: 'Japan' }], today)!;
    expect(c).toMatchObject({ title: 'Japan', daysLeft: 21, from: '2025-07-01', to: '2025-07-14', totalDays: 14 });
    expect(c.stops.map((p) => p.name)).toEqual(['Tokyo', 'Kyoto']);
  });
  it('ingen planer', () => {
    expect(nextCountdown([wish('Drøm', null)], [], today)).toBeNull();
  });
});
