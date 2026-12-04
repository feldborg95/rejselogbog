import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { loadAccount, useAccount } from '../lib/account';
import { useUser } from '../lib/auth';
import ErrorBoundary from './ErrorBoundary';
import { setPrefs, useResolvedTheme } from '../lib/prefs';

export const APP_NAME = 'Rejselogbog';

const NAV = [
  { to: '/', label: 'Kort', icon: '🗺️', end: true },
  { to: '/rejser', label: 'Rejser', icon: '🧳' },
  { to: '/tidslinje', label: 'Tidslinje', icon: '📖' },
  { to: '/statistik', label: 'Statistik', icon: '📊' },
  { to: '/profil', label: 'Profil', icon: '👤' },
];

export default function Layout() {
  const { pathname } = useLocation();
  const theme = useResolvedTheme();
  const user = useUser();
  const { settings } = useAccount();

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
              <span className="topnav__icon" aria-hidden="true">
                {n.to === '/profil' ? settings.avatar : n.icon}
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
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </header>
      <main className="main">
        {/* key: fejlsiden nulstilles, når man navigerer videre */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
