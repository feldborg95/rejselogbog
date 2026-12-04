import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import MapPage from './pages/MapPage';
import PlacePage from './pages/PlacePage';
import ProfilePage from './pages/ProfilePage';
import AuthPage from './pages/AuthPage';
import NewPasswordPage from './pages/NewPasswordPage';
import TripsPage from './pages/TripsPage';
import TripPage from './pages/TripPage';
import TimelinePage from './pages/TimelinePage';
import StatsPage from './pages/StatsPage';
import ImportPage from './pages/ImportPage';
import PrivacyPage from './pages/PrivacyPage';
import { AuthProvider, useAuth } from './lib/auth';
import { isConfigured } from './lib/supabase';
import { useApplyTheme } from './lib/prefs';

function Routing() {
  const { session, loading, recovering } = useAuth();

  if (loading) return <div className="splash">🌍</div>;
  if (recovering) return <NewPasswordPage />;
  if (!session) {
    return (
      <Routes>
        <Route path="privatliv" element={<PrivacyPage />} />
        <Route path="*" element={<AuthPage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MapPage />} />
        <Route path="sted/:id" element={<PlacePage />} />
        <Route path="rejser" element={<TripsPage />} />
        <Route path="rejser/:id" element={<TripPage />} />
        <Route path="tidslinje" element={<TimelinePage />} />
        <Route path="statistik" element={<StatsPage />} />
        <Route path="importer" element={<ImportPage />} />
        <Route path="privatliv" element={<PrivacyPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function SetupNotice() {
  return (
    <div className="page page--narrow">
      <h1>Næsten klar 🛠️</h1>
      <p>
        Appen mangler forbindelse til Supabase. Sæt miljøvariablerne <code>VITE_SUPABASE_URL</code> og{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> – lokalt i en <code>.env</code>-fil, eller på Vercel under{' '}
        <em>Settings → Environment Variables</em> (og redeploy bagefter).
      </p>
      <p>Se README.md for hele vejledningen.</p>
    </div>
  );
}

export default function App() {
  useApplyTheme();
  if (!isConfigured) return <SetupNotice />;
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routing />
      </BrowserRouter>
    </AuthProvider>
  );
}
