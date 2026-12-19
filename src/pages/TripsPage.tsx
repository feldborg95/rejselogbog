import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import LoadError from '../components/LoadError';
import { Luggage, Plus } from 'lucide-react';
import { PageTitle } from '../components/Title';
import { Link, useNavigate } from 'react-router-dom';
import Modal from '../components/Modal';
import { CardListSkeleton } from '../components/Skeleton';
import { createTrip, errorMessage, listPlaces, listTrips } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { chronological, formatKm, routeKm, span } from '../lib/travel';
import type { PlaceSummary, Trip } from '../lib/types';
import { t } from '../i18n';

export default function TripsPage() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    Promise.all([listTrips(), listPlaces()])
      .then(([t, p]) => {
        setTrips(t);
        setPlaces(p);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const cards = useMemo(
    () =>
      (trips ?? [])
        .map((trip) => {
          const stops = chronological(places.filter((p) => p.trip_id === trip.id));
          const s = span(stops);
          return {
            trip,
            stops,
            ...s,
            km: routeKm(stops),
            cover: stops.find((p) => p.cover_url)?.cover_url ?? null,
            flags: [...new Set(stops.map((p) => flagEmoji(p.country_code)))].join(' '),
          };
        })
        // Nyeste rejse først; rejser uden datoer sidst
        .sort((a, b) => (b.from ?? '').localeCompare(a.from ?? '')),
    [trips, places],
  );

  const close = useCallback(() => setCreating(false), []);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <PageTitle icon={Luggage}>{t("Rejser")}</PageTitle>
          <p className="muted">{t("Saml flere steder til én rejse, fx \"Interrail 2023\" – så tegnes ruten på kortet.")}</p>
        </div>
        <button className="btn btn--primary" onClick={() => setCreating(true)}>
          <Plus size={17} aria-hidden="true" /> {t("Ny rejse")}
        </button>
      </header>

      {error && <LoadError message={error} />}
      {!trips && !error && <CardListSkeleton count={3} />}

      {trips && trips.length === 0 && (
        <div className="card empty">
          <p className="empty__icon">🗺️</p>
          <p>
            <strong>{t("Ingen rejser endnu")}</strong>
          </p>
          <p className="muted small">
            {t("Opret en rejse her, eller vælg \"Ny rejse…\" når du tilføjer eller redigerer et sted.")}
          </p>
        </div>
      )}

      <div className="trip-grid">
        {cards.map(({ trip, stops, from, to, days, km, cover, flags }) => (
          <Link key={trip.id} to={`/rejser/${trip.id}`} className="trip-card">
            <div className="trip-card__cover">
              {cover ? <img crossOrigin="anonymous" src={cover} alt="" loading="lazy" /> : <span>{flags || '🧳'}</span>}
            </div>
            <div className="trip-card__body">
              <strong>{trip.name}</strong>
              <span className="muted small">{formatPeriod(from, to) || t("Ingen datoer")}</span>
              <span className="small">
                {flags} · {plural(stops.length, 'stop', 'stop')}
                {days ? ` · ${plural(days, 'dag', 'dage')}` : ''}
                {km > 0 ? ` · ${formatKm(km)}` : ''}
              </span>
            </div>
          </Link>
        ))}
      </div>

      {creating && (
        <Modal title={t("Ny rejse")} onClose={close}>
          <NewTripForm
            onCancel={close}
            onCreated={(t) => navigate(`/rejser/${t.id}`)}
          />
        </Modal>
      )}
    </div>
  );
}

export function NewTripForm({
  initial,
  onCreated,
  onCancel,
  onSubmit,
}: {
  initial?: { name: string; description: string | null };
  onCreated?: (trip: Trip) => void;
  onCancel: () => void;
  /** Bruges ved redigering i stedet for at oprette en ny */
  onSubmit?: (values: { name: string; description: string | null }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const values = { name: name.trim(), description: description.trim() || null };
      if (onSubmit) await onSubmit(values);
      else onCreated?.(await createTrip(values.name, values.description));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        {t("Navn")}
        <input required maxLength={120} placeholder={t("Fx Interrail 2023")} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label>
        {t("Beskrivelse")}
        <textarea
          rows={3}
          maxLength={2000}
          placeholder={t("Hvem var med? Hvad var planen?")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {error && <p className="alert alert--error">{error}</p>}
      <div className="form__actions">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          {t("Annuller")}
        </button>
        <button className="btn btn--primary" disabled={busy}>
          {busy ? t("Gemmer…") : onSubmit ? t("Gem") : t("Opret rejse")}
        </button>
      </div>
    </form>
  );
}
