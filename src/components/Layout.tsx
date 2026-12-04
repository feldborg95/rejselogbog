import { NavLink, Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from './ErrorBoundary';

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
                {n.icon}
              </span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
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
