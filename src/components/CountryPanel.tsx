// Panel med alt om ét land: dine steder, billeder, datoer og rejser.
import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Maximize2, X } from 'lucide-react';
import { countryName } from '../lib/countries';
import { flagEmoji } from '../lib/geocode';
import { formatMonth, formatPeriod, nights, plural } from '../lib/format';
import { chronological } from '../lib/travel';
import type { PlaceSummary, Trip } from '../lib/types';
import StarRating from './StarRating';
import { t } from '../i18n';

interface Props {
  code: string;
  places: PlaceSummary[];
  trips: Pick<Trip, 'id' | 'name'>[];
  onClose: () => void;
  /** Sæt en pin, der hvor der blev klikket */
  onPin: () => void;
  /** Zoom kortet ind på landets steder */
  onZoom: (bounds: [number, number][]) => void;
}

export default function CountryPanel({ code, places, trips, onClose, onPin, onZoom }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);

  const info = useMemo(() => {
    const here = places.filter((p) => p.country_code === code);
    const visited = chronological(here.filter((p) => p.status === 'visited'));
    const dated = visited.filter((p) => p.visited_from);
    const nightsOut = visited.reduce((n, p) => n + (nights(p.visited_from, p.visited_to) ?? 0), 0);
    const tripIds = new Set(visited.map((p) => p.trip_id).filter(Boolean));
    return {
      here,
      visited,
      wishes: here.filter((p) => p.status === 'wishlist'),
      photos: visited.reduce((n, p) => n + p.photo_count, 0),
      first: dated[0]?.visited_from ?? null,
      last: dated.length ? (dated[dated.length - 1].visited_to ?? dated[dated.length - 1].visited_from) : null,
      nightsOut,
      covers: visited.filter((p) => p.cover_url).slice(-6).reverse(),
      trips: trips.filter((tr) => tripIds.has(tr.id)),
    };
  }, [code, places, trips]);

  // Fokus på overskriften, så skærmlæsere hører, hvilket land der er valgt
  useEffect(() => {
    heading.current?.focus();
  }, [code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const name = countryName(code);
  const facts = [
    info.visited.length ? plural(info.visited.length, 'sted', 'steder') : null,
    info.photos ? plural(info.photos, 'billede', 'billeder') : null,
    info.nightsOut ? plural(info.nightsOut, 'nat', 'nætter') : null,
  ].filter(Boolean);

  return (
    <section className="country-panel" aria-labelledby="country-panel-title">
      <header className="country-panel__head">
        <span className="country-panel__flag" aria-hidden="true">
          {flagEmoji(code)}
        </span>
        <div>
          <h2 id="country-panel-title" ref={heading} tabIndex={-1}>
            {name}
          </h2>
          <p className="muted small">{facts.length ? facts.join(' · ') : t('⭐ På ønskelisten')}</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t('Luk')}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {(info.first || info.last) && (
        <dl className="country-panel__dates">
          {info.first && (
            <div>
              <dt>{t('Første besøg')}</dt>
              <dd>{formatMonth(info.first)}</dd>
            </div>
          )}
          {info.last && info.last.slice(0, 7) !== info.first?.slice(0, 7) && (
            <div>
              <dt>{t('Seneste besøg')}</dt>
              <dd>{formatMonth(info.last)}</dd>
            </div>
          )}
        </dl>
      )}

      {info.covers.length > 0 && (
        <div className="country-panel__photos">
          {info.covers.map((p) => (
            <Link key={p.id} to={`/sted/${p.id}`} title={p.name}>
              <img crossOrigin="anonymous" src={p.cover_url!} alt={p.name} loading="lazy" />
            </Link>
          ))}
        </div>
      )}

      <ul className="country-panel__list">
        {[...info.visited].reverse().map((p) => (
          <li key={p.id}>
            <Link to={`/sted/${p.id}`}>
              <strong>{p.name}</strong>
              <span className="muted small">{formatPeriod(p.visited_from, p.visited_to) || t('Uden dato')}</span>
              <StarRating value={p.rating} size="small" />
            </Link>
          </li>
        ))}
        {info.wishes.map((p) => (
          <li key={p.id}>
            <Link to={`/sted/${p.id}`}>
              <strong>{p.name}</strong>
              <span className="tag tag--wish">{t('⭐ Ønskeliste')}</span>
            </Link>
          </li>
        ))}
      </ul>

      {info.trips.length > 0 && (
        <p className="country-panel__trips small">
          {info.trips.map((tr) => (
            <Link key={tr.id} to={`/rejser/${tr.id}`} className="chip chip--small">
              🧳 {tr.name}
            </Link>
          ))}
        </p>
      )}

      <div className="country-panel__actions">
        <button className="btn btn--small" onClick={() => onZoom(info.here.map((p) => [p.lat, p.lng]))}>
          <Maximize2 size={15} aria-hidden="true" /> {t('Zoom ind')}
        </button>
        <button className="btn btn--primary btn--small" onClick={onPin}>
          <MapPin size={15} aria-hidden="true" /> {t('Sæt en pin her')}
        </button>
      </div>
    </section>
  );
}
