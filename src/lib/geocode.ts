// Stedsøgning via OpenStreetMap Nominatim (gratis, ingen API-nøgle).
// Brugsvilkår: max ~1 kald/sekund, så kald debounces i UI'et.
import { lang, t } from '../i18n';

const BASE = 'https://nominatim.openstreetmap.org';

export interface GeoResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  country: string | null;
  countryCode: string | null;
}

interface NominatimItem {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  address?: Record<string, string>;
}

function toResult(item: NominatimItem): GeoResult {
  const a = item.address ?? {};
  const name =
    item.name ||
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    a.county ||
    a.state ||
    a.country ||
    item.display_name.split(',')[0];
  return {
    name,
    displayName: item.display_name,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    country: a.country ?? null,
    countryCode: a.country_code ? a.country_code.toUpperCase() : null,
  };
}

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': lang === 'en' ? 'en' : 'da,en', ...params });
  const res = await fetch(`${BASE}${path}?${qs}`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(res.status === 429 ? t("For mange søgninger – vent et øjeblik") : t("Søgning fejlede"));
  return res.json() as Promise<T>;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const items = await get<NominatimItem[]>('/search', { q: query, limit: '8' }, signal);
  return items.map(toResult);
}

/** Find navn/land for et punkt på kortet. Returnerer null hvis intet findes (fx midt i havet). */
export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<GeoResult | null> {
  const item = await get<NominatimItem & { error?: string }>(
    '/reverse',
    { lat: String(lat), lon: String(lng), zoom: '10' },
    signal,
  );
  if (item.error) return null;
  return { ...toResult(item), lat, lng };
}

/** "DK" → 🇩🇰 */
export function flagEmoji(code: string | null | undefined): string {
  if (!code || !/^[a-z]{2}$/i.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
