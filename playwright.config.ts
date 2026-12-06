import { execSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

/** Forbindelse til den lokale Supabase – samme logik som i vitest.config.ts */
function localSupabaseEnv(): Record<string, string> {
  if (process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY) {
    return { VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY };
  }
  const out = execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const s = JSON.parse(out.slice(out.indexOf('{'))) as Record<string, string>;
  return { VITE_SUPABASE_URL: s.API_URL, VITE_SUPABASE_ANON_KEY: s.ANON_KEY };
}

const PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'da-DK',
    timezoneId: 'Europe/Copenhagen',
    // Service worker slås kun til i offline-testen (ellers kan den skjule netværkskald for testene)
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Byg appen mod den lokale database og server den som i produktion
    command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    env: localSupabaseEnv(),
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    timeout: 120_000,
  },
});
