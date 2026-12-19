import { useEffect, useMemo, useState } from 'react';
import LoadError from '../components/LoadError';
import { ChevronRight, Hourglass, Route, Sparkles, Star, Trophy } from 'lucide-react';
import { Award, CalendarDays, ChartColumn, Compass, Globe, Heart, History, Map as MapIcon, Tags } from 'lucide-react';
import { PageTitle, SectionTitle } from '../components/Title';
import { Link } from 'react-router-dom';
import StarRating from '../components/StarRating';
import { PageSkeleton } from '../components/Skeleton';
import { errorMessage, listPlaces, listTrips } from '../lib/api';
import { CONTINENTS, CONTINENT_EMOJI, WORLD_COUNTRIES, continentOf } from '../lib/continents';
import { countryName } from '../lib/countries';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { chronological, formatKm, onThisDay, routeKm, span, tagLabel } from '../lib/travel';
import type { PlaceSummary, Trip } from '../lib/types';
import { useAccount } from '../lib/account';
import { locale, t } from '../i18n';
import { BadgeCelebration, BadgeGrid, useBadges } from '../components/Badges';
import TravelCalendar from '../components/TravelCalendar';
import WhereNext from '../components/WhereNext';

export default function StatsPage() {
  const [places, setPlaces] = useState<PlaceSummary[] | null>(null);
  const [allPlaces, setAllPlaces] = useState<PlaceSummary[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { settings, profile } = useAccount();
  const home = profile?.home_country_code ?? null;
  // Indstilling: tæl hjemlandet med i landetal, % af verden og verdensdele?
  const skipHome = !settings.countHomeCountry && home ? home : null;

  useEffect(() => {
    Promise.all([listPlaces(), listTrips()])
      .then(([p, t]) => {
        setAllPlaces(p);
        setPlaces(p.filter((x) => x.status === 'visited'));
        setTrips(t);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const s = useMemo(() => {
    const list = places ?? [];
    const codes = [...new Set(list.map((p) => p.country_code).filter((c): c is string => Boolean(c) && c !== skipHome))];
    const continents = new Set(codes.map(continentOf).filter(Boolean));

    // Afstand: gennem alle daterede steder i den rækkefølge, de er besøgt
    const dated = chronological(list.filter((p) => p.visited_from));
    const km = routeKm(dated);

    // Flest besøgte land
    const perCountry = new Map<string, number>();
    for (const p of list) if (p.country_code && p.country_code !== skipHome) perCountry.set(p.country_code, (perCountry.get(p.country_code) ?? 0) + 1);
    const topCountries = [...perCountry.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

    // Længste tur: rejser (fra første til sidste dag) og enkeltsteder uden rejse
    const candidates = [
      ...trips.map((t) => {
        const stops = list.filter((p) => p.trip_id === t.id);
        return { name: t.name, link: `/rejser/${t.id}`, ...span(stops), km: routeKm(chronological(stops)) };
      }),
      ...list.filter((p) => !p.trip_id).map((p) => ({ name: p.name, link: `/sted/${p.id}`, ...span([p]), km: 0 })),
    ].filter((c) => c.days);
    const longest = candidates.sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0] ?? null;
    const farthestTrip = [...candidates].sort((a, b) => b.km - a.km)[0];

    // Yderpunkter
    const by = (f: (a: PlaceSummary, b: PlaceSummary) => number) => [...list].sort(f)[0];
    const extremes = list.length
      ? [
          { label: t("Nordligst"), icon: '⬆️', place: by((a, b) => b.lat - a.lat) },
          { label: t("Sydligst"), icon: '⬇️', place: by((a, b) => a.lat - b.lat) },
          { label: t("Østligst"), icon: '➡️', place: by((a, b) => b.lng - a.lng) },
          { label: t("Vestligst"), icon: '⬅️', place: by((a, b) => a.lng - b.lng) },
        ]
      : [];

    // Pr. år
    const perYear = new Map<string, { places: number; countries: Set<string> }>();
    for (const p of list) {
      if (!p.visited_from) continue;
      const y = p.visited_from.slice(0, 4);
      const e = perYear.get(y) ?? { places: 0, countries: new Set<string>() };
      e.places++;
      if (p.country_code) e.countries.add(p.country_code);
      perYear.set(y, e);
    }
    const years = [...perYear.entries()].sort(([a], [b]) => a.localeCompare(b));
    const maxYear = Math.max(1, ...years.map(([, e]) => e.places));

    // Mærker og stjerner
    const tagCount = new Map<string, number>();
    for (const p of list) for (const t of p.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    const topTags = [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const rated = list.filter((p) => p.rating);
    const avgRating = rated.length ? rated.reduce((n, p) => n + (p.rating ?? 0), 0) / rated.length : null;
    const favourites = [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 5);

    return {
      count: list.length,
      countries: codes.length,
      continents,
      km,
      topCountries,
      longest,
      farthestTrip: farthestTrip && farthestTrip.km > 0 ? farthestTrip : null,
      extremes,
      years,
      maxYear,
      topTags,
      avgRating,
      favourites,
      memories: onThisDay(list, new Date(), 7),
      photos: list.reduce((n, p) => n + p.photo_count, 0),
    };
  }, [places, trips, skipHome]);

  const badges = useBadges(allPlaces, trips);

  if (error) return <div className="page"><LoadError message={error} /></div>;
  if (!places) return <PageSkeleton />;

  if (places.length === 0) {
    return (
      <div className="page page--medium">
        <PageTitle icon={ChartColumn}>{t("Statistik")}</PageTitle>
        <div className="card empty">
          <p className="empty__icon">📊</p>
          <p className="muted">
            {t("Statistikken kommer, når du har tilføjet steder, du har besøgt.")} <Link to="/">{t("Gå til kortet")}</Link>
          </p>
        </div>
      </div>
    );
  }

  const pct = Math.min(100, Math.round((s.countries / WORLD_COUNTRIES) * 1000) / 10);
  const visitedContinents = CONTINENTS.filter((c) => s.continents.has(c)).length;

  return (
    <div className="page page--medium">
      <PageTitle icon={ChartColumn}>{t("Statistik")}</PageTitle>
      <p className="muted">
        {t("Tal på dine eventyr.")}
        {skipHome && t(" Dit hjemland tælles ikke med i landene (kan ændres under Profil).")}
      </p>

      <Link to="/rejsear" className="year-banner">
        <Sparkles size={22} aria-hidden="true" />
        <span>
          <strong>{t("Se dit rejseår")}</strong>
          <span className="small block">{t("Årets lande, kilometer og højdepunkter – og et billede, du kan dele")}</span>
        </span>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>

      <div className="stats stats--large">
        <div>
          <strong>{s.countries}</strong>
          <span>{s.countries === 1 ? t("land") : t("lande")}</span>
        </div>
        <div>
          <strong>
            {visitedContinents}
            <small>/7</small>
          </strong>
          <span>{t("verdensdele")}</span>
        </div>
        <div>
          <strong>{Math.round(s.km).toLocaleString(locale())}</strong>
          <span>{t("km rejst")}</span>
        </div>
        <div>
          <strong>{s.photos}</strong>
          <span>{s.photos === 1 ? t("billede") : t("billeder")}</span>
        </div>
      </div>

      <section className="card">
        <SectionTitle icon={Globe}>{t("Du har set")} {pct.toLocaleString(locale())} {t("% af verdens lande")}</SectionTitle>
        <div className="progress progress--world">
          <div className="progress__bar" style={{ width: `${Math.max(pct, 1)}%` }} />
        </div>
        <p className="muted small">
          {t('{0} af {1} lande.', { 0: s.countries, 1: WORLD_COUNTRIES })} {s.countries < WORLD_COUNTRIES && t("Kun {0} tilbage 😉", { 0: WORLD_COUNTRIES - s.countries })}
        </p>
        <ul className="continents">
          {CONTINENTS.map((c) => (
            <li key={c} className={s.continents.has(c) ? 'on' : ''}>
              <span className="continents__icon">{CONTINENT_EMOJI[c]}</span>
              {t(c)}
            </li>
          ))}
        </ul>
      </section>

      <section className="card" id="milepaele">
        <SectionTitle icon={Award}>
          {t('Milepæle')} <span className="muted small">({t('{0} af {1}', { 0: badges.filter((b) => b.achieved).length, 1: badges.length })})</span>
        </SectionTitle>
        <BadgeGrid badges={badges} />
      </section>
      <BadgeCelebration badges={badges} />
      <WhereNext places={allPlaces ?? places} badges={badges} skipHome={skipHome} />

      {s.memories.length > 0 && (
        <section className="card memory memory--stats">
          <SectionTitle icon={History}>{t("Minder fra denne uge")}</SectionTitle>
          {s.memories.map(({ place, yearsAgo }) => (
            <Link key={place.id} to={`/sted/${place.id}`} className="memory__item">
              {place.cover_url && <img crossOrigin="anonymous" src={place.cover_url} alt="" />}
              <span>
                <strong>
                  {yearsAgo === 1 ? t('For et år siden:') : t('For {0} år siden:', { 0: yearsAgo })} {flagEmoji(place.country_code)} {place.name}
                </strong>
                <span className="small">{formatPeriod(place.visited_from, place.visited_to)}</span>
              </span>
            </Link>
          ))}
        </section>
      )}

      <div className="stat-grid">
        {s.longest && (
          <Link to={s.longest.link} className="card stat-card">
            <span className="stat-card__label">
              <Hourglass size={14} aria-hidden="true" /> {t("Længste tur")}
            </span>
            <strong>{s.longest.name}</strong>
            <span className="muted small">
              {plural(s.longest.days ?? 0, 'dag', 'dage')} · {formatPeriod(s.longest.from, s.longest.to)}
            </span>
          </Link>
        )}
        {s.farthestTrip && (
          <Link to={s.farthestTrip.link} className="card stat-card">
            <span className="stat-card__label">
              <Route size={14} aria-hidden="true" /> {t("Længste rute")}
            </span>
            <strong>{s.farthestTrip.name}</strong>
            <span className="muted small">{formatKm(s.farthestTrip.km)}</span>
          </Link>
        )}
        {s.topCountries[0] && s.topCountries[0][1] > 1 && (
          <div className="card stat-card">
            <span className="stat-card__label">
              <Trophy size={14} aria-hidden="true" /> {t("Flest besøg")}
            </span>
            <strong>
              {flagEmoji(s.topCountries[0][0])} {countryName(s.topCountries[0][0])}
            </strong>
            <span className="muted small">{plural(s.topCountries[0][1], 'sted', 'steder')}</span>
          </div>
        )}
        {s.avgRating !== null && (
          <div className="card stat-card">
            <span className="stat-card__label">
              <Star size={14} aria-hidden="true" /> {t("Gennemsnitlig bedømmelse")}
            </span>
            <strong>{s.avgRating.toLocaleString(locale(), { maximumFractionDigits: 1 })} / 5</strong>
            <StarRating value={Math.round(s.avgRating)} size="small" />
          </div>
        )}
      </div>

      {s.years.length > 0 && (
        <section className="card">
          <SectionTitle icon={CalendarDays}>{t("Steder pr. år")}</SectionTitle>
          <div className="bars">
            {s.years.map(([year, e]) => (
              <div key={year} className="bars__row">
                <span className="bars__label">{year}</span>
                <div className="bars__track">
                  <div className="bars__bar" style={{ width: `${(e.places / s.maxYear) * 100}%` }} />
                </div>
                <span className="bars__value small">
                  {e.places} · {plural(e.countries.size, 'land', 'lande')}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <TravelCalendar places={places} />

      <div className="stat-columns">
        {s.topCountries.length > 0 && (
          <section className="card">
            <SectionTitle icon={MapIcon}>{t("Mest besøgte lande")}</SectionTitle>
            <ol className="rank">
              {s.topCountries.map(([code, n]) => (
                <li key={code}>
                  <span>
                    {flagEmoji(code)} {countryName(code)}
                  </span>
                  <span className="muted small">{plural(n, 'sted', 'steder')}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {s.extremes.length > 0 && (
          <section className="card">
            <SectionTitle icon={Compass}>{t("Yderpunkter")}</SectionTitle>
            <ul className="rank">
              {s.extremes.map((x) => (
                <li key={x.label}>
                  <span>
                    {x.icon} {x.label}
                  </span>
                  <Link to={`/sted/${x.place.id}`} className="small">
                    {flagEmoji(x.place.country_code)} {x.place.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {s.favourites.length > 0 && (
          <section className="card">
            <SectionTitle icon={Heart}>{t("Favoritter")}</SectionTitle>
            <ol className="rank">
              {s.favourites.map((p) => (
                <li key={p.id}>
                  <Link to={`/sted/${p.id}`}>
                    {flagEmoji(p.country_code)} {p.name}
                  </Link>
                  <StarRating value={p.rating} size="small" />
                </li>
              ))}
            </ol>
          </section>
        )}

        {s.topTags.length > 0 && (
          <section className="card">
            <SectionTitle icon={Tags}>{t("Din rejsestil")}</SectionTitle>
            <ul className="rank">
              {s.topTags.map(([t, n]) => (
                <li key={t}>
                  <span>{tagLabel(t)}</span>
                  <span className="muted small">{plural(n, 'sted', 'steder')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <p className="muted small center">
        {t("Km rejst er afstanden i lige linje mellem dine steder i den rækkefølge, du har besøgt dem.")}
      </p>
    </div>
  );
}
