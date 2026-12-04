import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Modal from '../components/Modal';
import PlaceForm from '../components/PlaceForm';
import PhotoUploader from '../components/PhotoUploader';
import PhotoGallery from '../components/PhotoGallery';
import WorldMap from '../components/WorldMap';
import StarRating from '../components/StarRating';
import { deletePlace, errorMessage, getPlace, getTrip, listPhotos, updatePlace } from '../lib/api';
import { tagLabel } from '../lib/travel';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, nights, plural } from '../lib/format';
import type { PhotoWithUrl, Place, PlaceInput, Trip } from '../lib/types';

function toInput(p: Place): PlaceInput {
  const { name, country, country_code, lat, lng, visited_from, visited_to, notes, trip_id, status, rating, tags } = p;
  return { name, country, country_code, lat, lng, visited_from, visited_to, notes, trip_id, status, rating, tags };
}

export default function PlacePage() {
  const { id = '' } = useParams();
  const user = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const justCreated = (location.state as { justCreated?: boolean } | null)?.justCreated;

  const [place, setPlace] = useState<Place | null>(null);
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  /** Værdierne redigeringsformularen åbnes med – null = lukket */
  const [editInitial, setEditInitial] = useState<PlaceInput | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPlace(null);
    setError(null);
    Promise.all([getPlace(id), listPhotos(id)])
      .then(([p, ph]) => {
        if (cancelled) return;
        setPlace(p);
        setPhotos(ph);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Hent navnet på rejsen, stedet hører til
  const tripId = place?.trip_id ?? null;
  useEffect(() => {
    setTrip(null);
    if (tripId) getTrip(tripId).then(setTrip).catch(() => setTrip(null));
  }, [tripId]);

  const closeEdit = useCallback(() => setEditInitial(null), []);
  const edit = () => place && setEditInitial(toInput(place));
  // Fra ønskeliste til besøgt: åbn formularen med status "besøgt", så datoer og stjerner kan udfyldes
  const markVisited = () => place && setEditInitial({ ...toInput(place), status: 'visited' });
  const onUploaded = useCallback((photo: PhotoWithUrl) => setPhotos((list) => [...list, photo]), []);

  const mapPlaces = useMemo(() => (place ? [{ ...place, photo_count: 0, cover_url: null }] : []), [place]);

  async function save(values: PlaceInput) {
    const updated = await updatePlace(id, values);
    setPlace(updated);
    setEditInitial(null);
  }

  async function remove() {
    const msg = photos.length
      ? `Slet "${place?.name}" og ${plural(photos.length, 'billede', 'billeder')}? Det kan ikke fortrydes.`
      : `Slet "${place?.name}"?`;
    if (!confirm(msg)) return;
    setDeleting(true);
    try {
      await deletePlace(id);
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setDeleting(false);
    }
  }

  if (error && !place) {
    return (
      <div className="page">
        <Link to="/" className="back">
          ← Tilbage til kortet
        </Link>
        <p className="alert alert--error">Stedet kunne ikke hentes: {error}</p>
      </div>
    );
  }

  if (!place) return <div className="page muted">Henter…</div>;

  const wish = place.status === 'wishlist';
  const period = formatPeriod(place.visited_from, place.visited_to);
  const n = nights(place.visited_from, place.visited_to);

  return (
    <div className="page">
      <Link to="/" className="back">
        ← Tilbage til kortet
      </Link>

      <header className="place-header">
        <div>
          <h1>
            <span className="place-header__flag">{flagEmoji(place.country_code)}</span> {place.name}
          </h1>
          <p className="muted">
            {[place.country, period, n ? plural(n, 'nat', 'nætter') : ''].filter(Boolean).join(' · ') || 'Ingen dato'}
          </p>
          <div className="place-header__meta">
            {wish && <span className="tag tag--wish">⭐ Ønskeliste</span>}
            <StarRating value={place.rating} />
            {trip && (
              <Link to={`/rejser/${trip.id}`} className="tag tag--trip">
                🧳 {trip.name}
              </Link>
            )}
            {place.tags.map((t) => (
              <span key={t} className="chip chip--static chip--small">
                {tagLabel(t)}
              </span>
            ))}
          </div>
        </div>
        <div className="place-header__actions">
          <button className="btn" onClick={edit}>
            Redigér
          </button>
          <button className="btn btn--danger" onClick={remove} disabled={deleting}>
            {deleting ? 'Sletter…' : 'Slet'}
          </button>
        </div>
      </header>

      {justCreated && photos.length === 0 && (
        <p className="alert alert--success">
          {wish
            ? '⭐ Stedet er føjet til din ønskeliste. God fornøjelse med drømmeriet!'
            : '📍 Stedet er gemt! Tilføj nu nogle billeder fra turen.'}
        </p>
      )}
      {wish && (
        <div className="wish-banner">
          <span>
            <strong>Har du været her nu?</strong>
            <span className="muted small block">Flyt stedet fra ønskelisten over til dine besøgte steder.</span>
          </span>
          <button className="btn btn--primary" onClick={markVisited}>
            📍 Jeg har været her!
          </button>
        </div>
      )}
      {error && <p className="alert alert--error">{error}</p>}

      <div className="place-layout">
        <div className="place-layout__main">
          {place.notes ? (
            <div className="card notes">{place.notes}</div>
          ) : (
            <button className="card notes notes--empty" onClick={edit}>
              {wish
                ? '✏️ Skriv hvorfor du vil derhen, og hvad du skal opleve'
                : '✏️ Skriv lidt om turen – hvad oplevede du, hvor boede du, hvad skal du huske?'}
            </button>
          )}

          <h2 className="section-title">
            Billeder <span className="muted">({photos.length})</span>
          </h2>
          <PhotoUploader userId={user.id} placeId={place.id} onUploaded={onUploaded} />
          <PhotoGallery photos={photos} onChange={setPhotos} />
        </div>

        <aside className="place-layout__side">
          <div className="mini-map">
            <WorldMap places={mapPlaces} compact />
          </div>
          <p className="muted small">
            {place.lat.toFixed(4)}, {place.lng.toFixed(4)} ·{' '}
            <a
              href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=10/${place.lat}/${place.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              Åbn i OpenStreetMap
            </a>
          </p>
        </aside>
      </div>

      {editInitial && (
        <Modal title={wish && editInitial.status === 'visited' ? 'Du har været her! 🎉' : 'Redigér sted'} onClose={closeEdit}>
          <PlaceForm initial={editInitial} submitLabel="Gem ændringer" onSubmit={save} onCancel={closeEdit} />
        </Modal>
      )}
    </div>
  );
}
