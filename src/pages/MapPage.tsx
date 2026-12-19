import { useCallback, useEffect, useMemo, useState } from 'react';
import LoadError from '../components/LoadError';
import { Images, MapPin, Play, Star } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import WorldMap, { type MapFocus } from '../components/WorldMap';
import CountryPanel from '../components/CountryPanel';
import { COUNTRY_SELECT_MAX_ZOOM } from '../components/CountryLayer';
import TravelPlayer, { usePlayback } from '../components/TravelPlayer';
import PlaceSearch from '../components/PlaceSearch';
import PlaceForm from '../components/PlaceForm';
import PlaceCard from '../components/PlaceCard';
import Modal from '../components/Modal';
import { CardListSkeleton } from '../components/Skeleton';
import { createPlace, errorMessage, listPlaces, listTrips, patchPlace } from '../lib/api';
import { flagEmoji, reverseGeocode, type GeoResult } from '../lib/geocode';
import { formatPeriod } from '../lib/format';
import { chronological, onThisDay, tagLabel } from '../lib/travel';
import { WORLD_COUNTRIES } from '../lib/continents';
import { useAccount } from '../lib/account';
import type { PlaceInput, PlaceSummary, Trip } from '../lib/types';
import { locale, t } from '../i18n';
import { BadgeCelebration, useBadges } from '../components/Badges';
import WhereNext from '../components/WhereNext';
import Countdown from '../components/Countdown';
import BackupReminder from '../components/BackupReminder';
import { finishedPlans, nextCountdown, todayIso } from '../lib/planned';
import { toast } from '../lib/toast';

type View = 'all' | 'visited' | 'wishlist';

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
    trip_id: null,
    status: 'visited',
    rating: null,
    tags: [],
  };
}

export default function MapPage() {
  const navigate = useNavigate();
  const { settings, profile } = useAccount();
  const [places, setPlaces] = useState<PlaceSummary[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlaceInput | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [country, setCountry] = useState<{ code: string; lat: number; lng: number } | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [zoom, setZoom] = useState(2);
  const [locating, setLocating] = useState(false);

  // Filtre
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('all');
  const [tags, setTags] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);

  useEffect(() => {
    const load = () =>
      listPlaces()
        .then(setPlaces)
        .catch((err) => setError(errorMessage(err)));
    void load();
    window.addEventListener('rejselogbog:synced', load);
    listTrips()
      .then(setTrips)
      .catch(() => setTrips([]));
    return () => window.removeEventListener('rejselogbog:synced', load);
  }, []);

  // Planlagte rejser, hvis datoer er passeret, flyttes til dine besøgte steder
  const [movedHome, setMovedHome] = useState(false);
  useEffect(() => {
    if (!places || movedHome) return;
    setMovedHome(true);
    const done = finishedPlans(places, todayIso());
    if (!done.length) return;
    Promise.all(done.map((p) => patchPlace(p.id, { status: 'visited' }).then(() => p.id)))
      .then((ids) => {
        setPlaces((list) => (list ?? []).map((p) => (ids.includes(p.id) ? { ...p, status: 'visited' } : p)));
        toast(
          ids.length === 1
            ? t('Velkommen hjem! {0} er flyttet til dine besøgte steder 🎉', { 0: done[0].name })
            : t('Velkommen hjem! {0} planlagte steder er flyttet til dine besøgte steder 🎉', { 0: ids.length }),
        );
      })
      .catch(() => undefined); // prøver igen næste gang
  }, [places, movedHome]);

  const all = useMemo(() => places ?? [], [places]);
  const countdown = useMemo(() => nextCountdown(all, trips, todayIso()), [all, trips]);
  const visited = useMemo(() => all.filter((p) => p.status === 'visited'), [all]);

  const stats = useMemo(
    () => ({
      places: visited.length,
      countries: new Set(
        visited
          .map((p) => p.country_code)
          .filter((c) => c && (settings.countHomeCountry || c !== profile?.home_country_code)),
      ).size,
      photos: visited.reduce((n, p) => n + p.photo_count, 0),
      wishes: all.length - visited.length,
    }),
    [all, visited, settings.countHomeCountry, profile?.home_country_code],
  );

  const usedTags = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of all) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [all]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((p) => {
      if (view !== 'all' && p.status !== view) return false;
      if (tags.length && !p.tags.some((t) => tags.includes(t))) return false;
      if (minRating && (p.rating ?? 0) < minRating) return false;
      if (q && !`${p.name} ${p.country ?? ''} ${p.notes ?? ''} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [all, view, tags, minRating, query]);

  const filtered = view !== 'all' || tags.length > 0 || minRating > 0 || query.trim() !== '';
  const memories = useMemo(() => onThisDay(visited), [visited]);

  const badges = useBadges(places, trips);

  // Afspil dine rejser: kun steder med dato, i den rækkefølge du har rejst
  const stops = useMemo(() => chronological(visited.filter((p) => p.visited_from)), [visited]);
  const playback = usePlayback(stops);
  const playing = playback.open;
  const playFocus = useMemo<MapFocus | null>(() => {
    const cur = playback.current;
    if (!cur) return null;
    const prev = playback.revealed[playback.revealed.length - 2];
    return {
      id: cur.id,
      lat: cur.lat,
      lng: cur.lng,
      maxZoom: 6,
      bounds: prev ? [[prev.lat, prev.lng], [cur.lat, cur.lng]] : undefined,
    };
  }, [playback.current, playback.revealed]);

  function startPlayback() {
    setCountry(null);
    setDraft(null);
    playback.start();
  }

  const closePlayback = playback.close;
  const stopPlayback = useCallback(() => {
    closePlayback();
    setFocus(null);
    setFitKey((k) => k + 1); // zoom ud til alle steder igen
  }, [closePlayback]);

  const selectCountry = useCallback((code: string, lat: number, lng: number) => setCountry({ code, lat, lng }), []);
  const closeCountry = useCallback(() => setCountry(null), []);

  function resetFilters() {
    setView('all');
    setTags([]);
    setMinRating(0);
    setQuery('');
  }

  function startDraft(input: PlaceInput) {
    setDraft(input);
    setFocus({ lat: input.lat, lng: input.lng });
  }

  const onMapClick = useCallback(
    async (lat: number, lng: number) => {
      if (locating) return;
      const fallback0 = fromGeo({ name: '', displayName: '', lat, lng, country: null, countryCode: null });
      if (!settings.lookupNames) {
        setDraft(fallback0); // privatliv: intet opslag hos OpenStreetMap – brugeren skriver selv navnet
        return;
      }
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
    },
    [locating, settings.lookupNames],
  );

  const closeDraft = useCallback(() => setDraft(null), []);

  async function save(values: PlaceInput) {
    const place = await createPlace(values);
    navigate(`/sted/${place.id}`, { state: { justCreated: true } });
  }

  const hint = locating
    ? t("Finder stedet…")
    : stats.countries > 0 && zoom <= COUNTRY_SELECT_MAX_ZOOM
      ? t('Klik på et farvet land for at se dine minder derfra')
      : t("Klik på kortet for at sætte en pin");

  return (
    <div className="map-page">
      <section className="map-page__map">
        <WorldMap
          places={playing ? playback.revealed : visible}
          countryPlaces={playing ? playback.revealed : all}
          trail={playing ? playback.revealed : undefined}
          trips={trips}
          onMapClick={playing ? undefined : onMapClick}
          onCountrySelect={playing ? undefined : selectCountry}
          selectedCountry={country?.code}
          pending={draft}
          focus={playing ? playFocus : focus}
          fitKey={fitKey}
          onZoomChange={setZoom}
          hideControls={playing}
          extraControls={
            stops.length >= 2 && (
              <button className="map-controls__toggle map-controls__play" onClick={startPlayback}>
                <Play size={15} aria-hidden="true" /> {t('Afspil dine rejser')}
              </button>
            )
          }
        />
        {!playing && !country && (
          // Ny tekst = ny boble, som vises et øjeblik og så glider væk
          <div className="map-page__hint" key={hint} role="status">
            {hint}
          </div>
        )}
        {playing && <TravelPlayer playback={{ ...playback, close: stopPlayback }} skipHome={settings.countHomeCountry ? null : (profile?.home_country_code ?? null)} />}
        {country && !playing && (
          <CountryPanel
            code={country.code}
            places={all}
            trips={trips}
            onClose={closeCountry}
            onPin={() => {
              setCountry(null);
              void onMapClick(country.lat, country.lng);
            }}
            onZoom={(bounds) => setFocus({ lat: country.lat, lng: country.lng, bounds, maxZoom: 9 })}
          />
        )}
        {!playing && !country && <div className="map-legend">
          {stats.countries > 0 && (
            <span className="map-legend__world" title={t("{0} af {1} lande", { 0: stats.countries, 1: WORLD_COUNTRIES })}>
              🌍 <strong>{((stats.countries / WORLD_COUNTRIES) * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })} %</strong> {t("af verden")}
            </span>
          )}
          <span>
            <i className="dot dot--visited" /> {t("Besøgt")}
          </span>
          <span>
            <i className="dot dot--wish" /> {t("Ønske")}
          </span>
          {trips.length > 0 && (
            <span>
              <i className="line" /> {t("Rejserute")}
            </span>
          )}
        </div>}
      </section>

      <aside className="sidebar">
        {countdown && <Countdown data={countdown} />}
        {places && <BackupReminder placeCount={places.length} />}
        <div className="card">
          <h2>{t("Tilføj et sted")}</h2>
          <PlaceSearch onSelect={(r) => startDraft(fromGeo(r))} />
          <Link to="/importer" className="import-link">
            <span className="import-link__icon">
              <Images size={22} aria-hidden="true" />
            </span>
            <span>
              <strong>{t("Importér billeder eller Google Maps-historik")}</strong>
              <span className="muted small block">{t("Steder og datoer findes automatisk – også flere års rejser på én gang")}</span>
            </span>
          </Link>
        </div>

        {memories.length > 0 && (
          <div className="memory">
            <span className="memory__label">{memories[0].yearsAgo === 1 ? t('🕰️ Dengang for et år siden') : t('🕰️ Dengang for {0} år siden', { 0: memories[0].yearsAgo })}</span>
            {memories.slice(0, 2).map(({ place, yearsAgo }) => (
              <Link key={place.id} to={`/sted/${place.id}`} className="memory__item">
                {place.cover_url && <img crossOrigin="anonymous" src={place.cover_url} alt="" />}
                <span>
                  <strong>
                    {flagEmoji(place.country_code)} {place.name}
                  </strong>
                  <span className="small">
                    {formatPeriod(place.visited_from, place.visited_to)}
                    {yearsAgo !== memories[0].yearsAgo && t(" · for {0} år siden", { 0: yearsAgo })}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}

        {visited.length > 0 && (
          <WhereNext places={all} badges={badges} skipHome={settings.countHomeCountry ? null : (profile?.home_country_code ?? null)} compact />
        )}

        {places !== null && (
          <div className="stats">
            <div>
              <strong>{stats.countries}</strong>
              <span>{stats.countries === 1 ? t("land") : t("lande")}</span>
            </div>
            <div>
              <strong>{stats.places}</strong>
              <span>{stats.places === 1 ? t("sted") : t("steder")}</span>
            </div>
            <div>
              <strong>{stats.photos}</strong>
              <span>{stats.photos === 1 ? t("billede") : t("billeder")}</span>
            </div>
          </div>
        )}

        {error && <LoadError message={error} />}

        {places === null && !error && <CardListSkeleton count={4} />}

        {places && places.length === 0 && (
          <div className="card empty">
            <p className="empty__icon">🧭</p>
            <p>
              <strong>{t("Din logbog er tom – endnu!")}</strong>
            </p>
            <p className="muted small">
              {t("Søg efter en by ovenfor, eller klik direkte på kortet for at sætte din første pin. Du kan også tilføje steder, du drømmer om at besøge, til din ønskeliste.")}
            </p>
          </div>
        )}

        {places && places.length > 0 && (
          <>
            <div className="filters">
              <div className="segmented segmented--small">
                <button className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>
                  {t("Alle (")}{all.length})
                </button>
                <button className={view === 'visited' ? 'on' : ''} onClick={() => setView('visited')}>
                  <MapPin size={14} aria-hidden="true" /> {t("Besøgt (")}{stats.places})
                </button>
                <button className={view === 'wishlist' ? 'on on--wish' : ''} onClick={() => setView('wishlist')}>
                  <Star size={14} aria-hidden="true" /> {t("Ønsker (")}{stats.wishes})
                </button>
              </div>

              {usedTags.length > 0 && (
                <div className="chips">
                  {usedTags.map((t) => (
                    <button
                      key={t}
                      className={`chip chip--small${tags.includes(t) ? ' chip--on' : ''}`}
                      onClick={() => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))}
                    >
                      {tagLabel(t)}
                    </button>
                  ))}
                </div>
              )}

              <div className="filters__row">
                <input
                  type="search"
                  className="filter"
                  placeholder={t("Søg i dine steder…")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <select
                  className="filter filter--rating"
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  aria-label={t("Mindste bedømmelse")}
                >
                  <option value={0}>{t("Alle ★")}</option>
                  <option value={3}>★★★ +</option>
                  <option value={4}>★★★★ +</option>
                  <option value={5}>★★★★★</option>
                </select>
              </div>
              {filtered && (
                <p className="small muted">
                  {t("Viser")} {visible.length} {t("af")} {all.length} ·{' '}
                  <button className="link" onClick={resetFilters}>
                    {t("Nulstil filtre")}
                  </button>
                </p>
              )}
            </div>

            <ul className="place-list">
              {visible.map((p) => (
                <li key={p.id}>
                  <PlaceCard place={p} onHover={() => setFocus({ id: p.id, lat: p.lat, lng: p.lng })} />
                </li>
              ))}
              {visible.length === 0 && <li className="muted small">{t("Ingen steder matcher dine filtre.")}</li>}
            </ul>
          </>
        )}
      </aside>

      <BadgeCelebration badges={badges} />
      {draft && (
        <Modal title={t("Nyt sted")} onClose={closeDraft}>
          <PlaceForm
            key={`${draft.lat},${draft.lng}`}
            initial={draft}
            submitLabel={t("Gem sted")}
            onSubmit={save}
            onCancel={closeDraft}
          />
        </Modal>
      )}
    </div>
  );
}
