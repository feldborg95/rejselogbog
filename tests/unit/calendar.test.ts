import { describe, expect, it } from 'vitest';
import { calendarYears, monthTotals, travelDays, yearSummary, yearWeeks } from '../../src/lib/calendar';

const p = (id: string, from: string | null, to: string | null = null, status = 'visited') => ({ id, name: id, status, visited_from: from, visited_to: to });

describe('travelDays', () => {
  it('tæller hver dag og samler steder på samme dag', () => {
    const days = travelDays([p('a', '2024-05-01', '2024-05-03'), p('b', '2024-05-03'), p('ønske', '2024-06-01', null, 'wishlist'), p('udateret', null)]);
    expect([...days.keys()].sort()).toEqual(['2024-05-01', '2024-05-02', '2024-05-03']);
    expect(days.get('2024-05-03')!.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('yearWeeks', () => {
  it('starter på en mandag og har alle årets dage', () => {
    const weeks = yearWeeks(2024); // 1. jan. 2024 var en mandag
    expect(weeks[0][0]).toBe('2024-01-01');
    expect(weeks.flat().filter(Boolean)).toHaveLength(366);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(yearWeeks(2025)[0].slice(0, 4)).toEqual([null, null, '2025-01-01', '2025-01-02']); // onsdag
  });
});

describe('yearSummary', () => {
  it('dage væk, længste stræk og travleste måned', () => {
    const days = travelDays([p('a', '2024-05-01', '2024-05-04'), p('b', '2024-07-10', '2024-07-11'), p('c', '2023-05-01', '2023-05-20')]);
    const s = yearSummary(2024, days);
    expect(s.daysAway).toBe(6);
    expect(s.longestStreak).toBe(4);
    expect(s.busiestMonth).toBe(4); // maj
    expect(s.perMonth[6]).toBe(2);
    expect(calendarYears(days)).toEqual([2024, 2023]);
    expect(monthTotals(days)[4]).toBe(24);
  });
  it('tomt år', () => {
    expect(yearSummary(2020, new Map())).toMatchObject({ daysAway: 0, longestStreak: 0, busiestMonth: null });
  });
});
