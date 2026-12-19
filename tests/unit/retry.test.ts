import { afterEach, describe, expect, it, vi } from 'vitest';
import { RETRY_DELAYS, fetchWithRetry } from '../../src/lib/supabase';
import { isDatabaseUnavailable } from '../../src/lib/api';

const res = (status: number) => new Response('{}', { status });

describe('fetchWithRetry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('prøver læsninger igen, mens databasen vågner', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(544)).mockResolvedValueOnce(res(200));
    vi.stubGlobal('fetch', fetch);
    const p = fetchWithRetry('https://x.supabase.co/rest/v1/places');
    await vi.runAllTimersAsync();
    expect((await p).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('giver op efter alle forsøg og returnerer det sidste svar', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue(res(504));
    vi.stubGlobal('fetch', fetch);
    const p = fetchWithRetry('https://x.supabase.co/rest/v1/places');
    await vi.runAllTimersAsync();
    expect((await p).status).toBe(504);
    expect(fetch).toHaveBeenCalledTimes(RETRY_DELAYS.length + 1);
  });

  it('gentager aldrig ændringer', async () => {
    const fetch = vi.fn().mockResolvedValue(res(503));
    vi.stubGlobal('fetch', fetch);
    expect((await fetchWithRetry('https://x.supabase.co/rest/v1/places', { method: 'POST', body: '{}' })).status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gentager den skrivebeskyttede funktion til delte rejser', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200));
    vi.stubGlobal('fetch', fetch);
    const p = fetchWithRetry('https://x.supabase.co/rest/v1/rpc/get_shared_trip', { method: 'POST', body: '{}' });
    await vi.runAllTimersAsync();
    expect((await p).status).toBe(200);
  });

  it('almindelige fejl (fx 404) gentages ikke', async () => {
    const fetch = vi.fn().mockResolvedValue(res(404));
    vi.stubGlobal('fetch', fetch);
    expect((await fetchWithRetry('https://x.supabase.co/rest/v1/places')).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('isDatabaseUnavailable', () => {
  it('genkender timeout og pause – men ikke andre fejl', () => {
    expect(isDatabaseUnavailable({ message: 'The connection to the database timed out' })).toBe(true);
    expect(isDatabaseUnavailable({ code: 'PGRST003', message: 'x' })).toBe(true);
    expect(isDatabaseUnavailable({ status: 544, message: 'x' })).toBe(true);
    expect(isDatabaseUnavailable({ code: '42501', message: 'permission denied' })).toBe(false);
    expect(isDatabaseUnavailable(null)).toBe(false);
  });
});
