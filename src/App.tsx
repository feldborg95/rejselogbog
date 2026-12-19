import { lazy, Suspense, useState } from 'react';
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';

// Hver side hentes først, når den åbnes – så den første visning loader hurtigt.
// (Login-siden henter fx hverken kortet eller statistikken.)
const MapPage = lazy(() => import('./pages/MapPage'));
const PlacePage = lazy(() => import('./pages/PlacePage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const NewPasswordPage = lazy(() => import('./pages/NewPasswordPage'));
const TripsPage = lazy(() => import('./pages/TripsPage'));
const TripPage = lazy(() => import('./pages/TripPage'));
const TimelinePage = lazy(() => import('./pages/TimelinePage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const ImportPage = lazy(() => import('./pages/ImportPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const YearPage = lazy(() => import('./pages/YearPage'));
const FilmPage = lazy(() => import('./pages/FilmPage'));
const SharedTripPage = lazy(() => import('./pages/SharedTripPage'));
import { AuthProvider, useAuth } from './lib/auth';
import { isConfigured } from './lib/supabase';
import { useApplyTheme } from './lib/prefs';
import { t } from './i18n';

function Routing() {
  const { session, loading, recovering } = useAuth();
  const location = useLocation();

  // Delte rejser kan ses af alle med linket – logget ind eller ej
  if (location.pathname.startsWith('/delt/')) {
    return (
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="delt/:token" element={<SharedTripPage />} />
          <Route path="delt/:token/film" element={<FilmPage />} />
        </Routes>
      </Suspense>
    );
  }

  if (loading) return <Splash />;
  if (recovering) {
    return (
      <Suspense fallback={<Splash />}>
        <NewPasswordPage />
      </Suspense>
    );
  }
  if (!session) {
    return (
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="privatliv" element={<PrivacyPage />} />
          <Route path="*" element={<AuthPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MapPage />} />
        <Route path="sted/:id" element={<PlacePage />} />
        <Route path="rejser" element={<TripsPage />} />
        <Route path="rejser/:id" element={<TripPage />} />
        <Route path="rejser/:id/film" element={<FilmPage />} />
        <Route path="tidslinje" element={<TimelinePage />} />
        <Route path="statistik" element={<StatsPage />} />
        <Route path="rejsear" element={<YearPage />} />
        <Route path="rejsear/:year" element={<YearPage />} />
        <Route path="rejsear/:year/film" element={<FilmPage />} />
        <Route path="importer" element={<ImportPage />} />
        <Route path="privatliv" element={<PrivacyPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="profil/indstillinger" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function Splash() {
  return (
    <div className="splash" role="status" aria-label={t("Indlæser")}>
      <img src="/favicon.svg" alt="" width={56} height={56} />
    </div>
  );
}


function SetupNotice() {
  return (
    <div className="page page--narrow">
      <h1>{t("Næsten klar 🛠️")}</h1>
      <p>
        {t("Appen mangler forbindelse til Supabase. Sæt miljøvariablerne")} <code>VITE_SUPABASE_URL</code> {t("og")}{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> {t("– lokalt i en")} <code>.env</code>{t("-fil, eller på Vercel under")}{' '}
        <em>{t("Settings → Environment Variables")}</em> {t("(og redeploy bagefter).")}
      </p>
      <p>{t("Se README.md for hele vejledningen.")}</p>
    </div>
  );
}

/** En "data router", så sideskift kan glide med View Transitions (Link viewTransition). Ruterne ligger stadig i Routing. */
function Router() {
  const [router] = useState(() => createBrowserRouter([{ path: '*', element: <Routing /> }]));
  return <RouterProvider router={router} />;
}

export default function App() {
  useApplyTheme();
  if (!isConfigured) return <SetupNotice />;
  return (
    <AuthProvider>
      <Router />
    </AuthProvider>
  );
}
