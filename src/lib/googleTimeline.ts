// Import af placeringshistorik fra Google Maps ("Tidslinje").
// Alt her sker på brugerens egen enhed – filen sendes ingen steder hen.
//
// Understøttede formater:
//  1. Google Takeout (før 2024): "Semantic Location History/ÅÅÅÅ/ÅÅÅÅ_MÅNED.json"
//     { timelineObjects: [{ placeVisit: { location: { latitudeE7, longitudeE7, name }, duration } }] }
//  2. Ny eksport fra Android (2024+): "Timeline.json"
//     { semanticSegments: [{ startTime, endTime, visit: { topCandidate: { placeLocation: { latLng: "55.67°, 12.56°" } } } }] }
//  3. Ny eksport fra iPhone (2024+): [{ startTime, endTime, visit: { topCandidate: { placeLocation: "geo:55.67,12.56" } } }]
import { isoDay } from './exif';
import { distanceKm } from './travel';
import { locale } from '../i18n';
import { t } from '../i18n';

export interface Visit {
  lat: number;
  lng: number;
  start: Date;
  end: Date;
  /** Kun det gamle Takeout-format har navne */
  name?: string;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** "55.6761°, 12.5683°", "geo:55.6761,12.5683" eller "55.6761,12.5683" */
export function parseLatLng(value: unknown): { lat: number; lng: number } | null {
  if (!value) return null;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.latLng === 'string') return parseLatLng(v.latLng);
    if (typeof v.latitudeE7 === 'number' && typeof v.longitudeE7 === 'number') return valid(v.latitudeE7 / 1e7, v.longitudeE7 / 1e7);
    return null;
  }
  if (typeof value !== 'string') return null;
  const m = value.replace(/^geo:/, '').match(/(-?\d+(?:\.\d+)?)°?\s*,\s*(-?\d+(?:\.\d+)?)°?/);
  return m ? valid(Number(m[1]), Number(m[2])) : null;
}

function valid(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

function parseTime(value: unknown): Date | null {
  if (typeof value === 'number') return new Date(value);
  if (typeof value !== 'string' || !value) return null;
  // Gamle filer har både "startTimestamp" (ISO) og "startTimestampMs" (tal som tekst)
  const d = /^\d{10,}$/.test(value) ? new Date(Number(value)) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function visitFrom(lat_lng: { lat: number; lng: number } | null, start: Date | null, end: Date | null, name?: string): Visit | null {
  if (!lat_lng || !start) return null;
  return { ...lat_lng, start, end: end && end >= start ? end : start, name: name?.trim() || undefined };
}

type Json = Record<string, unknown>;

/** Læs besøg ud af én JSON-fil i et af de kendte formater */
export function parseTimelineJson(data: unknown): Visit[] {
  const visits: Visit[] = [];

  // 1. Takeout (Semantic Location History)
  if (data && typeof data === 'object' && Array.isArray((data as Json).timelineObjects)) {
    for (const obj of (data as { timelineObjects: Json[] }).timelineObjects) {
      const pv = obj.placeVisit as Json | undefined;
      if (!pv) continue;
      const loc = (pv.location ?? {}) as Json;
      const dur = (pv.duration ?? {}) as Json;
      const v = visitFrom(
        parseLatLng(loc) ?? parseLatLng({ latitudeE7: pv.centerLatE7, longitudeE7: pv.centerLngE7 }),
        parseTime(dur.startTimestamp ?? dur.startTimestampMs),
        parseTime(dur.endTimestamp ?? dur.endTimestampMs),
        typeof loc.name === 'string' ? loc.name : undefined,
      );
      if (v) visits.push(v);
    }
    return visits;
  }

  // 2. Android ({ semanticSegments }) og 3. iPhone (array)
  const segments = Array.isArray(data)
    ? (data as Json[])
    : data && typeof data === 'object' && Array.isArray((data as Json).semanticSegments)
      ? ((data as Json).semanticSegments as Json[])
      : null;
  if (segments) {
    for (const seg of segments) {
      const visit = seg.visit as Json | undefined;
      if (!visit) continue;
      const top = (visit.topCandidate ?? {}) as Json;
      const v = visitFrom(parseLatLng(top.placeLocation), parseTime(seg.startTime), parseTime(seg.endTime));
      if (v) visits.push(v);
    }
  }
  return visits;
}

/** Fortæl, hvis det er rå GPS-punkter (Records.json), som vi ikke kan bruge */
export function looksLikeRawRecords(data: unknown): boolean {
  return Boolean(data && typeof data === 'object' && Array.isArray((data as Json).locations));
}

// ─── Hjem, ophold og rejser ──────────────────────────────────────────────
/** Hjemmet = det område (ca. 10 × 10 km), hvor du har tilbragt mest tid */
export function findHome(visits: Visit[]): { lat: number; lng: number } | null {
  const cells = new Map<string, { hours: number; lat: number; lng: number; n: number }>();
  for (const v of visits) {
    const key = `${Math.round(v.lat * 10)},${Math.round(v.lng * 10)}`;
    const c = cells.get(key) ?? { hours: 0, lat: 0, lng: 0, n: 0 };
    c.hours += (v.end.getTime() - v.start.getTime()) / HOUR;
    c.lat += v.lat;
    c.lng += v.lng;
    c.n++;
    cells.set(key, c);
  }
  let best: { hours: number; lat: number; lng: number; n: number } | null = null;
  for (const c of cells.values()) if (!best || c.hours > best.hours) best = c;
  return best ? { lat: best.lat / best.n, lng: best.lng / best.n } : null;
}

export interface Stay {
  id: string;
  lat: number;
  lng: number;
  from: string; // YYYY-MM-DD
  to: string;
  visits: number;
  hours: number;
  /** Navn fra Google (kun gamle filer) – det hyppigste blandt besøgene */
  googleName?: string;
}

export interface TripCandidate {
  id: string;
  stays: Stay[];
  from: string;
  to: string;
}

export interface TimelineAnalysis {
  home: { lat: number; lng: number } | null;
  trips: TripCandidate[];
  visits: number;
  firstYear: number | null;
  lastYear: number | null;
}

/** Besøg inden for så mange km hører til samme ophold */
const STAY_RADIUS_KM = 30;

/**
 * Find rejser: perioder, hvor du har været mindst `awayKm` fra hjemmet.
 * Inden for en rejse samles besøg tæt på hinanden til ophold (= steder i logbogen).
 */
export function analyzeTimeline(all: Visit[], awayKm = 60): TimelineAnalysis {
  const visits = [...all].sort((a, b) => a.start.getTime() - b.start.getTime());
  const home = findHome(visits);
  const trips: TripCandidate[] = [];
  let current: { stays: (Stay & { names: Map<string, number>; lastEnd: number })[] } | null = null;

  const closeTrip = () => {
    if (current?.stays.length) {
      const stays = current.stays.map(({ names, lastEnd: _lastEnd, ...s }) => {
        const top = [...names.entries()].sort((a, b) => b[1] - a[1])[0];
        return { ...s, googleName: top?.[0] };
      });
      // Stabilt id (dato), så valg og navne bevares, hvis afstanden ændres
      trips.push({ id: `rejse-${stays[0].id}`, stays, from: stays[0].from, to: stays[stays.length - 1].to });
    }
    current = null;
  };

  for (const v of visits) {
    const away = !home || distanceKm(home, v) >= awayKm;
    if (!away) {
      closeTrip(); // hjemme igen – rejsen er slut
      continue;
    }
    current ??= { stays: [] };
    const last = current.stays[current.stays.length - 1];
    const hours = (v.end.getTime() - v.start.getTime()) / HOUR;
    // Samme ophold: tæt på og uden flere dages pause
    if (last && distanceKm(last, v) <= STAY_RADIUS_KM && v.start.getTime() - last.lastEnd <= 2 * DAY) {
      const n = last.visits + 1;
      last.lat += (v.lat - last.lat) / n;
      last.lng += (v.lng - last.lng) / n;
      last.visits = n;
      last.hours += hours;
      last.to = isoDay(v.end);
      last.lastEnd = Math.max(last.lastEnd, v.end.getTime());
      if (v.name) last.names.set(v.name, (last.names.get(v.name) ?? 0) + 1);
    } else {
      // Har man været væk i mere end en uge uden besøg, regnes det som en ny rejse
      if (last && v.start.getTime() - last.lastEnd > 7 * DAY) {
        closeTrip();
        current = { stays: [] };
      }
      current.stays.push({
        id: `${isoDay(v.start)}@${v.lat.toFixed(3)},${v.lng.toFixed(3)}`,
        lat: v.lat,
        lng: v.lng,
        from: isoDay(v.start),
        to: isoDay(v.end),
        visits: 1,
        hours,
        names: new Map(v.name ? [[v.name, 1]] : []),
        lastEnd: v.end.getTime(),
      });
    }
  }
  closeTrip();

  const years = visits.map((v) => v.start.getFullYear());
  return {
    home,
    trips: trips.reverse(), // nyeste først
    visits: visits.length,
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null,
  };
}

/** Rejsens navn ud fra landene og måneden, fx "Italien og Frankrig, juli 2024" */
export function tripName(countries: (string | null)[], from: string): string {
  const unique = [...new Set(countries.filter((c): c is string => Boolean(c)))];
  const month = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(new Date(`${from}T12:00:00`));
  const where =
    unique.length === 0
      ? t('Rejse')
      : unique.length === 1
        ? unique[0]
        : unique.length === 2
          ? t('{0} og {1}', { 0: unique[0], 1: unique[1] })
          : t('{0}, {1} m.fl.', { 0: unique[0], 1: unique[1] });
  return `${where}, ${month}`;
}
