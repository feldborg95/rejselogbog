// Dagbog: hvilke dage skal vises, og hvilket nummer har dagen på turen? Rene funktioner.

const DAY = 86_400_000;

function toUtc(d: string): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Dagen (YYYY-MM-DD) i enhedens tidszone for et tidspunkt, fx når et billede er taget */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Dag nr. på turen (1 = første dag); null uden for turen (før start eller efter `end`) eller uden startdato */
export function dayNumber(start: string | null, date: string, end?: string | null): number | null {
  if (!start) return null;
  if (end && date > end) return null;
  const n = Math.round((toUtc(date) - toUtc(start)) / DAY) + 1;
  return n >= 1 ? n : null;
}

/** Alle dage fra og med `from` til og med `to` (højst `max` dage – ellers ingen) */
export function daysBetween(from: string | null, to: string | null, max = 31): string[] {
  if (!from) return [];
  const end = to && to >= from ? to : from;
  const count = Math.round((toUtc(end) - toUtc(from)) / DAY) + 1;
  if (count > max) return [];
  return Array.from({ length: count }, (_, i) => fromUtc(toUtc(from) + i * DAY));
}

/**
 * Dagene, dagbogen viser: hver dag på besøget (hvis det ikke er alt for langt),
 * plus alle dage med indlæg eller billeder – sorteret.
 */
export function journalDays(from: string | null, to: string | null, entryDates: string[], photoDates: string[]): string[] {
  return [...new Set([...daysBetween(from, to), ...entryDates, ...photoDates])].sort();
}
