import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Modal from '../components/Modal';
import PlaceCard from '../components/PlaceCard';
import WorldMap from '../components/WorldMap';
import { NewTripForm } from './TripsPage';
import { deleteTrip, errorMessage, getTrip, listPlaces, patchPlace, updateTrip } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { chronological, distanceKm, formatKm, routeKm, span } from '../lib/travel';
import type { PlaceSummary, Trip } from '../lib/types';

export default function TripPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState('');

  useEffect(() => {
    setTrip(null);
    Promise.all([getTrip(id), listPlaces()])
      .then(([t, p]) => {
        setTrip(t);
        setPlaces(p);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [id]);

  const stops = useMemo(() => chronological(places.filter((p) => p.trip_id === id)), [places, id]);
  const others = useMemo(
    () => places.filter((p) => p.trip_id !== id).sort((a, b) => a.name.localeCompare(b.name, 'da')),
    [places, id],
  );
  const tripRefs = useMemo(() => (trip ? [{ id: trip.id, name: trip.name }] : []), [trip]);

  const s = span(stops);
  const km = routeKm(stops);
  const countries = new Set(stops.map((p) => p.country_code).filter(Boolean));
  const photos = stops.reduce((n, p) => n + p.photo_count, 0);

  const closeEdit = useCallback(() => setEditing(false), []);

  async function addPlace(placeId: string) {
    setAdding(placeId);
    try {
      const updated = await patchPlace(placeId, { trip_id: id });
      setPlaces((list) => list.map((p) => (p.id === placeId ? { ...p, trip_id: updated.trip_id } : p)));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAdding('');
    }
  }

  async function removePlace(placeId: string) {
    try {
      await patchPlace(placeId, { trip_id: null });
      setPlaces((list) => list.map((p) => (p.id === placeId ? { ...p, trip_id: null } : p)));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove() {
    if (!confirm(`Slet rejsen "${trip?.name}"? Stederne og billederne bliver liggende.`)) return;
    try {
      await deleteTrip(id);
      navigate('/rejser', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (error && !trip) {
    return (
      <div className="page">
        <Link to="/rejser" className="back">
          ← Alle rejser
        </Link>
        <p className="alert alert--error">Rejsen kunne ikke hentes: {error}</p>
      </div>
    );
  }
  if (!trip) return <div className="page muted">Henter…</div>;

  return (
    <div className="page">
      <Link to="/rejser" className="back">
        ← Alle rejser
      </Link>

      <header className="place-header">
        <div>
          <h1>🧳 {trip.name}</h1>
          <p className="muted">
            {[
              formatPeriod(s.from, s.to),
              s.days ? plural(s.days, 'dag', 'dage') : '',
              plural(stops.length, 'stop', 'stop'),
              countries.size ? plural(countries.size, 'land', 'lande') : '',
              km > 0 ? formatKm(km) : '',
              photos ? plural(photos, 'billede', 'billeder') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {trip.description && <p className="trip-description">{trip.description}</p>}
        </div>
        <div className="place-header__actions">
          <button className="btn" onClick={() => setEditing(true)}>
            Redigér
          </button>
          <button className="btn btn--danger" onClick={remove}>
            Slet
          </button>
        </div>
      </header>

      {error && <p className="alert alert--error">{error}</p>}

      <div className="place-layout place-layout--trip">
        <div className="place-layout__main">
          <div className="trip-map">
            <WorldMap key={stops.length} places={stops} trips={tripRefs} />
          </div>
        </div>

        <aside className="place-layout__side">
          <h2 className="section-title">Ruten</h2>
          {stops.length === 0 && <p className="muted small">Rejsen har ingen steder endnu. Tilføj nogle herunder.</p>}
          <ol className="route">
            {stops.map((p, i) => (
              <li key={p.id}>
                {i > 0 && <span className="route__leg muted small">↓ {formatKm(distanceKm(stops[i - 1], p))}</span>}
                <div className="route__stop">
                  <PlaceCard place={p} prefix={String(i + 1)} />
                  <button className="icon-btn" title="Fjern fra rejsen" aria-label={`Fjern ${p.name} fra rejsen`} onClick={() => removePlace(p.id)}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ol>

          {others.length > 0 && (
            <label className="form add-stop">
              <span className="form__label">Tilføj et af dine steder</span>
              <select value={adding} disabled={!!adding} onChange={(e) => e.target.value && addPlace(e.target.value)}>
                <option value="">Vælg sted…</option>
                {others.map((p) => (
                  <option key={p.id} value={p.id}>
                    {flagEmoji(p.country_code)} {p.name}
                    {p.visited_from ? ` (${formatPeriod(p.visited_from, p.visited_to)})` : ''}
                    {p.status === 'wishlist' ? ' – ønske' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="muted small">Rækkefølgen bestemmes af datoerne på stederne.</p>
        </aside>
      </div>

      {editing && (
        <Modal title="Redigér rejse" onClose={closeEdit}>
          <NewTripForm
            initial={trip}
            onCancel={closeEdit}
            onSubmit={async (values) => {
              setTrip(await updateTrip(id, values));
              setEditing(false);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
