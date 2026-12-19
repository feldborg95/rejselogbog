import { lazy, Suspense, useEffect, useState } from 'react';
import { PageSkeleton } from './Skeleton';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { loadAccount, useAccount } from '../lib/account';
import { useUser } from '../lib/auth';
import ErrorBoundary from './ErrorBoundary';
import { setPrefs, useResolvedTheme } from '../lib/prefs';
import { BookOpen, ChartColumn, Luggage, Map as MapIcon, Moon, Search, Sun, type LucideIcon } from 'lucide-react';
import Toaster from './Toaster';
import { useOnline } from '../lib/pwa';
import { CloudUpload, WifiOff } from 'lucide-react';
import { syncOutbox, type SyncResult } from '../lib/api';
import { useOutbox } from '../lib/outbox';
import { useDbWaking } from '../lib/dbStatus';
import { toast } from '../lib/toast';
import { plural } from '../lib/format';
import { t } from '../i18n';

export const APP_NAME = 'Rejselogbog';

// Søgevinduet hentes først, når det åbnes
const CommandPalette = lazy(() => import('./CommandPalette'));
const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

const NAV: { to: string; label: string; icon: LucideIcon | null; end?: boolean }[] = [
  { to: '/', label: t("Kort"), icon: MapIcon, end: true },
  { to: '/rejser', label: t("Rejser"), icon: Luggage },
  { to: '/tidslinje', label: t("Tidslinje"), icon: BookOpen },
  { to: '/statistik', label: t("Statistik"), icon: ChartColumn },
  { to: '/profil', label: t("Profil"), icon: null }, // viser brugerens avatar
];

export default function Layout() {
  const { pathname, hash } = useLocation();
  const [searching, setSearching] = useState(false);

  // Ctrl/⌘+K (eller "/" når man ikke skriver) åbner søgningen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '') || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearching((s) => !s);
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Links med #anker (fx /statistik#milepaele) scroller ned, når indholdet er hentet
  useEffect(() => {
    if (!hash) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (el || ++tries > 30) {
        window.clearInterval(timer);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [pathname, hash]);
  const theme = useResolvedTheme();
  const user = useUser();
  const { settings } = useAccount();
  const online = useOnline();

  const outbox = useOutbox();
  const dbWaking = useDbWaking();

  // Send ændringer lavet uden net: ved start, når nettet kommer tilbage, og jævnligt
  useEffect(() => {
    const sync = () => void syncOutbox();
    sync();
    window.addEventListener('online', sync);
    const timer = window.setInterval(sync, 20_000);
    const onSynced = (e: Event) => {
      const r = (e as CustomEvent<SyncResult>).detail;
      if (r.failed.length) toast(t('Nogle ændringer kunne ikke gemmes: {0}', { 0: r.failed[0] }), 'error');
      else if (r.sent) toast(t('Alt, du lavede uden net, er nu gemt ✓'));
    };
    window.addEventListener('rejselogbog:synced', onSynced);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('rejselogbog:synced', onSynced);
      window.clearInterval(timer);
    };
  }, [user.id]);

  // Hent profil og indstillinger én gang efter login
  useEffect(() => {
    loadAccount(user.id).catch(() => undefined); // standardindstillinger bruges, hvis det fejler
  }, [user.id]);
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand" viewTransition>
          <img src="/favicon.svg" alt="" width={26} height={26} />
          <span>{APP_NAME}</span>
        </NavLink>
        {/* På mobil bliver menuen til en fast bundmenu (se .topnav i styles.css) */}
        <nav className="topnav">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} viewTransition>
              <span className={`topnav__icon${n.icon ? '' : ' topnav__icon--avatar'}`} aria-hidden="true">
                {n.icon ? <n.icon size={20} strokeWidth={2} /> : settings.avatar}
              </span>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="search-trigger" onClick={() => setSearching(true)} aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}>
          <Search size={17} aria-hidden="true" />
          {/* Navnet ("Søg i alt") indeholder den synlige tekst ("Søg"), så talestyring virker */}
          <span className="search-trigger__label">
            {t('Søg')}
            <span className="sr-only">{t(' i alt')}</span>
          </span>
          <kbd className="search-trigger__kbd" aria-hidden="true">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>
        <button
          className="icon-btn theme-toggle"
          onClick={() => setPrefs({ theme: theme === 'dark' ? 'light' : 'dark' })}
          aria-label={theme === 'dark' ? t("Skift til lys tilstand") : t("Skift til mørk tilstand")}
          title={theme === 'dark' ? t("Lys tilstand") : t("Mørk tilstand")}
        >
          {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </header>
      {!online && (
        <div className="offline-banner" role="status">
          <WifiOff size={16} aria-hidden="true" />
          <span>
            {t('Du er offline. Du kan stadig tilføje steder, billeder og dagbog – det gemmes på enheden og sendes, når du er online igen.')}
            {outbox.pending > 0 && <strong> {t('{0} venter.', { 0: plural(outbox.pending, 'ændring', 'ændringer') })}</strong>}
          </span>
        </div>
      )}
      {online && dbWaking && (
        <div className="offline-banner offline-banner--waking" role="status">
          <span className="waking-dot" aria-hidden="true" />
          <span>{t('Databasen vågner op – et øjeblik…')}</span>
        </div>
      )}
      {online && outbox.pending > 0 && (
        <div className="offline-banner offline-banner--sync" role="status">
          <CloudUpload size={16} aria-hidden="true" />
          <span>
            {outbox.syncing
              ? t('Gemmer {0}…', { 0: plural(outbox.pending, 'ændring', 'ændringer') })
              : t('{0} venter på at blive gemt.', { 0: plural(outbox.pending, 'ændring', 'ændringer') })}
          </span>
          {!outbox.syncing && (
            <button className="link" onClick={() => void syncOutbox()}>
              {t('Prøv nu')}
            </button>
          )}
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
      {searching && (
        <Suspense fallback={null}>
          <CommandPalette onClose={() => setSearching(false)} />
        </Suspense>
      )}
    </div>
  );
}
