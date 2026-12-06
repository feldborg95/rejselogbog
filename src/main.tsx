import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Skrifttypen ligger i appen selv (ikke hos Google Fonts) – ingen opslag hos tredjepart
import '@fontsource-variable/inter';
import './styles.css';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { startServiceWorker } from './lib/pwa';

startServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
