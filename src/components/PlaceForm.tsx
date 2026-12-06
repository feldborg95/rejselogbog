import { useEffect, useState, type FormEvent } from 'react';
import { MapPin, Star } from 'lucide-react';
import type { PlaceInput, Trip } from '../lib/types';
import { flagEmoji } from '../lib/geocode';
import { createTrip, listTrips } from '../lib/api';
import StarRating from './StarRating';
import TagPicker from './TagPicker';
import { t } from '../i18n';

interface Props {
  initial: PlaceInput;
  submitLabel: string;
  onSubmit: (values: PlaceInput) => Promise<void>;
  onCancel: () => void;
}

const NEW_TRIP = '__new__';

export default function PlaceForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<PlaceInput>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripChoice, setTripChoice] = useState<string>(initial.trip_id ?? '');
  const [newTripName, setNewTripName] = useState('');

  useEffect(() => {
    listTrips()
      .then(setTrips)
      .catch(() => setTrips([])); // rejser er valgfrie – formularen virker uden
  }, []);

  function set<K extends keyof PlaceInput>(key: K, value: PlaceInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  const wishlist = values.status === 'wishlist';

  async function handle(e: FormEvent) {
    e.preventDefault();
    if (values.visited_from && values.visited_to && values.visited_to < values.visited_from) {
      setError(t("Slutdatoen ligger før startdatoen."));
      return;
    }
    if (tripChoice === NEW_TRIP && !newTripName.trim()) {
      setError(t("Giv den nye rejse et navn."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let trip_id = tripChoice || null;
      if (tripChoice === NEW_TRIP) {
        const trip = await createTrip(newTripName.trim());
        setTrips((t) => [trip, ...t]);
        setTripChoice(trip.id);
        trip_id = trip.id;
      }
      await onSubmit({
        ...values,
        name: values.name.trim(),
        country: values.country?.trim() || null,
        notes: values.notes?.trim() || null,
        trip_id,
        rating: wishlist ? null : values.rating,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Kunne ikke gemme"));
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={handle}>
      <div className="segmented" role="radiogroup" aria-label={t("Status")}>
        <button
          type="button"
          role="radio"
          aria-checked={!wishlist}
          className={!wishlist ? 'on' : ''}
          onClick={() => set('status', 'visited')}
        >
          <MapPin size={16} aria-hidden="true" /> {t("Jeg har været her")}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={wishlist}
          className={wishlist ? 'on on--wish' : ''}
          onClick={() => set('status', 'wishlist')}
        >
          <Star size={16} aria-hidden="true" /> {t("Ønskeliste")}
        </button>
      </div>

      <label>
        {t("Navn på stedet")}
        <input required maxLength={200} value={values.name} onChange={(e) => set('name', e.target.value)} autoFocus />
      </label>
      <label>
        {t("Land")}
        <div className="input-with-prefix">
          <span>{flagEmoji(values.country_code)}</span>
          <input value={values.country ?? ''} onChange={(e) => set('country', e.target.value)} />
        </div>
      </label>
      <div className="form__row">
        <label>
          {wishlist ? t("Planlagt fra") : t("Fra")}
          <input
            type="date"
            value={values.visited_from ?? ''}
            onChange={(e) => set('visited_from', e.target.value || null)}
          />
        </label>
        <label>
          {wishlist ? t("Planlagt til") : t("Til")}
          <input
            type="date"
            value={values.visited_to ?? ''}
            min={values.visited_from ?? undefined}
            onChange={(e) => set('visited_to', e.target.value || null)}
          />
        </label>
      </div>
      {wishlist && (
        <p className="muted small form__hint">
          {t('Med en dato bliver ønsket til en planlagt rejse med nedtælling og tjekliste. Når datoen er passeret, flyttes stedet til dine besøgte steder.')}
        </p>
      )}

      <label>
        {t("Del af en rejse")}
        <select value={tripChoice} onChange={(e) => setTripChoice(e.target.value)}>
          <option value="">{t("Ingen rejse")}</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              🧳 {t.name}
            </option>
          ))}
          <option value={NEW_TRIP}>{t("➕ Ny rejse…")}</option>
        </select>
      </label>
      {tripChoice === NEW_TRIP && (
        <label>
          {t("Navn på den nye rejse")}
          <input
            placeholder={t("Fx Interrail 2023")}
            maxLength={120}
            value={newTripName}
            onChange={(e) => setNewTripName(e.target.value)}
            autoFocus
          />
        </label>
      )}

      {!wishlist && (
        <div className="form__field">
          <span className="form__label">{t("Bedømmelse")}</span>
          <StarRating value={values.rating} onChange={(r) => set('rating', r)} />
        </div>
      )}

      <div className="form__field">
        <span className="form__label">{t("Mærker")}</span>
        <TagPicker value={values.tags} onChange={(t) => set('tags', t)} />
      </div>

      <label>
        {t("Noter")}
        <textarea
          rows={4}
          placeholder={
            wishlist ? t("Hvorfor vil du derhen? Hvad skal du opleve?") : t("Hvad oplevede du? Hvor boede du? Hvad skal du huske?")
          }
          value={values.notes ?? ''}
          onChange={(e) => set('notes', e.target.value)}
        />
      </label>
      <p className="muted small">
        Position: {values.lat.toFixed(4)}, {values.lng.toFixed(4)}
      </p>

      {error && <p className="alert alert--error">{error}</p>}

      <div className="form__actions">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          {t("Annuller")}
        </button>
        <button className="btn btn--primary" disabled={busy}>
          {busy ? t("Gemmer…") : submitLabel}
        </button>
      </div>
    </form>
  );
}
