import { useState, type FormEvent } from 'react';
import type { PlaceInput } from '../lib/types';
import { flagEmoji } from '../lib/geocode';

interface Props {
  initial: PlaceInput;
  submitLabel: string;
  onSubmit: (values: PlaceInput) => Promise<void>;
  onCancel: () => void;
}

export default function PlaceForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<PlaceInput>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof PlaceInput>(key: K, value: PlaceInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function handle(e: FormEvent) {
    e.preventDefault();
    if (values.visited_from && values.visited_to && values.visited_to < values.visited_from) {
      setError('Slutdatoen ligger før startdatoen.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        ...values,
        name: values.name.trim(),
        country: values.country?.trim() || null,
        notes: values.notes?.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunne ikke gemme');
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={handle}>
      <label>
        Navn på stedet
        <input required maxLength={200} value={values.name} onChange={(e) => set('name', e.target.value)} autoFocus />
      </label>
      <label>
        Land
        <div className="input-with-prefix">
          <span>{flagEmoji(values.country_code)}</span>
          <input value={values.country ?? ''} onChange={(e) => set('country', e.target.value)} />
        </div>
      </label>
      <div className="form__row">
        <label>
          Fra
          <input
            type="date"
            value={values.visited_from ?? ''}
            onChange={(e) => set('visited_from', e.target.value || null)}
          />
        </label>
        <label>
          Til
          <input
            type="date"
            value={values.visited_to ?? ''}
            min={values.visited_from ?? undefined}
            onChange={(e) => set('visited_to', e.target.value || null)}
          />
        </label>
      </div>
      <label>
        Noter
        <textarea
          rows={4}
          placeholder="Hvad oplevede du? Hvor boede du? Hvad skal du huske?"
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
          Annuller
        </button>
        <button className="btn btn--primary" disabled={busy}>
          {busy ? 'Gemmer…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
