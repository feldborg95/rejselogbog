import { Suspense, useEffect } from 'react';
import { PageSkeleton } from './Skeleton';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { loadAccount, useAccount } from '../lib/account';
import { useUser } from '../lib/auth';
import ErrorBoundary from './ErrorBoundary';
import { setPrefs, useResolvedTheme } from '../lib/prefs';
import { BookOpen, ChartColumn, Luggage, Map as MapIcon, Moon, Sun, type LucideIcon } from 'lucide-react';
import Toaster from './Toaster';
import { useOnline } from '../lib/pwa';
import { WifiOff } from 'lucide-react';

export const APP_NAME = 'Rejselogbog';

const NAV: { to: string; label: string; icon: LucideIcon | null; end?: boolean }[] = [
  { to: '/', label: 'Kort', icon: MapIcon, end: true },
  { to: '/rejser', label: 'Rejser', icon: Luggage },
  { to: '/tidslinje', label: 'Tidslinje', icon: BookOpen },
  { to: '/statistik', label: 'Statistik', icon: ChartColumn },
  { to: '/profil', label: 'Profil', icon: null }, // viser brugerens avatar
];

export default function Layout() {
  const { pathname } = useLocation();
  const theme = useResolvedTheme();
  const user = useUser();
  const { settings } = useAccount();
  const online = useOnline();

  // Hent profil og indstillinger én gang efter login
  useEffect(() => {
    loadAccount(user.id).catch(() => undefined); // standardindstillinger bruges, hvis det fejler
  }, [user.id]);
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/favicon.svg" alt="" width={26} height={26} />
          <span>{APP_NAME}</span>
        </NavLink>
        {/* På mobil bliver menuen til en fast bundmenu (se .topnav i styles.css) */}
        <nav className="topnav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <span className={`topnav__icon${n.icon ? '' : ' topnav__icon--avatar'}`} aria-hidden="true">
                {n.icon ? <n.icon size={20} strokeWidth={2} /> : settings.avatar}
              </span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <button
          className="icon-btn theme-toggle"
          onClick={() => setPrefs({ theme: theme === 'dark' ? 'light' : 'dark' })}
          aria-label={theme === 'dark' ? 'Skift til lys tilstand' : 'Skift til mørk tilstand'}
          title={theme === 'dark' ? 'Lys tilstand' : 'Mørk tilstand'}
        >
          {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </header>
      {!online && (
        <div className="offline-banner" role="status">
          <WifiOff size={16} aria-hidden="true" />
          <span>Du er offline. Du ser dine senest hentede data – ændringer kan ikke gemmes, før du er online igen.</span>
        </div>
      )}
      <main className="main">
        {/* key: fejlsiden nulstilles, når man navigerer videre */}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Toaster />
    </div>
  );
}
