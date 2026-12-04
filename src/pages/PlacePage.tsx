import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Modal from '../components/Modal';
import PlaceForm from '../components/PlaceForm';
import PhotoUploader from '../components/PhotoUploader';
import PhotoGallery from '../components/PhotoGallery';
import WorldMap from '../components/WorldMap';
import { deletePlace, errorMessage, getPlace, listPhotos, updatePlace } from '../lib/api';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, nights, plural } from '../lib/format';
import type { PhotoWithUrl, Place, PlaceInput } from '../lib/types';

function toInput(p: Place): PlaceInput {
  const { name, country, country_code, lat, lng, visited_from, visited_to, notes } = p;
  return { name, country, country_code, lat, lng, visited_from, visited_to, notes };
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
  const [editing, setEditing] = useState(false);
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

  const closeEdit = useCallback(() => setEditing(false), []);
  const onUploaded = useCallback((photo: PhotoWithUrl) => setPhotos((list) => [...list, photo]), []);

  const mapPlaces = useMemo(() => (place ? [{ ...place, photo_count: 0, cover_url: null }] : []), [place]);

  async function save(values: PlaceInput) {
    const updated = await updatePlace(id, values);
    setPlace(updated);
    setEditing(false);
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
        </div>
        <div className="place-header__actions">
          <button className="btn" onClick={() => setEditing(true)}>
            Redigér
          </button>
          <button className="btn btn--danger" onClick={remove} disabled={deleting}>
            {deleting ? 'Sletter…' : 'Slet'}
          </button>
        </div>
      </header>

      {justCreated && photos.length === 0 && (
        <p className="alert alert--success">📍 Stedet er gemt! Tilføj nu nogle billeder fra turen.</p>
      )}
      {error && <p className="alert alert--error">{error}</p>}

      <div className="place-layout">
        <div className="place-layout__main">
          {place.notes ? (
            <div className="card notes">{place.notes}</div>
          ) : (
            <button className="card notes notes--empty" onClick={() => setEditing(true)}>
              ✏️ Skriv lidt om turen – hvad oplevede du, hvor boede du, hvad skal du huske?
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

      {editing && (
        <Modal title="Redigér sted" onClose={closeEdit}>
          <PlaceForm initial={toInput(place)} submitLabel="Gem ændringer" onSubmit={save} onCancel={closeEdit} />
        </Modal>
      )}
    </div>
  );
}
