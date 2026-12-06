// Buede "flyruter" mellem steder – rene funktioner, så de kan testes.
import type { LatLng } from './travel';

export type Point = [number, number];

/**
 * En bue (kvadratisk Bézier) fra a til b, som på et flykort. Buen bøjer mod nord og
 * er højere jo længere strækningen er. Går ruten over datolinjen, tages den korte vej
 * (længdegraden må så gå ud over ±180, hvilket Leaflet tegner fint).
 */
export function arc(a: LatLng, b: LatLng, segments = 32): Point[] {
  let bLng = b.lng;
  if (bLng - a.lng > 180) bLng -= 360;
  else if (a.lng - bLng > 180) bLng += 360;
  const dx = bLng - a.lng;
  const dy = b.lat - a.lat;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-9) return [[a.lat, a.lng]];
  // Vinkelret på strækningen, altid med "opad" (nord) – eller mod øst, hvis ruten går lige nord-syd
  let px = -dy / dist;
  let py = dx / dist;
  if (py < 0 || (py === 0 && px < 0)) {
    px = -px;
    py = -py;
  }
  const bend = Math.min(dist * 0.2, 15);
  const cx = a.lng + dx / 2 + px * bend;
  const cy = a.lat + dy / 2 + py * bend;
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    const lat = u * u * a.lat + 2 * u * t * cy + t * t * b.lat;
    const lng = u * u * a.lng + 2 * u * t * cx + t * t * bLng;
    points.push([Math.max(-85, Math.min(85, lat)), lng]);
  }
  return points;
}

/** Sammenhængende bue gennem alle punkter (længdegraden holdes sammenhængende over datolinjen) */
export function arcPath(stops: LatLng[], segments = 32): Point[] {
  const out: Point[] = [];
  let prev: LatLng | null = null;
  for (const s of stops) {
    if (!prev) {
      prev = s;
      out.push([s.lat, s.lng]);
      continue;
    }
    const seg = arc(prev, s, segments);
    out.push(...seg.slice(1));
    const last = seg[seg.length - 1];
    prev = { lat: s.lat, lng: last[1] };
  }
  return out;
}
