// Planlagte rejser: ønsker med en dato. Rene funktioner.
import { isoDay } from './exif';
import type { PlaceSummary } from './types';

export const todayIso = (now = new Date()) => isoDay(now);

function toUtc(d: string): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

/** Antal dage fra `today` til `date` (negativt, hvis datoen er passeret) */
export function daysUntil(date: string, today: string): number {
  return Math.round((toUtc(date) - toUtc(today)) / 86_400_000);
}

const endOf = (p: Pick<PlaceSummary, 'visited_from' | 'visited_to'>) => p.visited_to ?? p.visited_from;

/** Planlagte rejser, der ikke er overstået endnu – den nærmeste først */
export function upcoming<T extends PlaceSummary>(places: T[], today: string): T[] {
  return places
    .filter((p) => p.status === 'wishlist' && p.visited_from && endOf(p)! >= today)
    .sort((a, b) => a.visited_from!.localeCompare(b.visited_from!));
}

/** Planlagte rejser, hvis sidste dag er passeret – de flyttes til besøgte steder */
export function finishedPlans<T extends PlaceSummary>(places: T[], today: string): T[] {
  return places.filter((p) => p.status === 'wishlist' && p.visited_from && endOf(p)! < today);
}

export interface Countdown {
  /** Rejsens navn (eller stedets, hvis det ikke er en del af en rejse) */
  title: string;
  /** Stedet, tjeklisten hører til, og som der linkes til */
  place: PlaceSummary;
  tripId: string | null;
  stops: PlaceSummary[];
  from: string;
  to: string;
  /** Dage til afrejse (0 = i dag) – eller null, hvis rejsen er i gang */
  daysLeft: number | null;
  /** Dag nr. på rejsen, hvis den er i gang */
  dayOfTrip: number | null;
  totalDays: number;
}

/** Nedtælling til den næste planlagte rejse (stop på samme rejse samles) */
export function nextCountdown(places: PlaceSummary[], trips: { id: string; name: string }[], today: string): Countdown | null {
  const list = upcoming(places, today);
  const first = list[0];
  if (!first) return null;
  const stops = first.trip_id ? list.filter((p) => p.trip_id === first.trip_id) : [first];
  const from = stops[0].visited_from!;
  const to = stops.map((p) => endOf(p)!).sort().pop()!;
  const started = from <= today;
  return {
    title: (first.trip_id && trips.find((t) => t.id === first.trip_id)?.name) || first.name,
    place: first,
    tripId: first.trip_id,
    stops,
    from,
    to,
    daysLeft: started ? null : daysUntil(from, today),
    dayOfTrip: started ? daysUntil(today, from) + 1 : null,
    totalDays: daysUntil(to, from) + 1,
  };
}
