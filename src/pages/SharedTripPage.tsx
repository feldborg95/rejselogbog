// En delt rejse, som alle med linket kan se – uden at have en profil.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clapperboard, X } from 'lucide-react';
import WorldMap from '../components/WorldMap';
import StarRating from '../components/StarRating';
import { PageSkeleton } from '../components/Skeleton';
import { errorMessage } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatDay, formatPeriod, plural } from '../lib/format';
import { dayNumber } from '../lib/journal';
import { loadSharedTrip, type SharedPhoto, type SharedTrip } from '../lib/share';
import { formatKm, routeKm, span, tagLabel } from '../lib/travel';
import type { PlaceSummary } from '../lib/types';
import { t } from '../i18n';

const SHARED_TRIP = 'delt';

/** Hold delte sider ude af søgemaskiner */
function useNoIndex(title: string | undefined) {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const prev = document.title;
    if (title) document.title = `${title} – Rejselogbog`;
    return () => {
      meta.remove();
      document.title = prev;
    };
  }, [title]);
}

function Lightbox({ photos, index, onClose, onMove }: { photos: SharedPhoto[]; index: number; onClose: () => void; onMove: (i: number) => void }) {
  const photo = photos[index];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < photos.length - 1) onMove(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onMove(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, photos.length, onClose, onMove]);
  return createPortal(
    <div className="share-lightbox" role="dialog" aria-modal="true" aria-label={photo.caption ?? t('Billede {0} af {1}', { 0: index + 1, 1: photos.length })} onClick={onClose}>
      <img src={photo.url} alt={photo.caption ?? ''} crossOrigin="anonymous" onClick={(e) => e.stopPropagation()} />
      {photo.caption && <p className="share-lightbox__caption">{photo.caption}</p>}
      <button className="share-lightbox__btn share-lightbox__close" onClick={onClose} aria-label={t('Luk')}>
        <X size={24} aria-hidden="true" />
      </button>
      {index > 0 && (
        <button className="share-lightbox__btn share-lightbox__prev" onClick={(e) => (e.stopPropagation(), onMove(index - 1))} aria-label={t('Forrige')}>
          <ChevronLeft size={28} aria-hidden="true" />
        </button>
      )}
      {index < photos.length - 1 && (
        <button className="share-lightbox__btn share-lightbox__next" onClick={(e) => (e.stopPropagation(), onMove(index + 1))} aria-label={t('Næste')}>
          <ChevronRight size={28} aria-hidden="true" />
        </button>
      )}
    </div>,
    document.body,
  );
}

export default function SharedTripPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<SharedTrip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ place: string; index: number } | null>(null);

  useEffect(() => {
    loadSharedTrip(token)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [token]);
  useNoIndex(data?.trip.name);

  // Til kortet: stederne som "sammendrag" med forsidebillede og en fælles rejse
  const mapPlaces = useMemo<PlaceSummary[]>(
    () =>
      (data?.places ?? []).map((p) => ({
        ...p,
        user_id: '',
        trip_id: SHARED_TRIP,
        status: 'visited',
        created_at: '',
        updated_at: '',
        photo_count: p.photos.length,
        cover_url: (p.photos.find((ph) => ph.id === p.cover_photo_id) ?? p.photos[0])?.thumb_url ?? null,
      })),
    [data],
  );
  const closeViewer = useCallback(() => setViewing(null), []);

  if (error) {
    return (
      <div className="shared shared--error">
        <SharedTop />
        <div className="page page--narrow">
          <div className="card empty">
            <p className="empty__icon">🔒</p>
            <p>{error}</p>
            <Link to="/" className="btn btn--primary">
              {t('Gå til Rejselogbog')}
            </Link>
          </div>
        </div>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const places = data.places;
  const sp = span(mapPlaces);
  const km = routeKm(places);
  const countries = new Set(places.map((p) => p.country_code).filter(Boolean)).size;
  const photoCount = places.reduce((n, p) => n + p.photos.length, 0);
  const viewingPhotos = viewing ? (places.find((p) => p.id === viewing.place)?.photos ?? []) : [];

  return (
    <div className="shared">
      <SharedTop />
      <div className="page">
        <header className="shared__hero">
          {data.owner && <p className="shared__owner">{t('{0} har delt en rejse med dig', { 0: data.owner })}</p>}
          <h1>{data.trip.name}</h1>
          <p className="muted">
            {[
              formatPeriod(sp.from, sp.to),
              sp.days ? plural(sp.days, 'dag', 'dage') : '',
              plural(places.length, 'stop', 'stop'),
              countries ? plural(countries, 'land', 'lande') : '',
              km > 0 ? formatKm(km) : '',
              photoCount ? plural(photoCount, 'billede', 'billeder') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {data.trip.description && <p className="trip-description">{data.trip.description}</p>}
          {places.length > 0 && (
            <Link to={`/delt/${token}/film`} className="btn btn--primary">
              <Clapperboard size={16} aria-hidden="true" /> {t('Se rejsefilm')}
            </Link>
          )}
        </header>

        {places.length > 0 && (
          <div className="shared__map">
            <WorldMap places={mapPlaces} trips={[{ id: SHARED_TRIP, name: data.trip.name }]} compact />
          </div>
        )}

        <ol className="shared__stops">
          {places.map((p, i) => (
            <li key={p.id} className="card shared__stop">
              <header>
                <span className="shared__num" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h2>
                    {flagEmoji(p.country_code)} {p.name}
                  </h2>
                  <p className="muted small">{[p.country, formatPeriod(p.visited_from, p.visited_to)].filter(Boolean).join(' · ')}</p>
                </div>
                <StarRating value={p.rating} size="small" />
              </header>
              {p.tags.length > 0 && (
                <div className="chips">
                  {p.tags.map((tag) => (
                    <span key={tag} className="chip chip--static chip--small">
                      {tagLabel(tag)}
                    </span>
                  ))}
                </div>
              )}
              {p.notes && <p className="shared__notes">{p.notes}</p>}
              {p.journal.length > 0 && (
                <ul className="timeline__journal">
                  {p.journal.map((e) => {
                    const n = dayNumber(sp.from, e.entry_date, sp.to);
                    return (
                      <li key={e.id}>
                        <span className="timeline__journal-day">
                          {n ? `${t('Dag {0}', { 0: n })} · ` : ''}
                          {formatDay(e.entry_date)}
                        </span>
                        <span>{e.body}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {p.photos.length > 0 && (
                <div className="shared__photos">
                  {p.photos.map((ph, k) => (
                    <button key={ph.id} onClick={() => setViewing({ place: p.id, index: k })} aria-label={ph.caption ?? t('Billede {0} af {1}', { 0: k + 1, 1: p.photos.length })}>
                      <img src={ph.thumb_url} alt="" loading="lazy" crossOrigin="anonymous" />
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>

        <footer className="shared__footer muted small">
          {t('Delt fra Rejselogbog – en privat rejsedagbog, hvor du selv ejer dine minder.')} <Link to="/">{t('Lav din egen')}</Link>
        </footer>
      </div>

      {viewing && viewingPhotos.length > 0 && (
        <Lightbox photos={viewingPhotos} index={viewing.index} onClose={closeViewer} onMove={(index) => setViewing({ ...viewing, index })} />
      )}
    </div>
  );
}

function SharedTop() {
  return (
    <div className="shared__top">
      <Link to="/" className="brand">
        <img src="/favicon.svg" alt="" width={26} height={26} /> Rejselogbog
      </Link>
    </div>
  );
}
