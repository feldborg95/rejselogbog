// Milepæle ("badges"): små præstationer ud fra dine rejser. Rene funktioner – ingen netværk.
import { t } from '../i18n';
import { continentOf } from './continents';
import { chronological, distanceKm, span } from './travel';
import type { PlaceSummary, Trip } from './types';

export interface Badge {
  id: string;
  icon: string;
  title: string;
  description: string;
  /** Hvor langt du er nået, fx 7 (af target 10) */
  current: number;
  target: number;
  achieved: boolean;
  /** Dato (YYYY-MM-DD) for det besøg, der låste milepælen op – hvis den kan udledes */
  achievedOn: string | null;
}

const NORDIC = ['DK', 'SE', 'NO', 'FI', 'IS'];
const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
const ARCTIC_CIRCLE = 66.56;

/** Løbende tal, der vokser for hvert besøg (i kronologisk rækkefølge) */
interface Running {
  places: number;
  countries: Set<string>;
  continents: Set<string>;
  km: number;
  years: Set<number>;
  nordic: Set<string>;
  eu: Set<string>;
  arctic: number;
  south: number;
  hemispheres: Set<string>;
}

type Def = {
  id: string;
  icon: string;
  title: () => string;
  description: () => string;
  target: number;
  /** Løbende værdi (giver også datoen for, hvornår målet blev nået) */
  running?: (r: Running) => number;
  /** Værdi, der kun kan beregnes samlet */
  total?: (s: Totals) => number;
};

interface Totals {
  photos: number;
  trips: number;
  maxStops: number;
  longestTripDays: number;
  wishes: number;
  rated: number;
  maxCountriesInYear: number;
}

const DEFS: Def[] = [
  { id: 'first-pin', icon: '📍', title: () => t('Første pin'), description: () => t('Sæt din første pin på kortet'), target: 1, running: (r) => r.places },
  { id: 'places-10', icon: '🗺️', title: () => t('Opdagelsesrejsende'), description: () => t('Besøg 10 steder'), target: 10, running: (r) => r.places },
  { id: 'places-50', icon: '🧭', title: () => t('Globetrotter'), description: () => t('Besøg 50 steder'), target: 50, running: (r) => r.places },
  { id: 'places-100', icon: '🏆', title: () => t('Hundrede steder'), description: () => t('Besøg 100 steder'), target: 100, running: (r) => r.places },
  { id: 'countries-5', icon: '🎒', title: () => t('Grænsekrydser'), description: () => t('Besøg 5 lande'), target: 5, running: (r) => r.countries.size },
  { id: 'countries-10', icon: '✈️', title: () => t('Ti flag'), description: () => t('Besøg 10 lande'), target: 10, running: (r) => r.countries.size },
  { id: 'countries-25', icon: '🌍', title: () => t('Verdensvant'), description: () => t('Besøg 25 lande'), target: 25, running: (r) => r.countries.size },
  { id: 'countries-50', icon: '🌎', title: () => t('Halvtreds lande'), description: () => t('Besøg 50 lande'), target: 50, running: (r) => r.countries.size },
  { id: 'countries-100', icon: '🌏', title: () => t('Verdensborger'), description: () => t('Besøg 100 lande'), target: 100, running: (r) => r.countries.size },
  { id: 'continents-3', icon: '🧳', title: () => t('Tre verdensdele'), description: () => t('Besøg 3 verdensdele'), target: 3, running: (r) => r.continents.size },
  {
    id: 'continents-6',
    icon: '🌐',
    title: () => t('Alle beboede verdensdele'),
    description: () => t('Besøg Europa, Asien, Afrika, Nord- og Sydamerika og Oceanien'),
    target: 6,
    running: (r) => [...r.continents].filter((c) => c !== 'Antarktis').length,
  },
  { id: 'antarctica', icon: '🐧', title: () => t('Pingvinernes land'), description: () => t('Besøg Antarktis'), target: 1, running: (r) => (r.continents.has('Antarktis') ? 1 : 0) },
  { id: 'km-10000', icon: '🚆', title: () => t('10.000 km'), description: () => t('Rejs 10.000 km mellem dine steder'), target: 10_000, running: (r) => Math.round(r.km) },
  { id: 'km-40075', icon: '🌀', title: () => t('Jorden rundt'), description: () => t('Rejs 40.075 km – én gang rundt om jorden'), target: 40_075, running: (r) => Math.round(r.km) },
  { id: 'km-100000', icon: '🚀', title: () => t('100.000 km'), description: () => t('Rejs 100.000 km mellem dine steder'), target: 100_000, running: (r) => Math.round(r.km) },
  { id: 'arctic', icon: '❄️', title: () => t('Over polarcirklen'), description: () => t('Besøg et sted nord for polarcirklen'), target: 1, running: (r) => r.arctic },
  { id: 'south', icon: '🌞', title: () => t('Syd for ækvator'), description: () => t('Besøg et sted på den sydlige halvkugle'), target: 1, running: (r) => r.south },
  {
    id: 'hemispheres',
    icon: '🧿',
    title: () => t('Alle fire halvkugler'),
    description: () => t('Besøg steder nord, syd, øst og vest for ækvator og nulmeridianen'),
    target: 4,
    running: (r) => r.hemispheres.size,
  },
  { id: 'nordic', icon: '🛶', title: () => t('Hele Norden'), description: () => t('Besøg Danmark, Sverige, Norge, Finland og Island'), target: 5, running: (r) => r.nordic.size },
  { id: 'eu-10', icon: '🇪🇺', title: () => t('Europæer'), description: () => t('Besøg 10 EU-lande'), target: 10, running: (r) => r.eu.size },
  { id: 'years-5', icon: '📅', title: () => t('Trofast rejsende'), description: () => t('Rejs i 5 forskellige år'), target: 5, running: (r) => r.years.size },
  { id: 'year-5-countries', icon: '🎉', title: () => t('Et vildt år'), description: () => t('Besøg 5 lande på ét år'), target: 5, total: (s) => s.maxCountriesInYear },
  { id: 'trip-first', icon: '🧳', title: () => t('Første rejse'), description: () => t('Saml steder i en rejse'), target: 1, total: (s) => s.trips },
  { id: 'trip-5-stops', icon: '🚂', title: () => t('Interrail-ånd'), description: () => t('Lav en rejse med 5 stop'), target: 5, total: (s) => s.maxStops },
  { id: 'long-trip', icon: '⏳', title: () => t('Langtidsrejsende'), description: () => t('Vær af sted i 14 dage på én rejse'), target: 14, total: (s) => s.longestTripDays },
  { id: 'photos-100', icon: '📸', title: () => t('Fotograf'), description: () => t('Gem 100 billeder'), target: 100, total: (s) => s.photos },
  { id: 'photos-1000', icon: '🎞️', title: () => t('Fotoalbum'), description: () => t('Gem 1.000 billeder'), target: 1000, total: (s) => s.photos },
  { id: 'wishes-10', icon: '⭐', title: () => t('Drømmer'), description: () => t('Sæt 10 steder på din ønskeliste'), target: 10, total: (s) => s.wishes },
  { id: 'rated-10', icon: '🌟', title: () => t('Anmelder'), description: () => t('Giv 10 steder stjerner'), target: 10, total: (s) => s.rated },
];

export const BADGE_COUNT = DEFS.length;

export function computeBadges(all: PlaceSummary[], trips: Pick<Trip, 'id'>[], skipHome: string | null = null): Badge[] {
  const visited = chronological(all.filter((p) => p.status === 'visited'));
  const counts = (code: string | null): code is string => Boolean(code) && code !== skipHome;

  // Løbende gennemgang i den rækkefølge, du har rejst – så vi kender datoen for hver milepæl
  const r: Running = {
    places: 0,
    countries: new Set(),
    continents: new Set(),
    km: 0,
    years: new Set(),
    nordic: new Set(),
    eu: new Set(),
    arctic: 0,
    south: 0,
    hemispheres: new Set(),
  };
  const achievedOn = new Map<string, string | null>();
  let prev: PlaceSummary | null = null;
  for (const p of visited) {
    r.places++;
    if (counts(p.country_code)) {
      r.countries.add(p.country_code);
      const c = continentOf(p.country_code);
      if (c) r.continents.add(c);
      if (NORDIC.includes(p.country_code)) r.nordic.add(p.country_code);
      if (EU.includes(p.country_code)) r.eu.add(p.country_code);
    }
    if (prev && p.visited_from && prev.visited_from) r.km += distanceKm(prev, p);
    if (p.visited_from) r.years.add(Number(p.visited_from.slice(0, 4)));
    if (p.lat >= ARCTIC_CIRCLE) r.arctic = 1;
    if (p.lat < 0) r.south = 1;
    r.hemispheres.add(p.lat >= 0 ? 'N' : 'S').add(p.lng >= 0 ? 'E' : 'W');
    prev = p;
    for (const d of DEFS) {
      if (d.running && !achievedOn.has(d.id) && d.running(r) >= d.target) achievedOn.set(d.id, p.visited_from);
    }
  }

  const perYear = new Map<string, Set<string>>();
  for (const p of visited) {
    if (!p.visited_from || !counts(p.country_code)) continue;
    const y = p.visited_from.slice(0, 4);
    perYear.set(y, (perYear.get(y) ?? new Set()).add(p.country_code));
  }
  const tripStops = trips.map((tr) => visited.filter((p) => p.trip_id === tr.id));
  const totals: Totals = {
    photos: visited.reduce((n, p) => n + p.photo_count, 0),
    trips: tripStops.filter((s) => s.length > 0).length,
    maxStops: Math.max(0, ...tripStops.map((s) => s.length)),
    longestTripDays: Math.max(0, ...tripStops.map((s) => span(s).days ?? 0)),
    wishes: all.filter((p) => p.status === 'wishlist').length,
    rated: visited.filter((p) => p.rating).length,
    maxCountriesInYear: Math.max(0, ...[...perYear.values()].map((s) => s.size)),
  };

  return DEFS.map((d) => {
    const current = d.running ? d.running(r) : d.total!(totals);
    const achieved = current >= d.target;
    return {
      id: d.id,
      icon: d.icon,
      title: d.title(),
      description: d.description(),
      current: Math.min(current, d.target),
      target: d.target,
      achieved,
      achievedOn: achieved ? (achievedOn.get(d.id) ?? null) : null,
    };
  });
}

// ─── Hvilke har brugeren allerede set? (så nye milepæle kan fejres) ──────
const seenKey = (userId: string) => `rejselogbog:badges:${userId}`;

/**
 * Nye milepæle siden sidst. Første gang huskes de eksisterende stille og roligt,
 * så man ikke får en byge af fejringer for gamle rejser.
 */
export function newlyAchieved(userId: string, badges: Badge[]): Badge[] {
  const achieved = badges.filter((b) => b.achieved);
  let seen: string[] | null = null;
  try {
    seen = JSON.parse(localStorage.getItem(seenKey(userId)) ?? 'null');
  } catch {
    seen = null;
  }
  if (!Array.isArray(seen)) {
    markSeen(userId, achieved);
    return [];
  }
  return achieved.filter((b) => !seen!.includes(b.id));
}

export function markSeen(userId: string, badges: Badge[]) {
  try {
    const prev: string[] = JSON.parse(localStorage.getItem(seenKey(userId)) ?? '[]') ?? [];
    localStorage.setItem(seenKey(userId), JSON.stringify([...new Set([...prev, ...badges.map((b) => b.id)])]));
  } catch {
    // ignorer
  }
}
