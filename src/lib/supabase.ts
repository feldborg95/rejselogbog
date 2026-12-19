import { createClient } from '@supabase/supabase-js';
import { startWaking } from './dbStatus';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False hvis miljøvariablerne mangler – appen viser så en opsætningsvejledning */
export const isConfigured = Boolean(url && key);

/** Svar, der betyder "databasen er midlertidigt utilgængelig" – fx mens et Supabase-projekt vågner */
const TRANSIENT = new Set([502, 503, 504, 520, 521, 522, 523, 524, 540, 544]);
/** Ventetid før hvert nyt forsøg: i alt ca. 20 sekunder, så en database, der vågner, kan nå at svare */
export const RETRY_DELAYS = [1000, 2500, 5000, 10000];

/** Læsninger, der er sikre at gentage: GET/HEAD og den skrivebeskyttede funktion til delte rejser */
function isSafeToRetry(method: string, url: string): boolean {
  return method === 'GET' || method === 'HEAD' || /\/rest\/v1\/rpc\/get_shared_trip\b/.test(url);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Ved et kort net-udfald (fx i et tog) eller når databasen er ved at vågne, prøves læsninger
 * igen et par gange med stigende pauser, før der vises en fejl. Ændringer gentages ikke.
 */
export async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const retries = isSafeToRetry(method, url) ? RETRY_DELAYS.length : 0;
  let stopWaking: (() => void) | null = null;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(input, init);
        if (!TRANSIENT.has(res.status) || attempt >= retries) return res;
        // Databasen svarer ikke endnu – vis "vågner" og prøv igen
        stopWaking ??= startWaking();
      } catch (err) {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (attempt >= retries || offline || (err as Error)?.name === 'AbortError') throw err;
      }
      await sleep(RETRY_DELAYS[attempt]);
    }
  } finally {
    stopWaking?.();
  }
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: fetchWithRetry },
  // Vores egen fetchWithRetry står for nye forsøg – ellers ganges ventetiden op med bibliotekets
  db: { retry: false },
});
