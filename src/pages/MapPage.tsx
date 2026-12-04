import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import WorldMap from '../components/WorldMap';
import PlaceSearch from '../components/PlaceSearch';
import PlaceForm from '../components/PlaceForm';
import Modal from '../components/Modal';
import { createPlace, errorMessage, listPlaces } from '../lib/api';
import { flagEmoji, reverseGeocode, type GeoResult } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import type { PlaceInput, PlaceSummary } from '../lib/types';

function fromGeo(r: GeoResult): PlaceInput {
  return {
    name: r.name,
    country: r.country,
    country_code: r.countryCode,
    lat: r.lat,
    lng: r.lng,
    visited_from: null,
    visited_to: null,
    notes: null,
  };
}

export default function MapPage() {
  const navigate = useNavigate();
  const [places, setPlaces] = useState<PlaceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlaceInput | null>(null);
  const [focus, setFocus] = useState<{ id?: string; lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    listPlaces()
      .then(setPlaces)
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const stats = useMemo(() => {
    const list = places ?? [];
    return {
      places: list.length,
      countries: new Set(list.map((p) => p.country_code).filter(Boolean)).size,
      photos: list.reduce((n, p) => n + p.photo_count, 0),
    };
  }, [places]);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!places || !q) return places ?? [];
    return places.filter((p) => `${p.name} ${p.country ?? ''} ${p.notes ?? ''}`.toLowerCase().includes(q));
  }, [places, filter]);

  function startDraft(input: PlaceInput) {
    setDraft(input);
    setFocus({ lat: input.lat, lng: input.lng });
  }

  const onMapClick = useCallback(async (lat: number, lng: number) => {
    if (locating) return;
    setLocating(true);
    const fallback = fromGeo({ name: '', displayName: '', lat, lng, country: null, countryCode: null });
    try {
      const r = await reverseGeocode(lat, lng);
      setDraft(r ? fromGeo(r) : fallback);
    } catch {
      setDraft(fallback); // Ingen forbindelse til opslag – brugeren kan selv skrive navnet
    } finally {
      setLocating(false);
    }
  }, [locating]);

  const closeDraft = useCallback(() => setDraft(null), []);

  async function save(values: PlaceInput) {
    const place = await createPlace(values);
    navigate(`/sted/${place.id}`, { state: { justCreated: true } });
  }

  return (
    <div className="map-page">
      <section className="map-page__map">
        <WorldMap places={places ?? []} onMapClick={onMapClick} pending={draft} focus={focus} />
        <div className="map-page__hint">{locating ? 'Finder stedet…' : 'Klik på kortet for at sætte en pin'}</div>
      </section>

      <aside className="sidebar">
        <div className="card">
          <h2>Tilføj et sted</h2>
          <PlaceSearch onSelect={(r) => startDraft(fromGeo(r))} />
        </div>

        <div className="stats">
          <div>
            <strong>{stats.countries}</strong>
            <span>{stats.countries === 1 ? 'land' : 'lande'}</span>
          </div>
          <div>
            <strong>{stats.places}</strong>
            <span>{stats.places === 1 ? 'sted' : 'steder'}</span>
          </div>
          <div>
            <strong>{stats.photos}</strong>
            <span>{stats.photos === 1 ? 'billede' : 'billeder'}</span>
          </div>
        </div>

        {error && <p className="alert alert--error">{error}</p>}

        {places === null && !error && <p className="muted">Henter dine rejser…</p>}

        {places && places.length === 0 && (
          <div className="card empty">
            <p className="empty__icon">🧭</p>
            <p>
              <strong>Din logbog er tom – endnu!</strong>
            </p>
            <p className="muted small">Søg efter en by ovenfor, eller klik direkte på kortet for at sætte din første pin.</p>
          </div>
        )}

        {places && places.length > 0 && (
          <>
            {places.length > 5 && (
              <input
                type="search"
                className="filter"
                placeholder="Filtrér dine steder…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
            <ul className="place-list">
              {visible.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/sted/${p.id}`}
                    className="place-card"
                    onMouseEnter={() => setFocus({ id: p.id, lat: p.lat, lng: p.lng })}
                  >
                    <div className="place-card__thumb">
                      {p.cover_url ? <img src={p.cover_url} alt="" loading="lazy" /> : <span>{flagEmoji(p.country_code)}</span>}
                    </div>
                    <div className="place-card__body">
                      <strong>
                        {flagEmoji(p.country_code)} {p.name}
                      </strong>
                      <span className="muted small">
                        {[p.country, formatPeriod(p.visited_from, p.visited_to)].filter(Boolean).join(' · ')}
                      </span>
                      {p.photo_count > 0 && (
                        <span className="muted small">📷 {plural(p.photo_count, 'billede', 'billeder')}</span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
              {visible.length === 0 && <li className="muted small">Ingen steder matcher “{filter}”.</li>}
            </ul>
          </>
        )}
      </aside>

      {draft && (
        <Modal title="Nyt sted" onClose={closeDraft}>
          <PlaceForm
            key={`${draft.lat},${draft.lng}`}
            initial={draft}
            submitLabel="Gem sted"
            onSubmit={save}
            onCancel={closeDraft}
          />
        </Modal>
      )}
    </div>
  );
}
