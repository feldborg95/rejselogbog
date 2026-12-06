import { useEffect, useSyncExternalStore } from 'react';
import { PREFS_KEY as KEY } from './storageKeys';

// Små brugerindstillinger, gemt i browseren (localStorage) og delt mellem alle komponenter.

export type ThemePref = 'system' | 'light' | 'dark';
export type BaseLayer = 'map' | 'satellite';

interface Prefs {
  theme: ThemePref;
  base: BaseLayer;
  /** Farv besøgte lande på kortet */
  countries: boolean;
  /** Vis forsidebilledet som pin på kortet */
  photoPins: boolean;
}

const DEFAULTS: Prefs = { theme: 'system', base: 'map', countries: true, photoPins: true };

function read(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

let current = read();
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // privat browsing o.l. – indstillingen gælder så bare indtil siden lukkes
  }
  listeners.forEach((fn) => fn());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, () => current);
}

// ─── Tema ────────────────────────────────────────────────────────────────
const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function subscribeSystem(fn: () => void) {
  darkQuery?.addEventListener('change', fn);
  return () => darkQuery?.removeEventListener('change', fn);
}

/** Det tema, der faktisk vises ("system" slået op i styresystemet) */
export function useResolvedTheme(): 'light' | 'dark' {
  const { theme } = usePrefs();
  const systemDark = useSyncExternalStore(subscribeSystem, () => darkQuery?.matches ?? false);
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
}

/** Sætter data-theme på <html>, så CSS'en skifter farver. Bruges én gang i App. */
export function useApplyTheme() {
  const resolved = useResolvedTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0f1415' : '#0f766e');
  }, [resolved]);
}
