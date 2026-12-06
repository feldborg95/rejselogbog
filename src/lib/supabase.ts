import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False hvis miljøvariablerne mangler – appen viser så en opsætningsvejledning */
export const isConfigured = Boolean(url && key);

/**
 * Ved et kort net-udfald (fx i et tog) prøves læsninger igen et par gange,
 * før der vises en fejl. Kun GET/HEAD – de ændrer ikke noget, så det er sikkert.
 */
export async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const retries = method === 'GET' || method === 'HEAD' ? 2 : 0;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (attempt >= retries || offline || (err as Error)?.name === 'AbortError') throw err;
      await new Promise((r) => setTimeout(r, attempt === 0 ? 400 : 1200));
    }
  }
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: fetchWithRetry },
});
