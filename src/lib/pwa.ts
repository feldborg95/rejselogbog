// Installérbar app og offline-visning.
import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { URL_STORE } from './storageKeys';
import { clearOutbox } from './outbox';

// ─── Service worker ──────────────────────────────────────────────────────
// Nye versioner hentes i baggrunden og tages i brug ved næste genindlæsning.
export function startServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  registerSW({ immediate: true });
}

/** Navne på de caches, der kan indeholde brugerens data (se vite.config.ts) */
const PRIVATE_CACHES = ['rejselogbog-data', 'rejselogbog-billeder'];

/** Fjern alt brugerspecifikt fra enheden – bruges ved log ud og sletning af konto */
export async function clearOfflineData() {
  try {
    localStorage.removeItem(URL_STORE);
  } catch {
    // ignorer
  }
  if ('caches' in window) await Promise.all(PRIVATE_CACHES.map((c) => caches.delete(c).catch(() => false)));
  // Ændringer, der ikke nåede at blive sendt (inkl. billeder), fjernes også fra enheden
  await clearOutbox();
}

// ─── Online / offline ────────────────────────────────────────────────────
function subscribeOnline(fn: () => void) {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

// ─── Installér-knap ──────────────────────────────────────────────────────
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  // Chrome/Edge/Android: browseren tilbyder installation – vi gemmer tilbuddet til vores egen knap
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

export type InstallState = 'installed' | 'available' | 'ios' | 'unsupported';

function installState(): InstallState {
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone) return 'installed';
  if (deferred) return 'available';
  // iPhone/iPad har ingen installér-knap – man bruger Del → "Føj til hjemmeskærm"
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return 'ios';
  return 'unsupported';
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    installState,
    () => 'unsupported',
  );
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  emit();
  return outcome === 'accepted';
}
