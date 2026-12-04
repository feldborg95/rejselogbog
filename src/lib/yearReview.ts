// "Dit rejseår": samler et års rejser til et overblik. Rene funktioner uden
// netværk eller DOM, så de kan testes direkte.
import { continentOf } from './continents';
import { nights } from './format';
import { chronological, routeKm, span } from './travel';
import type { PlaceSummary, Trip } from './types';

export interface YearTrip {
  id: string;
  name: string;
  stops: number;
  days: number | null;
  km: number;
}

export interface YearReview {
  year: number;
  /** Besøgte steder med startdato i året, kronologisk */
  places: PlaceSummary[];
  /** Landekoder besøgt i året (evt. uden hjemland) */
  countries: string[];
  /** Lande besøgt for første gang nogensinde i dette år */
  newCountries: string[];
  continents: string[];
  km: number;
  nights: number;
  photos: number;
  /** Antal steder pr. måned (jan = 0) */
  months: number[];
  trips: YearTrip[];
  /** Højest bedømte sted (ved lighed: flest billeder) */
  favourite: PlaceSummary | null;
  /** Længste tur: rejse eller enkeltsted, målt i dage */
  longest: { name: string; days: number; link: string } | null;
  /** Land med flest steder i året */
  topCountry: { code: string; count: number } | null;
  topTags: [string, number][];
}

const yearOf = (d: string | null) => (d ? Number(d.slice(0, 4)) : null);

/** År med mindst ét besøgt, dateret sted – nyeste først */
export function availableYears(places: PlaceSummary[]): number[] {
  const years = new Set<number>();
  for (const p of places) {
    const y = p.status === 'visited' ? yearOf(p.visited_from) : null;
    if (y) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

export function buildYearReview(
  year: number,
  allPlaces: PlaceSummary[],
  trips: Trip[],
  skipHome: string | null = null,
): YearReview {
  const visited = allPlaces.filter((p) => p.status === 'visited');
  const places = chronological(visited.filter((p) => yearOf(p.visited_from) === year));

  const counts = (p: PlaceSummary) => Boolean(p.country_code) && p.country_code !== skipHome;
  const countries = [...new Set(places.filter(counts).map((p) => p.country_code!))];

  // Lande set før dette år (daterede besøg med tidligere startår)
  const before = new Set(
    visited.filter((p) => p.country_code && (yearOf(p.visited_from) ?? Infinity) < year).map((p) => p.country_code!),
  );
  const newCountries = countries.filter((c) => !before.has(c));

  const continents = [...new Set(countries.map(continentOf).filter((c): c is string => Boolean(c)))];

  const months = Array.from({ length: 12 }, () => 0);
  for (const p of places) months[Number(p.visited_from!.slice(5, 7)) - 1]++;

  const tripList: YearTrip[] = trips
    .map((t) => {
      const stops = chronological(places.filter((p) => p.trip_id === t.id));
      return { id: t.id, name: t.name, stops: stops.length, days: span(stops).days, km: routeKm(stops) };
    })
    .filter((t) => t.stops > 0)
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0));

  const candidates = [
    ...tripList.filter((t) => t.days).map((t) => ({ name: t.name, days: t.days!, link: `/rejser/${t.id}` })),
    ...places
      .filter((p) => !p.trip_id)
      .map((p) => ({ name: p.name, days: span([p]).days ?? 0, link: `/sted/${p.id}` }))
      .filter((c) => c.days > 0),
  ].sort((a, b) => b.days - a.days);

  const favourite =
    [...places]
      .filter((p) => p.rating)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.photo_count - a.photo_count)[0] ??
    [...places].sort((a, b) => b.photo_count - a.photo_count).find((p) => p.photo_count > 0) ??
    null;

  const perCountry = new Map<string, number>();
  for (const p of places.filter(counts)) perCountry.set(p.country_code!, (perCountry.get(p.country_code!) ?? 0) + 1);
  const top = [...perCountry.entries()].sort((a, b) => b[1] - a[1])[0];

  const tagCount = new Map<string, number>();
  for (const p of places) for (const t of p.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);

  return {
    year,
    places,
    countries,
    newCountries,
    continents,
    km: routeKm(places),
    nights: places.reduce((n, p) => n + (nights(p.visited_from, p.visited_to) ?? 0), 0),
    photos: places.reduce((n, p) => n + p.photo_count, 0),
    months,
    trips: tripList,
    favourite,
    longest: candidates[0] ?? null,
    topCountry: top && top[1] > 1 ? { code: top[0], count: top[1] } : null,
    topTags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}
