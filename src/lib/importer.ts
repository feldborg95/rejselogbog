// Grupperer billeder efter hvor og hvornår de er taget, så hver gruppe kan blive ét sted.
import type { PhotoMeta } from './exif';
import { dayRange } from './exif';
import { distanceKm } from './travel';
import type { PlaceSummary } from './types';
import { locale } from '../i18n';

export interface ImportPhoto extends PhotoMeta {
  id: string;
  file: File;
}

export interface PhotoGroup {
  id: string;
  photos: ImportPhoto[];
  /** Midtpunkt for gruppen – null for billeder uden GPS */
  lat: number | null;
  lng: number | null;
  from: string | null;
  to: string | null;
}

/** Billeder højst så langt fra hinanden hører til samme sted */
const RADIUS_KM = 25;
/** Er der mere end så mange dage mellem to besøg samme sted, bliver det to steder */
const GAP_DAYS = 14;
const DAY = 86_400_000;

export function groupPhotos(photos: ImportPhoto[]): PhotoGroup[] {
  const withGps = photos.filter((p) => p.lat !== null && p.lng !== null);
  const without = photos.filter((p) => p.lat === null || p.lng === null);

  // Kronologisk, så "samme by, ny rejse" kan skilles ad på tidsafstand
  const sorted = [...withGps].sort((a, b) => (a.takenAt?.getTime() ?? 0) - (b.takenAt?.getTime() ?? 0));

  interface Cluster {
    photos: ImportPhoto[];
    lat: number;
    lng: number;
    last: number | null;
  }
  const clusters: Cluster[] = [];
  for (const p of sorted) {
    const t = p.takenAt?.getTime() ?? null;
    const match = clusters.find(
      (c) =>
        distanceKm(c, { lat: p.lat!, lng: p.lng! }) <= RADIUS_KM &&
        (t === null || c.last === null || t - c.last <= GAP_DAYS * DAY),
    );
    if (match) {
      match.photos.push(p);
      // Løbende gennemsnit som midtpunkt
      const n = match.photos.length;
      match.lat += (p.lat! - match.lat) / n;
      match.lng += (p.lng! - match.lng) / n;
      if (t !== null) match.last = Math.max(match.last ?? t, t);
    } else {
      clusters.push({ photos: [p], lat: p.lat!, lng: p.lng!, last: t });
    }
  }

  const groups: PhotoGroup[] = clusters.map((c, i) => ({
    id: `g${i}`,
    photos: c.photos,
    lat: c.lat,
    lng: c.lng,
    ...dayRange(c.photos.map((p) => p.takenAt)),
  }));
  if (without.length) {
    groups.push({ id: 'no-gps', photos: without, lat: null, lng: null, ...dayRange(without.map((p) => p.takenAt)) });
  }
  return groups;
}

function overlaps(aFrom: string | null, aTo: string | null, bFrom: string | null, bTo: string | null, slackDays = 3) {
  if (!aFrom || !bFrom) return true; // uden datoer kan vi ikke udelukke det
  const t = (d: string) => new Date(d).getTime();
  return t(aFrom) - slackDays * DAY <= t(bTo ?? bFrom) && t(bFrom) - slackDays * DAY <= t(aTo ?? aFrom);
}

/**
 * Find et eksisterende sted, gruppen sandsynligvis hører til:
 * tæt på (≤ 25 km) og med overlappende datoer (eller uden datoer).
 */
export function matchPlace(group: PhotoGroup, places: PlaceSummary[]): PlaceSummary | null {
  if (group.lat === null || group.lng === null) return null;
  const candidates = places
    .map((p) => ({ p, km: distanceKm(p, { lat: group.lat!, lng: group.lng! }) }))
    .filter(({ p, km }) => km <= RADIUS_KM && overlaps(p.visited_from, p.visited_to, group.from, group.to))
    .sort((a, b) => a.km - b.km);
  return candidates[0]?.p ?? null;
}

/** Steder sorteret efter afstand til gruppen (til vælgeren) */
export function placesByDistance(group: PhotoGroup, places: PlaceSummary[]): { place: PlaceSummary; km: number | null }[] {
  const list = places.map((place) => ({
    place,
    km: group.lat !== null && group.lng !== null ? distanceKm(place, { lat: group.lat, lng: group.lng }) : null,
  }));
  return list.sort((a, b) =>
    a.km !== null && b.km !== null ? a.km - b.km : a.place.name.localeCompare(b.place.name, locale()),
  );
}

/** Vent mellem kald til Nominatim (max 1 i sekundet) */
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
