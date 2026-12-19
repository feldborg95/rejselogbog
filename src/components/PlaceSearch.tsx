import { useEffect, useState } from 'react';
import { flagEmoji, searchPlaces, type GeoResult } from '../lib/geocode';
import { t } from '../i18n';

interface Props {
  onSelect: (result: GeoResult) => void;
  placeholder?: string;
}

export default function PlaceSearch({ onSelect, placeholder }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    // Debounce – Nominatim tillader max 1 kald i sekundet
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await searchPlaces(q, ctrl.signal));
        setError(null);
      } catch (err) {
        if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : t("Søgning fejlede"));
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 600);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  function choose(r: GeoResult) {
    onSelect(r);
    setQuery('');
    setResults([]);
  }

  return (
    <div className="search">
      <input
        type="search"
        placeholder={placeholder ?? t("Søg efter by, sted eller land…")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t("Søg efter sted")}
      />
      {loading && <div className="search__hint muted small">{t("Søger…")}</div>}
      {error && <div className="search__hint alert alert--error">{error}</div>}
      {results.length > 0 && (
        <ul className="search__results">
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lng},${i}`}>
              <button type="button" onClick={() => choose(r)}>
                <span>{flagEmoji(r.countryCode)}</span>
                <span>
                  <strong>{r.name}</strong>
                  <span className="muted small block">{r.displayName}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
