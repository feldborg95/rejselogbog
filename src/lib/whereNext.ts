// "Hvor nu?": forslag til næste rejse ud fra dine milepæle, regioner, ønskeliste og verdensdele.
// Rene funktioner – intet sendes nogen steder hen.
import type { Badge } from './badges';
import { CONTINENTS, CONTINENT_EMOJI, continentOf } from './continents';
import { countryName } from './countries';
import { distanceKm, formatKm } from './travel';
import { formatMonth } from './format';
import type { PlaceSummary } from './types';
import { locale, t } from '../i18n';

export interface Suggestion {
  id: string;
  icon: string;
  text: string;
  sub?: string;
  to?: string;
}

/** Regioner, man kan "samle" */
export const REGIONS: { id: string; name: () => string; icon: string; codes: string[] }[] = [
  { id: 'nordic', name: () => t('Norden'), icon: '🛶', codes: ['DK', 'SE', 'NO', 'FI', 'IS'] },
  { id: 'baltic', name: () => t('Baltikum'), icon: '🌲', codes: ['EE', 'LV', 'LT'] },
  { id: 'benelux', name: () => t('Benelux'), icon: '🚲', codes: ['BE', 'NL', 'LU'] },
  { id: 'iberia', name: () => t('Den Iberiske Halvø'), icon: '🥘', codes: ['ES', 'PT', 'AD'] },
  { id: 'british', name: () => t('De Britiske Øer'), icon: '☘️', codes: ['GB', 'IE'] },
  { id: 'alps', name: () => t('Alpelandene'), icon: '🏔️', codes: ['DE', 'AT', 'CH', 'LI'] },
  { id: 'central', name: () => t('Centraleuropa'), icon: '🏰', codes: ['PL', 'CZ', 'SK', 'HU'] },
  { id: 'balkans', name: () => t('Vestbalkan'), icon: '⛰️', codes: ['SI', 'HR', 'BA', 'RS', 'ME', 'MK', 'AL'] },
  { id: 'med', name: () => t('Middelhavsøerne'), icon: '🏝️', codes: ['MT', 'CY'] },
  { id: 'sea', name: () => t('Sydøstasien'), icon: '🍜', codes: ['TH', 'VN', 'KH', 'LA', 'MY', 'SG', 'ID', 'PH'] },
  { id: 'north-america', name: () => t('Nordamerika'), icon: '🗽', codes: ['US', 'CA', 'MX'] },
  { id: 'anz', name: () => t('Australien og New Zealand'), icon: '🦘', codes: ['AU', 'NZ'] },
];

const DAY = 86_400_000;

function list(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return t('{0} og {1}', { 0: names.slice(0, -1).join(', '), 1: names[names.length - 1] });
}

export function whereNext(all: PlaceSummary[], badges: Badge[], skipHome: string | null, today = new Date()): Suggestion[] {
  const visited = all.filter((p) => p.status === 'visited');
  const wishes = all.filter((p) => p.status === 'wishlist');
  const countries = new Set(visited.map((p) => p.country_code).filter((c): c is string => Boolean(c) && c !== skipHome));
  const out: Suggestion[] = [];

  // 1. Regioner, hvor der kun mangler lidt
  const regions = REGIONS.map((r) => {
    const seen = r.codes.filter((c) => countries.has(c));
    return { r, seen, missing: r.codes.filter((c) => !countries.has(c)) };
  })
    .filter(({ seen, missing }) => seen.length > 0 && missing.length > 0 && missing.length <= 3 && seen.length >= missing.length)
    .sort((a, b) => a.missing.length - b.missing.length || b.seen.length - a.seen.length);
  for (const { r, seen, missing } of regions.slice(0, 2)) {
    out.push({
      id: `region-${r.id}`,
      icon: r.icon,
      text: t('{0} af {1} lande i {2} – mangler kun {3}', { 0: seen.length, 1: r.codes.length, 2: r.name(), 3: list(missing.map(countryName)) }),
    });
  }

  // 2. Milepæle, der næsten er nået
  const close = badges
    .filter((b) => !b.achieved && b.target > 1 && b.current / b.target >= 0.5)
    .sort((a, b) => b.current / b.target - a.current / a.target)
    .slice(0, 2);
  for (const b of close) {
    out.push({
      id: `badge-${b.id}`,
      icon: b.icon,
      text: t('Tæt på milepælen "{0}"', { 0: b.title }),
      sub: `${b.description} · ${b.current.toLocaleString(locale())}/${b.target.toLocaleString(locale())}`,
      to: '/statistik#milepaele',
    });
  }

  // 3. Et ønske tæt på et sted, du allerede kender
  let near: { wish: PlaceSummary; from: PlaceSummary; km: number } | null = null;
  for (const w of wishes) {
    for (const v of visited) {
      const km = distanceKm(w, v);
      if (!near || km < near.km) near = { wish: w, from: v, km };
    }
  }
  if (near && near.km < 1500 && near.km > 5) {
    out.push({
      id: 'wish-near',
      icon: '📍',
      text: t('{0} ligger kun {1} fra {2}, hvor du har været', { 0: near.wish.name, 1: formatKm(near.km), 2: near.from.name }),
      sub: t('Fra din ønskeliste'),
      to: `/sted/${near.wish.id}`,
    });
  }

  // 4. En ny verdensdel
  const continents = new Set([...countries].map(continentOf));
  const missingContinents = CONTINENTS.filter((c) => c !== 'Antarktis' && !continents.has(c));
  if (visited.length > 0 && missingContinents.length > 0) {
    const withWish = missingContinents.map((c) => ({ c, wish: wishes.find((w) => continentOf(w.country_code) === c) })).find((x) => x.wish);
    const pick = withWish ?? { c: missingContinents[0], wish: undefined };
    out.push({
      id: 'continent',
      icon: CONTINENT_EMOJI[pick.c] ?? '🌍',
      text: t('En ny verdensdel? Du har endnu ikke været i {0}', { 0: t(pick.c) }),
      sub: pick.wish ? t('{0} står allerede på din ønskeliste', { 0: pick.wish.name }) : undefined,
      to: pick.wish ? `/sted/${pick.wish.id}` : undefined,
    });
  }

  // 5. Det ældste ønske
  const oldest = [...wishes].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  if (oldest && today.getTime() - Date.parse(oldest.created_at) > 180 * DAY && oldest.id !== near?.wish.id) {
    out.push({
      id: 'wish-old',
      icon: '⏳',
      text: t('{0} har stået på din ønskeliste siden {1}', { 0: oldest.name, 1: formatMonth(oldest.created_at.slice(0, 10)) }),
      sub: t('Måske er det i år?'),
      to: `/sted/${oldest.id}`,
    });
  }

  // 6. Lang tid siden sidste rejse
  const last = visited
    .map((p) => p.visited_to ?? p.visited_from)
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop();
  if (last) {
    const months = Math.floor((today.getTime() - Date.parse(`${last}T00:00:00`)) / (30.44 * DAY));
    if (months >= 3) {
      out.push({ id: 'since', icon: '🧳', text: t('Det er {0} måneder siden din sidste rejse – er det tid til den næste?', { 0: months }) });
    }
  }

  // Ingen data endnu
  if (out.length === 0 && wishes.length === 0) {
    out.push({ id: 'start-wish', icon: '⭐', text: t('Sæt dine drømmerejser på ønskelisten, så kommer der forslag her'), to: '/' });
  }
  return out;
}
