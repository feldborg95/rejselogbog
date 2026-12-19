import { useEffect, useMemo, useState } from 'react';
import LoadError from '../components/LoadError';
import { BookOpen } from 'lucide-react';
import { PageTitle } from '../components/Title';
import { Link } from 'react-router-dom';
import StarRating from '../components/StarRating';
import { CardListSkeleton } from '../components/Skeleton';
import { errorMessage, listJournal, listPlacesWithPhotos, listTrips } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatDay, formatPeriod, nights, plural } from '../lib/format';
import { tagLabel } from '../lib/travel';
import type { JournalEntry, PlaceWithPhotos, Trip } from '../lib/types';
import { t } from '../i18n';

export default function TimelinePage() {
  const [places, setPlaces] = useState<PlaceWithPhotos[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [journal, setJournal] = useState<Map<string, JournalEntry[]>>(new Map());

  useEffect(() => {
    Promise.all([listPlacesWithPhotos(), listTrips()])
      .then(([p, t]) => {
        setPlaces(p);
        setTrips(t);
      })
      .catch((err) => setError(errorMessage(err)));
    // Dagbogen hentes ved siden af – tidslinjen vises også uden
    listJournal()
      .then((entries) => {
        const map = new Map<string, JournalEntry[]>();
        for (const e of entries) map.set(e.place_id, [...(map.get(e.place_id) ?? []), e]);
        setJournal(map);
      })
      .catch(() => undefined);
  }, []);

  // Grupér pr. år (nyeste først). Steder uden dato samles til sidst.
  const years = useMemo(() => {
    const groups = new Map<string, PlaceWithPhotos[]>();
    for (const p of places ?? []) {
      const key = p.visited_from?.slice(0, 4) ?? 'Uden dato';
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    return [...groups.entries()].sort(([a], [b]) => {
      if (a === 'Uden dato') return 1;
      if (b === 'Uden dato') return -1;
      return b.localeCompare(a);
    });
  }, [places]);

  const tripName = (id: string | null) => trips.find((t) => t.id === id)?.name;

  return (
    <div className="page page--medium">
      <PageTitle icon={BookOpen}>{t("Tidslinje")}</PageTitle>
      <p className="muted">{t("Alle dine rejser i rækkefølge – din personlige rejsedagbog.")}</p>

      {error && <LoadError message={error} />}
      {!places && !error && <CardListSkeleton count={4} />}
      {places && places.length === 0 && (
        <div className="card empty">
          <p className="empty__icon">📖</p>
          <p className="muted">
            {t("Tidslinjen fyldes op, når du tilføjer steder, du har besøgt.")} <Link to="/">{t("Gå til kortet")}</Link>
          </p>
        </div>
      )}

      {years.length > 1 && (
        <nav className="year-jump" aria-label={t("Hop til år")}>
          {years.map(([year]) => (
            <a key={year} href={`#aar-${year}`}>
              {year === 'Uden dato' ? t('Uden dato') : year}
            </a>
          ))}
        </nav>
      )}

      <div className="timeline">
        {years.map(([year, list]) => {
          const countries = new Set(list.map((p) => p.country_code).filter(Boolean)).size;
          return (
            <section key={year} id={`aar-${year}`} className="timeline__year">
              <h2 className="timeline__year-title">
                {year === 'Uden dato' ? t('Uden dato') : year}
                <span className="muted small">
                  {plural(list.length, 'sted', 'steder')}
                  {countries ? ` · ${plural(countries, 'land', 'lande')}` : ''}
                </span>
                {year !== 'Uden dato' && (
                  <Link to={`/rejsear/${year}`} className="timeline__year-link small">
                    {t("Årsoverblik →")}
                  </Link>
                )}
              </h2>
              {list.map((p) => {
                const n = nights(p.visited_from, p.visited_to);
                const trip = tripName(p.trip_id);
                return (
                  <article key={p.id} className="timeline__entry">
                    <div className="timeline__dot" aria-hidden="true">
                      {flagEmoji(p.country_code)}
                    </div>
                    <div className="timeline__card card">
                      <span className="muted small">
                        {[formatPeriod(p.visited_from, p.visited_to), n ? plural(n, 'nat', 'nætter') : ''].filter(Boolean).join(' · ')}
                      </span>
                      <Link to={`/sted/${p.id}`} className="timeline__title">
                        <h3>
                          {p.name}
                          {p.country && <span className="muted"> · {p.country}</span>}
                        </h3>
                      </Link>
                      <div className="place-header__meta">
                        <StarRating value={p.rating} size="small" />
                        {trip && p.trip_id && (
                          <Link to={`/rejser/${p.trip_id}`} className="tag tag--trip">
                            🧳 {trip}
                          </Link>
                        )}
                        {p.tags.map((t) => (
                          <span key={t} className="chip chip--static chip--small">
                            {tagLabel(t)}
                          </span>
                        ))}
                      </div>
                      {p.notes && <p className="timeline__notes">{p.notes}</p>}
                      {(journal.get(p.id) ?? []).length > 0 && (
                        <ul className="timeline__journal">
                          {journal.get(p.id)!.map((e) => (
                            <li key={e.id}>
                              <span className="timeline__journal-day">{formatDay(e.entry_date)}</span>
                              <span>{e.body}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {p.photos.length > 0 && (
                        <div className="timeline__photos">
                          {p.photos.map((ph) => (
                            <Link
                              key={ph.id}
                              to={`/sted/${p.id}`}
                              title={ph.caption ?? undefined}
                              aria-label={ph.caption ? `${ph.caption} – ${p.name}` : t("Billede fra {0}", { 0: p.name })}
                            >
                              <img crossOrigin="anonymous" src={ph.url} alt={ph.caption ?? ''} loading="lazy" />
                            </Link>
                          ))}
                          {p.photo_count > p.photos.length && (
                            <Link to={`/sted/${p.id}`} className="timeline__more">
                              +{p.photo_count - p.photos.length}
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
