// Rejsefilm: rækkefølgen af "scener" ud fra stederne, billederne og dagbogen. Rene funktioner.
import { localDay } from './journal';

export interface FilmStop {
  id: string;
  name: string;
  country_code: string | null;
  lat: number;
  lng: number;
  visited_from: string | null;
  visited_to: string | null;
}

export interface FilmPhoto {
  id: string;
  url: string;
  caption: string | null;
  taken_at: string | null;
}

export interface FilmEntry {
  id: string;
  entry_date: string;
  body: string;
}

export type Slide =
  | { kind: 'intro'; duration: number }
  | { kind: 'map'; duration: number; stop: number }
  | { kind: 'photo'; duration: number; stop: number; photo: FilmPhoto; variant: number }
  | { kind: 'text'; duration: number; stop: number; entry: FilmEntry; background: string | null }
  | { kind: 'outro'; duration: number };

export const DURATION = { intro: 4000, map: 3500, photo: 4500, outro: 6000 };

/** Op til `max` elementer spredt jævnt ud over listen (første og sidste kommer altid med) */
export function sample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  if (max <= 1) return items.slice(0, max);
  return Array.from({ length: max }, (_, i) => items[Math.round((i * (items.length - 1)) / (max - 1))]);
}

/** Læsetid for et dagbogsindlæg: 4–10 sekunder afhængigt af længden */
export function textDuration(text: string): number {
  return Math.min(10_000, Math.max(4000, 2500 + text.length * 45));
}

/** Indlæg forkortes, så de kan læses på skærmen */
export function shorten(text: string, max = 320): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max * 0.6 ? space : max).trimEnd()} …`;
}

/**
 * Filmens scener: intro → for hvert stop: kortet flyver dertil, dagbogen og billederne
 * (i dagenes rækkefølge, så et indlæg står før den dags billeder) → afslutning.
 */
export function buildSlides(
  stops: FilmStop[],
  photos: Map<string, FilmPhoto[]>,
  journal: Map<string, FilmEntry[]>,
  perStop = 8,
): Slide[] {
  const slides: Slide[] = [{ kind: 'intro', duration: DURATION.intro }];
  let variant = 0;
  stops.forEach((stop, i) => {
    slides.push({ kind: 'map', duration: DURATION.map, stop: i });
    const pics = sample(photos.get(stop.id) ?? [], perStop);
    const entries = (journal.get(stop.id) ?? []).slice(0, 3);
    const background = pics[0]?.url ?? null;
    // Sortér efter dag: indlæg først på deres dag, billeder uden dato til sidst
    type Item = { day: string; order: number; slide: Slide };
    const items: Item[] = [
      ...entries.map((entry, k) => ({
        day: entry.entry_date,
        order: k,
        slide: { kind: 'text', duration: textDuration(shorten(entry.body)), stop: i, entry, background } as Slide,
      })),
      ...pics.map((photo, k) => ({
        day: photo.taken_at ? localDay(photo.taken_at) : '9999',
        order: 100 + k,
        slide: { kind: 'photo', duration: DURATION.photo, stop: i, photo, variant: variant++ % 4 } as Slide,
      })),
    ];
    items.sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order);
    slides.push(...items.map((it) => it.slide));
  });
  slides.push({ kind: 'outro', duration: DURATION.outro });
  return slides;
}
