import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Skrifttypen ligger i appen selv (ikke hos Google Fonts) – ingen opslag hos tredjepart
import '@fontsource-variable/inter';
import './styles.css';
import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
import flagFont from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { startServiceWorker } from './lib/pwa';

// Windows viser ikke flag-emojis (kun "DK", "US" …). Der hentes en lille flag-skrifttype fra appen selv.
polyfillCountryFlagEmojis('Twemoji Country Flags', flagFont);
startServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
