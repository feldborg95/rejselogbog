import type { Place } from './types';
import { locale } from '../i18n';
import { t } from '../i18n';

// ─── Mærker ──────────────────────────────────────────────────────────────
export const PRESET_TAGS: { tag: string; emoji: string }[] = [
  { tag: 'Strand', emoji: '🏖️' },
  { tag: 'Storby', emoji: '🏙️' },
  { tag: 'Natur', emoji: '🌲' },
  { tag: 'Vandring', emoji: '🥾' },
  { tag: 'Mad', emoji: '🍜' },
  { tag: 'Kultur', emoji: '🏛️' },
  { tag: 'Bjerge', emoji: '⛰️' },
  { tag: 'Ø', emoji: '🏝️' },
  { tag: 'Roadtrip', emoji: '🚗' },
  { tag: 'Ski', emoji: '⛷️' },
  { tag: 'Festival', emoji: '🎉' },
  { tag: 'Afslapning', emoji: '🧘' },
];

const TAG_EMOJI = new Map(PRESET_TAGS.map((t) => [t.tag.toLowerCase(), t.emoji]));

export function tagLabel(tag: string): string {
  const emoji = TAG_EMOJI.get(tag.toLowerCase());
  // Faste mærker oversættes; egne mærker vises, som brugeren skrev dem
  return emoji ? `${emoji} ${t(PRESET_TAGS.find((p) => p.tag.toLowerCase() === tag.toLowerCase())!.tag)}` : `🏷️ ${tag}`;
}

// ─── Geografi ────────────────────────────────────────────────────────────
export type LatLng = Pick<Place, 'lat' | 'lng'>;

/** Storcirkel-afstand i km */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Sorter steder kronologisk (udaterede sidst, efter oprettelse) */
export function chronological<T extends Place>(places: T[]): T[] {
  return [...places].sort((a, b) => {
    if (a.visited_from && b.visited_from) return a.visited_from.localeCompare(b.visited_from);
    if (a.visited_from) return -1;
    if (b.visited_from) return 1;
    return a.created_at.localeCompare(b.created_at);
  });
}

/** Samlet længde af en rute gennem stederne i den givne rækkefølge */
export function routeKm(places: LatLng[]): number {
  let km = 0;
  for (let i = 1; i < places.length; i++) km += distanceKm(places[i - 1], places[i]);
  return km;
}

export function formatKm(km: number): string {
  return `${Math.round(km).toLocaleString(locale())} km`;
}

// ─── Datoer ──────────────────────────────────────────────────────────────
function toDate(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
}

/** Første og sidste dato for en gruppe steder, samt antal dage */
export function span(places: Place[]): { from: string | null; to: string | null; days: number | null } {
  const froms = places.map((p) => p.visited_from).filter((d): d is string => Boolean(d)).sort();
  const tos = places
    .map((p) => p.visited_to ?? p.visited_from)
    .filter((d): d is string => Boolean(d))
    .sort();
  const from = froms[0] ?? null;
  const to = tos[tos.length - 1] ?? null;
  const days = from && to ? Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1 : null;
  return { from, to, days };
}

/** "Dengang for X år siden": besøg, hvis periode rammer samme dato (±window dage) i et tidligere år */
export function onThisDay<T extends Place>(places: T[], today = new Date(), window = 3): { place: T; yearsAgo: number }[] {
  const result: { place: T; yearsAgo: number }[] = [];
  const day = 86_400_000;
  for (const p of places) {
    if (p.status !== 'visited' || !p.visited_from) continue;
    const from = toDate(p.visited_from);
    const to = toDate(p.visited_to ?? p.visited_from);
    for (let y = from.getFullYear(); y < today.getFullYear(); y++) {
      const anniversary = new Date(y, today.getMonth(), today.getDate());
      if (anniversary.getTime() >= from.getTime() - window * day && anniversary.getTime() <= to.getTime() + window * day) {
        result.push({ place: p, yearsAgo: today.getFullYear() - y });
        break;
      }
    }
  }
  return result.sort((a, b) => a.yearsAgo - b.yearsAgo);
}
