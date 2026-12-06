// Rejsekalender: hvilke dage var du af sted? Rene funktioner.
import { daysBetween } from './journal';

export interface DatedPlace {
  id: string;
  name: string;
  status: string;
  visited_from: string | null;
  visited_to: string | null;
}

/** Dag (YYYY-MM-DD) → de steder, du var på den dag. Ekstremt lange ophold tælles ikke dag for dag. */
export function travelDays<T extends DatedPlace>(places: T[], maxDays = 366): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const p of places) {
    if (p.status !== 'visited' || !p.visited_from) continue;
    for (const d of daysBetween(p.visited_from, p.visited_to, maxDays)) days.set(d, [...(days.get(d) ?? []), p]);
  }
  return days;
}

export function calendarYears(days: Map<string, unknown>): number[] {
  return [...new Set([...days.keys()].map((d) => Number(d.slice(0, 4))))].sort((a, b) => b - a);
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/**
 * Året som uger (mandag først), klar til et "heatmap": en kolonne pr. uge, syv rækker.
 * Dage uden for året er null.
 */
export function yearWeeks(year: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, 0, 1));
  const offset = (first.getUTCDay() + 6) % 7; // mandag = 0
  const weeks: (string | null)[][] = [];
  let week: (string | null)[] = Array(offset).fill(null);
  for (let d = first; d.getUTCFullYear() === year; d = new Date(d.getTime() + 86_400_000)) {
    week.push(iso(d));
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) weeks.push([...week, ...Array(7 - week.length).fill(null)]);
  return weeks;
}

export interface YearSummary {
  daysAway: number;
  /** Flest dage i træk */
  longestStreak: number;
  /** Måned (0–11) med flest rejsedage, eller null */
  busiestMonth: number | null;
  /** Rejsedage pr. måned */
  perMonth: number[];
}

export function yearSummary(year: number, days: Map<string, unknown>): YearSummary {
  const inYear = [...days.keys()].filter((d) => d.startsWith(`${year}-`)).sort();
  const perMonth = Array(12).fill(0) as number[];
  for (const d of inYear) perMonth[Number(d.slice(5, 7)) - 1]++;
  let longest = 0;
  let run = 0;
  let prev = 0;
  for (const d of inYear) {
    const ms = Date.parse(`${d}T00:00:00Z`);
    run = prev && ms - prev === 86_400_000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = ms;
  }
  const max = Math.max(...perMonth);
  return { daysAway: inYear.length, longestStreak: longest, busiestMonth: max > 0 ? perMonth.indexOf(max) : null, perMonth };
}

/** Rejsedage pr. måned lagt sammen over alle år – hvornår på året rejser du? */
export function monthTotals(days: Map<string, unknown>): number[] {
  const totals = Array(12).fill(0) as number[];
  for (const d of days.keys()) totals[Number(d.slice(5, 7)) - 1]++;
  return totals;
}
