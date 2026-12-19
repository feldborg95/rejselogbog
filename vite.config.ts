import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const DAY = 24 * 60 * 60;

/**
 * Sikkerheds-headers fra vercel.json – også i `vite preview`, så browsertestene kører med
 * præcis de samme regler som den rigtige side. Den lokale test-Supabase (http) tillades ekstra.
 */
function previewHeaders(): Record<string, string> {
  const config = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const local = process.env.VITE_SUPABASE_URL ? new URL(process.env.VITE_SUPABASE_URL).origin : '';
  const out: Record<string, string> = {};
  for (const { key, value } of config.headers.find((h) => h.source === '/(.*)')?.headers ?? []) {
    let v = value;
    if (key === 'Content-Security-Policy') {
      v = v.replace(/;\s*upgrade-insecure-requests/, ''); // testserveren kører på http
      if (local) v = v.replace('img-src ', `img-src ${local} `).replace('connect-src ', `connect-src ${local} ${local.replace(/^http/, 'ws')} `);
    }
    out[key] = v;
  }
  return out;
}

export default defineConfig({
  plugins: [
    react(),
    // Gør appen installérbar og lader den vise senest hentede data uden net
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registreres i src/lib/pwa.ts
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Rejselogbog',
        short_name: 'Rejselogbog',
        description: 'Din personlige rejselogbog – verdenskort, pins og billeder fra de steder, du har været.',
        lang: 'da',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f5f1',
        theme_color: '#0f766e',
        categories: ['travel', 'lifestyle', 'photo'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Importér billeder', url: '/importer', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Tidslinje', url: '/tidslinje', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // App-skallen gemmes på enheden. HEIC-konverteren (1,3 MB) hentes kun ved behov.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/heic2any-*.js', '**/inter-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Dine data: altid friske, men senest hentede vises uden net
            urlPattern: ({ url, request }) => request.method === 'GET' && url.pathname.startsWith('/rest/v1/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'rejselogbog-data',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * DAY },
            },
          },
          {
            // Dine billeder (private, signerede links)
            urlPattern: ({ url }) => url.pathname.startsWith('/storage/v1/object/sign/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'rejselogbog-billeder',
              expiration: { maxEntries: 600, maxAgeSeconds: 7 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'tile.openstreetmap.org' || url.hostname.endsWith('.basemaps.cartocdn.com') || url.hostname === 'server.arcgisonline.com',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'kortfliser',
              expiration: { maxEntries: 800, maxAgeSeconds: 30 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname === '/countries.json',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'landegraenser' },
          },
        ],
      },
    }),
  ],
  preview: { headers: previewHeaders() },
  build: {
    // heic2any (~1,3 MB) hentes kun, når nogen uploader et HEIC-billede fra en iPhone
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // Biblioteker i egne filer: de ændrer sig sjældent, så browseren kan
        // genbruge dem fra sin cache, når appen opdateres
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'leaflet', test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/ },
          ],
        },
      },
    },
  },
});
