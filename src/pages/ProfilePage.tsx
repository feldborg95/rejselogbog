import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Camera, Check, Globe2, Settings, Trash2 } from 'lucide-react';
import { toast } from '../lib/toast';
import { SectionTitle } from '../components/Title';
import Modal from '../components/Modal';
import Avatar from '../components/Avatar';
import { errorMessage, listPlaces, listPlacesWithPhotos, listTrips, photoUrl } from '../lib/api';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatMonth, nights, plural } from '../lib/format';
import { countryName } from '../lib/countries';
import { CONTINENT_EMOJI, continentProgress, type ContinentProgress } from '../lib/continents';
import { saveSettings, useAccount } from '../lib/account';
import type { PlaceSummary, PlaceWithPhotos, Trip } from '../lib/types';
import { locale, t } from '../i18n';
import { useBadges } from '../components/Badges';

export default function ProfilePage() {
  const { profile, settings } = useAccount();
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [allPlaces, setAllPlaces] = useState<PlaceSummary[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [picking, setPicking] = useState(false);
  const badges = useBadges(allPlaces, trips);

  useEffect(() => {
    Promise.all([listPlaces(), listTrips()])
      .then(([pl, tr]) => {
        setAllPlaces(pl);
        setTrips(tr);
        setPlaces(pl.filter((x) => x.status === 'visited')); // ønskelisten tæller ikke med
      })
      .catch(() => setPlaces([]));
  }, []);

  const homeCode = profile?.home_country_code ?? null;
  const skipHome = !settings.countHomeCountry && homeCode ? homeCode : null;
  const stats = useMemo(() => {
    const byCountry = new Map<string, { name: string; code: string | null; count: number }>();
    for (const p of places) {
      const key = p.country_code ?? p.country ?? '?';
      const entry = byCountry.get(key) ?? { name: p.country ?? t('Ukendt land'), code: p.country_code, count: 0 };
      entry.count++;
      byCountry.set(key, entry);
    }
    const countries = [...byCountry.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, locale()));
    const dated = places.map((p) => p.visited_from).filter((d): d is string => Boolean(d)).sort();
    const codes = countries.map((c) => c.code).filter((c): c is string => Boolean(c) && c !== skipHome);
    return {
      countries,
      countryCount: countries.filter((c) => c.code !== skipHome || !c.code).length,
      continents: continentProgress(codes),
      photos: places.reduce((n, p) => n + p.photo_count, 0),
      nights: places.reduce((n, p) => n + (nights(p.visited_from, p.visited_to) ?? 0), 0),
      firstTrip: dated[0] ?? null,
    };
  }, [places, skipHome]);

  // Nyeste milepæle først
  const achieved = badges.filter((b) => b.achieved);
  const latest = [...achieved].sort((a, b) => (b.achievedOn ?? '').localeCompare(a.achievedOn ?? '')).slice(0, 3);

  // Forsidebillede: dit eget valg – ellers billedet fra dit seneste sted
  const fallbackCover = places.find((p) => p.cover_url)?.cover_url ?? null;
  const cover = useCoverUrl(settings.coverPhoto ?? null) ?? fallbackCover;

  return (
    <div className="page page--narrow profile">
      <header className="profile-cover">
        <div className={`profile-cover__image${cover ? '' : ' profile-cover__image--empty'}`}>
          {cover && <img src={cover} alt="" crossOrigin="anonymous" draggable={false} />}
          <div className="profile-cover__actions">
            <button type="button" className="glass-btn" onClick={() => setPicking(true)}>
              <Camera size={16} aria-hidden="true" /> <span>{t('Skift forsidebillede')}</span>
            </button>
            <Link to="/profil/indstillinger" className="glass-btn">
              <Settings size={16} aria-hidden="true" /> <span>{t('Indstillinger')}</span>
            </Link>
          </div>
        </div>
        <div className="profile-cover__body">
          <span className="profile-hero__avatar" aria-hidden="true">
            <Avatar />
          </span>
          <div className="profile-cover__name">
            <h1>
              {t('Hej')}
              {profile?.display_name ? `, ${profile.display_name}` : ''} 👋
            </h1>
            <p className="muted">
              {homeCode && (
                <>
                  {flagEmoji(homeCode)} {t('Fra')} {countryName(homeCode)}
                </>
              )}
              {homeCode && stats.firstTrip && ' · '}
              {stats.firstTrip && t('Rejsende siden {0}', { 0: stats.firstTrip.slice(0, 4) })}
            </p>
          </div>
        </div>
        <div className="profile-cover__stats">
          <div>
            <strong>{stats.countryCount}</strong>
            <span>{stats.countryCount === 1 ? t('land') : t('lande')}</span>
          </div>
          <div>
            <strong>{places.length}</strong>
            <span>{places.length === 1 ? t('sted') : t('steder')}</span>
          </div>
          <div>
            <strong>{stats.photos}</strong>
            <span>{stats.photos === 1 ? t('billede') : t('billeder')}</span>
          </div>
          <div>
            <strong>{stats.nights}</strong>
            <span>
              {stats.nights === 1 ? t('nat') : t('nætter')} {t('ude')}
            </span>
          </div>
        </div>
      </header>

      {places.length === 0 && (
        <p className="card muted">
          {t('Du har ikke tilføjet nogen steder endnu.')} <Link to="/">{t('Gå til kortet')}</Link> {t('og sæt din første pin.')}
        </p>
      )}

      {places.length > 0 && (
        <section className="card">
          <SectionTitle icon={Globe2}>{t('Verdensdele')}</SectionTitle>
          <ul className="continent-rings">
            {stats.continents.map((c) => (
              <ContinentRing key={c.continent} progress={c} />
            ))}
          </ul>
        </section>
      )}

      {badges.length > 0 && (
        <section className="card">
          <SectionTitle icon={Award}>
            {t('Nyeste milepæle')}{' '}
            <span className="muted small">({t('{0} af {1}', { 0: achieved.length, 1: badges.length })})</span>
          </SectionTitle>
          {latest.length > 0 ? (
            <ul className="latest-badges">
              {latest.map((b) => (
                <li key={b.id}>
                  <span className="latest-badges__icon" aria-hidden="true">
                    {b.icon}
                  </span>
                  <span>
                    <strong>{b.title}</strong>
                    <span className="muted small block">
                      {b.achievedOn ? t('Opnået {0}', { 0: formatMonth(b.achievedOn) }) : b.description}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{t('Din første milepæl venter. Sæt en pin på kortet for at komme i gang.')}</p>
          )}
          <Link to="/statistik#milepaele" className="badges-link">
            {t('Se alle milepæle')} →
          </Link>
        </section>
      )}

      {stats.countries.length > 0 && (
        <section className="card">
          <h2>{t('Lande du har besøgt')}</h2>
          <ul className="country-list">
            {stats.countries.map((c) => (
              <li key={c.code ?? c.name}>
                <span className="country-list__flag">{flagEmoji(c.code)}</span>
                <span>
                  {c.name}
                  {c.code && c.code === homeCode && (
                    <span className="tag">{settings.countHomeCountry ? t('Hjemland') : t('Hjemland · tælles ikke')}</span>
                  )}
                </span>
                <span className="muted small">{plural(c.count, 'sted', 'steder')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {picking && <CoverPicker onClose={() => setPicking(false)} />}
    </div>
  );
}

/** Link i fuld størrelse til det valgte forsidebillede */
function useCoverUrl(path: string | null): string | null {
  const [url, setUrl] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    photoUrl(path)
      .then((u) => alive && setUrl({ path, url: u }))
      .catch(() => alive && setUrl({ path, url: null }));
    return () => {
      alive = false;
    };
  }, [path]);
  return path && url?.path === path ? url.url : null;
}

function ContinentRing({ progress: { continent, visited, total } }: { progress: ContinentProgress }) {
  const r = 30;
  const length = 2 * Math.PI * r;
  const share = visited / total;
  return (
    <li className={`continent-ring${visited ? ' continent-ring--on' : ''}`}>
      <span className="continent-ring__chart">
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle className="continent-ring__track" cx="36" cy="36" r={r} />
          {visited > 0 && (
            <circle
              className="continent-ring__value"
              cx="36"
              cy="36"
              r={r}
              strokeDasharray={`${Math.max(share * length, 4)} ${length}`}
              transform="rotate(-90 36 36)"
            />
          )}
        </svg>
        <span className="continent-ring__icon" aria-hidden="true">
          {CONTINENT_EMOJI[continent]}
        </span>
      </span>
      <strong>{t(continent)}</strong>
      <span className="muted small">{t('{0} af {1}', { 0: visited, 1: total })}</span>
    </li>
  );
}

/** Vælg et af dine rejsebilleder som forsidebillede */
function CoverPicker({ onClose }: { onClose: () => void }) {
  const user = useUser();
  const { settings } = useAccount();
  const [places, setPlaces] = useState<PlaceWithPhotos[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listPlacesWithPhotos(6)
      .then((list) => setPlaces(list.filter((p) => p.photos.length > 0)))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  async function choose(path: string | null) {
    try {
      await saveSettings(user.id, { coverPhoto: path });
      toast(path ? t('Forsidebilledet er gemt') : t('Forsidebilledet er fjernet'));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title={t('Vælg forsidebillede')} onClose={onClose}>
      <div className="cover-picker">
        {error && <p className="alert alert--error">{error}</p>}
        {!places && !error && <p className="muted">{t('Henter dine billeder…')}</p>}
        {places?.length === 0 && <p className="muted">{t('Læg billeder på dine steder, så kan du vælge et af dem her.')}</p>}
        {places?.map((p) => (
          <section key={p.id}>
            <h3 className="small">{p.name}</h3>
            <div className="cover-picker__grid">
              {p.photos.map((ph) => {
                const on = settings.coverPhoto === ph.path;
                return (
                  <button
                    key={ph.id}
                    type="button"
                    className={on ? 'on' : ''}
                    aria-pressed={on}
                    aria-label={ph.caption ? `${p.name}: ${ph.caption}` : p.name}
                    onClick={() => void choose(ph.path)}
                  >
                    <img src={ph.url} alt="" loading="lazy" crossOrigin="anonymous" />
                    {on && <Check size={18} className="cover-picker__check" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {settings.coverPhoto && (
          <div className="form__actions">
            <button type="button" className="btn" onClick={() => void choose(null)}>
              <Trash2 size={16} aria-hidden="true" /> {t('Brug mit seneste rejsebillede')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
