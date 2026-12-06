// Oversættelse: dansk er grundsproget og bruges som nøgle – t('Gem') giver "Save" på engelsk.
// Mangler en oversættelse, vises den danske tekst (og en test i tests/unit/i18n.test.ts fanger det).
import { LANG_KEY } from '../lib/storageKeys';
import { en } from './en';

export type Lang = 'da' | 'en';
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'da', name: 'Dansk' },
  { code: 'en', name: 'English' },
];

function detect(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'da' || saved === 'en') return saved;
  } catch {
    // ignorer
  }
  // Uden browser (fx i tests) er dansk standard
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'da';
  // Dansk (og norsk/svensk, som forstår dansk) får dansk – alle andre engelsk
  return /^(da|nb|nn|no|sv)\b/i.test(navigator.language ?? '') ? 'da' : 'en';
}

export const lang: Lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

/** Sprogkode til Intl (datoer, tal, landenavne) */
export const locale = (): string => (lang === 'en' ? 'en-GB' : 'da-DK');

/** Oversæt en dansk tekst. {navn} erstattes med værdier: t('Hej {name}', { name }) */
export function t(da: string, vars?: Record<string, string | number | null | undefined>): string {
  const text = lang === 'en' ? (en[da] ?? da) : da;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m)) : text;
}

/** Skift sprog – siden genindlæses, så alt (også tekster beregnet ved opstart) følger med */
export function setLang(next: Lang) {
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // ignorer
  }
  window.location.reload();
}
