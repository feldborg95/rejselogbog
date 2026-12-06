import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { locale, t } from '../i18n';
import { formatMonth } from '../lib/format';
import { computeBadges, markSeen, newlyAchieved, type Badge } from '../lib/badges';
import { useAccount } from '../lib/account';
import { useUser } from '../lib/auth';
import type { PlaceSummary, Trip } from '../lib/types';

/** Milepæle beregnet ud fra stederne – respekterer "tæl hjemland med" */
export function useBadges(places: PlaceSummary[] | null, trips: Pick<Trip, 'id'>[]): Badge[] {
  const { settings, profile } = useAccount();
  const skipHome = !settings.countHomeCountry && profile?.home_country_code ? profile.home_country_code : null;
  return useMemo(() => (places ? computeBadges(places, trips, skipHome) : []), [places, trips, skipHome]);
}

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  // Opnåede først (nyeste øverst), derefter dem, du er tættest på
  const sorted = [...badges].sort((a, b) =>
    a.achieved !== b.achieved ? Number(b.achieved) - Number(a.achieved) : a.achieved ? (b.achievedOn ?? '').localeCompare(a.achievedOn ?? '') : b.current / b.target - a.current / a.target,
  );
  return (
    <ul className="badge-grid">
      {sorted.map((b) => (
        <li key={b.id} className={`badge${b.achieved ? ' badge--on' : ''}`}>
          <span className="badge__icon" aria-hidden="true">
            {b.icon}
          </span>
          <span className="badge__text">
            <strong>{b.title}</strong>
            <span className="small">{b.description}</span>
            {b.achieved ? (
              <span className="badge__when small">{b.achievedOn ? t('Opnået {0}', { 0: formatMonth(b.achievedOn) }) : t('Opnået')}</span>
            ) : (
              <span className="badge__progress">
                <span className="sr-only">{t('{0} af {1}', { 0: b.current.toLocaleString(locale()), 1: b.target.toLocaleString(locale()) })}</span>
                <span className="badge__bar" aria-hidden="true">
                  <span style={{ width: `${(b.current / b.target) * 100}%` }} />
                </span>
                <span className="small" aria-hidden="true">
                  {b.current.toLocaleString(locale())}/{b.target.toLocaleString(locale())}
                </span>
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Viser en lille fejring, når nye milepæle er låst op */
export function BadgeCelebration({ badges }: { badges: Badge[] }) {
  const user = useUser();
  const [fresh, setFresh] = useState<Badge[]>([]);

  useEffect(() => {
    if (badges.length) setFresh(newlyAchieved(user.id, badges));
  }, [badges, user.id]);

  const close = useCallback(() => {
    markSeen(user.id, fresh);
    setFresh([]);
  }, [user.id, fresh]);

  if (!fresh.length) return null;
  return (
    <Modal title={fresh.length === 1 ? t('Ny milepæl!') : t('{0} nye milepæle!', { 0: fresh.length })} onClose={close}>
      <div className="celebrate">
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s` }} />
          ))}
        </div>
        {fresh.map((b) => (
          <div key={b.id} className="celebrate__badge">
            <span className="celebrate__icon" aria-hidden="true">
              {b.icon}
            </span>
            <strong>{b.title}</strong>
            <span className="muted">{b.description}</span>
          </div>
        ))}
        <button className="btn btn--primary" onClick={close} autoFocus>
          {t('Fedt!')}
        </button>
      </div>
    </Modal>
  );
}
