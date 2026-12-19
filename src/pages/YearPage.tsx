import { useEffect, useMemo, useState } from 'react';
import LoadError from '../components/LoadError';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clapperboard, Download, Share2, Sparkles } from 'lucide-react';
import WorldMap from '../components/WorldMap';
import StarRating from '../components/StarRating';
import { PageSkeleton } from '../components/Skeleton';
import { errorMessage, listPlaces, listTrips } from '../lib/api';
import { useAccount } from '../lib/account';
import { countryName } from '../lib/countries';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { formatKm, tagLabel } from '../lib/travel';
import { availableYears, buildYearReview } from '../lib/yearReview';
import { drawYearCard } from '../lib/yearCard';
import { downloadBlob } from '../lib/myData';
import { toast } from '../lib/toast';
import type { PlaceSummary, Trip } from '../lib/types';
import { locale, t } from '../i18n';

// Korte månedsnavne på det valgte sprog
const MONTHS = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale(), { month: 'short' }).format(new Date(2024, i, 15)).replace('.', ''));

export default function YearPage() {
  const params = useParams();
  const navigate = useNavigate();
  const { settings, profile } = useAccount();
  const [places, setPlaces] = useState<PlaceSummary[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  useEffect(() => {
    Promise.all([listPlaces(), listTrips()])
      .then(([p, t]) => {
        setPlaces(p);
        setTrips(t);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const years = useMemo(() => availableYears(places ?? []), [places]);
  const year = params.year ? Number(params.year) : (years[0] ?? new Date().getFullYear());
  const home = profile?.home_country_code ?? null;
  const skipHome = !settings.countHomeCountry && home ? home : null;
  const review = useMemo(() => buildYearReview(year, places ?? [], trips, skipHome), [year, places, trips, skipHome]);
  const tripRefs = useMemo(() => trips.map((t) => ({ id: t.id, name: t.name })), [trips]);

  if (error) return <div className="page"><LoadError message={error} /></div>;
  if (!places) return <PageSkeleton />;

  const idx = years.indexOf(year);
  const older = idx >= 0 ? years[idx + 1] : years.find((y) => y < year);
  const newer = idx > 0 ? years[idx - 1] : [...years].reverse().find((y) => y > year);
  const maxMonth = Math.max(1, ...review.months);

  async function makeCard(share: boolean) {
    setMaking(true);
    try {
      const blob = await drawYearCard(review, { name: profile?.display_name ?? '', avatar: settings.avatar });
      const file = new File([blob], `mit-rejsear-${year}.png`, { type: 'image/png' });
      // På mobilen: brug telefonens del-menu, hvis den findes
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t("Mit rejseår {0}", { 0: year }) });
      } else {
        downloadBlob(blob, file.name);
        toast(t("Billedet er gemt"));
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') toast(t("Billedet kunne ikke laves: {0}", { 0: errorMessage(err) }), 'error');
    } finally {
      setMaking(false);
    }
  }

  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="year-page">
      <header className="year-hero">
        <div className="year-hero__inner">
          <span className="year-hero__kicker">
            <Sparkles size={18} aria-hidden="true" /> {profile?.display_name ? t("{0}s rejseår", { 0: profile.display_name }) : t("Dit rejseår")}
          </span>
          <div className="year-hero__title">
            <button
              className="year-hero__nav"
              disabled={!older}
              onClick={() => older && navigate(`/rejsear/${older}`)}
              aria-label={t("Forrige år")}
            >
              <ChevronLeft size={28} />
            </button>
            <h1>{year}</h1>
            <button
              className="year-hero__nav"
              disabled={!newer}
              onClick={() => newer && navigate(`/rejsear/${newer}`)}
              aria-label={t("Næste år")}
            >
              <ChevronRight size={28} />
            </button>
          </div>
          {years.length > 1 && (
            <nav className="year-chips" aria-label={t("Vælg år")}>
              {years.map((y) => (
                <Link key={y} to={`/rejsear/${y}`} className={y === year ? 'on' : ''}>
                  {y}
                </Link>
              ))}
            </nav>
          )}
          {review.places.length > 0 && (
            <div className="year-hero__actions">
              <Link to={`/rejsear/${year}/film`} className="btn btn--light">
                <Clapperboard size={16} aria-hidden="true" /> {t('Se årets film')}
              </Link>
              <button className="btn btn--light" onClick={() => makeCard(false)} disabled={making}>
                <Download size={16} aria-hidden="true" /> {making ? t("Laver billede…") : t("Gem som billede")}
              </button>
              {canShare && (
                <button className="btn btn--light" onClick={() => makeCard(true)} disabled={making}>
                  <Share2 size={16} aria-hidden="true" /> {t("Del")}
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="page page--medium year-body">
        {review.places.length === 0 ? (
          <div className="card empty">
            <p className="empty__icon">🧳</p>
            <p>
              <strong>{t("Ingen rejser registreret i")} {year}</strong>
            </p>
            <p className="muted small">
              {t("Rejseåret bygges ud fra steder med datoer.")} <Link to="/">{t("Tilføj et sted")}</Link> {t("eller")}{' '}
              <Link to="/importer">{t("importér billeder")}</Link>.
            </p>
          </div>
        ) : (
          <>
            <div className="year-stats">
              {(
                [
                  [review.countries.length, t(review.countries.length === 1 ? 'land' : 'lande')],
                  [review.places.length, t(review.places.length === 1 ? 'sted' : 'steder')],
                  [Math.round(review.km).toLocaleString(locale()), t('km rejst')],
                  [review.nights, t(review.nights === 1 ? 'nat ude' : 'nætter ude')],
                  [review.photos, t(review.photos === 1 ? 'billede' : 'billeder')],
                ] as [string | number, string][]
              ).map(([v, l]) => (
                <div key={l} className="year-stat">
                  <strong>{v}</strong>
                  <span>{l}</span>
                </div>
              ))}
            </div>

            <section className="card year-section">
              <h2>{review.newCountries.length ? t("Nye lande i år") : t("Lande i år")}</h2>
              <div className="year-flags">
                {(review.newCountries.length ? review.newCountries : review.countries).map((c) => (
                  <span key={c} className="year-flag" title={countryName(c)}>
                    <span className="year-flag__emoji">{flagEmoji(c)}</span>
                    <span className="small">{countryName(c)}</span>
                  </span>
                ))}
              </div>
              {review.newCountries.length > 0 && review.countries.length > review.newCountries.length && (
                <p className="muted small">
                  {t("Plus gensyn med")}{' '}
                  {review.countries
                    .filter((c) => !review.newCountries.includes(c))
                    .map((c) => `${flagEmoji(c)} ${countryName(c)}`)
                    .join(', ')}
                  .
                </p>
              )}
              {review.continents.length > 0 && (
                <p className="muted small">
                  {plural(review.continents.length, 'verdensdel', 'verdensdele')}: {review.continents.map((c) => t(c)).join(', ')}
                </p>
              )}
            </section>

            <div className="year-map">
              <WorldMap key={year} places={review.places} countryPlaces={review.places} trips={tripRefs} />
            </div>

            <section className="card year-section">
              <h2>{t("Måned for måned")}</h2>
              <div className="year-months">
                {review.months.map((n, i) => (
                  <div key={i} className="year-month" title={`${MONTHS[i]}: ${plural(n, 'sted', 'steder')}`}>
                    <div className="year-month__bar">
                      <div style={{ height: `${(n / maxMonth) * 100}%` }} className={n ? '' : 'empty'} />
                    </div>
                    <span className="small muted">{MONTHS[i]}</span>
                  </div>
                ))}
              </div>
            </section>

            <div className="stat-grid">
              {review.favourite && (
                <Link to={`/sted/${review.favourite.id}`} className="card stat-card year-favourite">
                  {review.favourite.cover_url && <img crossOrigin="anonymous" src={review.favourite.cover_url} alt="" />}
                  <span className="stat-card__label">{t("Årets højdepunkt")}</span>
                  <strong>
                    {flagEmoji(review.favourite.country_code)} {review.favourite.name}
                  </strong>
                  <StarRating value={review.favourite.rating} size="small" />
                </Link>
              )}
              {review.longest && (
                <Link to={review.longest.link} className="card stat-card">
                  <span className="stat-card__label">{t("Længste tur")}</span>
                  <strong>{review.longest.name}</strong>
                  <span className="muted small">{plural(review.longest.days, 'dag', 'dage')}</span>
                </Link>
              )}
              {review.topCountry && (
                <div className="card stat-card">
                  <span className="stat-card__label">{t("Mest besøgte land")}</span>
                  <strong>
                    {flagEmoji(review.topCountry.code)} {countryName(review.topCountry.code)}
                  </strong>
                  <span className="muted small">{plural(review.topCountry.count, 'sted', 'steder')}</span>
                </div>
              )}
            </div>

            {review.trips.length > 0 && (
              <section className="card year-section">
                <h2>{t("Årets rejser")}</h2>
                <ul className="rank">
                  {review.trips.map((t) => (
                    <li key={t.id}>
                      <Link to={`/rejser/${t.id}`}>🧳 {t.name}</Link>
                      <span className="muted small">
                        {[plural(t.stops, 'stop', 'stop'), t.days ? plural(t.days, 'dag', 'dage') : '', t.km ? formatKm(t.km) : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="card year-section">
              <h2>{t("Alle steder i")} {year}</h2>
              <div className="year-places">
                {review.places.map((p) => (
                  <Link key={p.id} to={`/sted/${p.id}`} className="year-place">
                    <div className="year-place__img">
                      {p.cover_url ? <img crossOrigin="anonymous" src={p.cover_url} alt="" loading="lazy" /> : <span>{flagEmoji(p.country_code)}</span>}
                    </div>
                    <strong>{p.name}</strong>
                    <span className="muted small">{formatPeriod(p.visited_from, p.visited_to)}</span>
                  </Link>
                ))}
              </div>
            </section>

            {review.topTags.length > 0 && (
              <section className="card year-section">
                <h2>{t("Din rejsestil i")} {year}</h2>
                <div className="chips">
                  {review.topTags.map(([t, n]) => (
                    <span key={t} className="chip chip--static">
                      {tagLabel(t)} · {n}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
