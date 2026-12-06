import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ArrowLeft, History, Images, PartyPopper } from 'lucide-react';
import GoogleImport from '../components/GoogleImport';
import { PageTitle, SectionTitle } from '../components/Title';
import { Link, useSearchParams } from 'react-router-dom';
import { createPlace, createTrip, errorMessage, listPlaces, listTrips, patchPlace, uploadPhoto } from '../lib/api';
import { useUser } from '../lib/auth';
import { readPhotoMeta } from '../lib/exif';
import { useAccount } from '../lib/account';
import { flagEmoji, reverseGeocode } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { formatKm } from '../lib/travel';
import { groupPhotos, matchPlace, placesByDistance, sleep, type ImportPhoto, type PhotoGroup } from '../lib/importer';
import type { PlaceInput, PlaceSummary, Trip } from '../lib/types';
import { t } from '../i18n';

type Phase = 'pick' | 'reading' | 'locating' | 'review' | 'importing' | 'done';

/** Hvad der skal ske med en gruppe: nyt sted, et eksisterende sted (id) eller spring over ('') */
interface Plan {
  target: 'new' | string;
  name: string;
  country: string | null;
  country_code: string | null;
}

interface Result {
  placeId: string;
  name: string;
  countryCode: string | null;
  photos: number;
  created: boolean;
}

const NEW_TRIP = '__new__';
const isImage = (f: File) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name);
const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

function PhotoImport() {
  const user = useUser();
  const { settings } = useAccount();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('pick');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [groups, setGroups] = useState<PhotoGroup[]>([]);
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [tripChoice, setTripChoice] = useState('');
  const [newTripName, setNewTripName] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [failures, setFailures] = useState<string[]>([]);

  useEffect(() => {
    listPlaces().then(setPlaces).catch((err) => setError(errorMessage(err)));
    listTrips().then(setTrips).catch(() => setTrips([]));
  }, []);

  // Forhåndsvisninger: objekt-URL'er, der ryddes op, når siden forlades
  const previews = useRef(new Map<string, string>());
  useEffect(() => {
    const map = previews.current;
    return () => map.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function preview(p: ImportPhoto): string | null {
    if (isHeic(p.file)) return null; // kun Safari kan vise HEIC direkte
    let url = previews.current.get(p.id);
    if (!url) {
      url = URL.createObjectURL(p.file);
      previews.current.set(p.id, url);
    }
    return url;
  }

  // Advar, hvis man lukker siden midt i en import
  useEffect(() => {
    if (phase !== 'importing') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  async function start(list: FileList | null) {
    const files = Array.from(list ?? []).filter(isImage);
    if (!files.length) return;
    setError(null);

    // 1) Læs EXIF fra alle billeder
    setPhase('reading');
    setProgress({ done: 0, total: files.length });
    const photos: ImportPhoto[] = [];
    for (let i = 0; i < files.length; i++) {
      const meta = await readPhotoMeta(files[i]);
      photos.push({ id: `${i}-${files[i].name}`, file: files[i], ...meta });
      setProgress({ done: i + 1, total: files.length });
    }

    // 2) Gruppér og find eksisterende steder
    const grouped = groupPhotos(photos);
    const initial: Record<string, Plan> = {};
    for (const g of grouped) {
      const match = matchPlace(g, places);
      initial[g.id] = {
        target: g.lat === null ? '' : match ? match.id : 'new',
        name: '',
        country: null,
        country_code: null,
      };
    }
    setGroups(grouped);
    setPlans(initial);

    // 3) Slå navne op for nye steder (Nominatim: max 1 opslag i sekundet)
    // Privatliv: uden navneopslag sendes ingen koordinater til OpenStreetMap
    const toLocate = settings.lookupNames ? grouped.filter((g) => g.lat !== null && initial[g.id].target === 'new') : [];
    if (toLocate.length) {
      setPhase('locating');
      setProgress({ done: 0, total: toLocate.length });
      for (let i = 0; i < toLocate.length; i++) {
        const g = toLocate[i];
        try {
          const geo = await reverseGeocode(g.lat!, g.lng!);
          if (geo) {
            setPlans((cur) => ({
              ...cur,
              [g.id]: { ...cur[g.id], name: geo.name, country: geo.country, country_code: geo.countryCode },
            }));
          }
        } catch {
          // intet navn – brugeren kan selv skrive det
        }
        setProgress({ done: i + 1, total: toLocate.length });
        if (i < toLocate.length - 1) await sleep(1100);
      }
    }
    setPhase('review');
  }

  function setPlan(id: string, patch: Partial<Plan>) {
    setPlans((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }));
  }

  // Skifter man til "nyt sted" på en gruppe uden navn, slås navnet op
  function chooseTarget(g: PhotoGroup, target: string) {
    setPlan(g.id, { target });
    if (settings.lookupNames && target === 'new' && !plans[g.id].name && g.lat !== null && g.lng !== null) {
      reverseGeocode(g.lat, g.lng)
        .then((geo) => geo && setPlan(g.id, { name: geo.name, country: geo.country, country_code: geo.countryCode }))
        .catch(() => undefined);
    }
  }

  const chosen = groups.filter((g) => plans[g.id]?.target);
  const photoCount = chosen.reduce((n, g) => n + g.photos.length, 0);
  const missingName = chosen.some((g) => plans[g.id].target === 'new' && !plans[g.id].name.trim());
  const noGps = groups.find((g) => g.lat === null);

  async function runImport() {
    if (missingName) {
      setError(t("Giv alle nye steder et navn – eller fravælg dem."));
      return;
    }
    if (tripChoice === NEW_TRIP && !newTripName.trim()) {
      setError(t("Giv den nye rejse et navn."));
      return;
    }
    setError(null);
    setPhase('importing');
    setProgress({ done: 0, total: photoCount });
    const out: Result[] = [];
    const errs: string[] = [];
    let done = 0;

    let tripId: string | null = tripChoice && tripChoice !== NEW_TRIP ? tripChoice : null;
    if (tripChoice === NEW_TRIP) {
      try {
        tripId = (await createTrip(newTripName.trim())).id;
      } catch (err) {
        errs.push(t('Rejsen kunne ikke oprettes: {0}', { 0: errorMessage(err) }));
      }
    }

    for (const g of chosen) {
      const plan = plans[g.id];
      let placeId: string;
      let name: string;
      let countryCode: string | null;
      const created = plan.target === 'new';
      try {
        if (created) {
          const input: PlaceInput = {
            name: plan.name.trim(),
            country: plan.country,
            country_code: plan.country_code,
            lat: g.lat!,
            lng: g.lng!,
            visited_from: g.from,
            visited_to: g.to,
            notes: null,
            trip_id: tripId,
            status: 'visited',
            rating: null,
            tags: [],
          };
          const place = await createPlace(input);
          placeId = place.id;
          name = place.name;
          countryCode = place.country_code;
        } else {
          const place = places.find((p) => p.id === plan.target)!;
          placeId = place.id;
          name = place.name;
          countryCode = place.country_code;
          // Udfyld det, der mangler: datoer, status (fra ønskeliste) og rejse
          const patch: Partial<PlaceInput> = {};
          if (!place.visited_from && g.from) {
            patch.visited_from = g.from;
            patch.visited_to = g.to;
          }
          if (place.status === 'wishlist') patch.status = 'visited';
          if (tripId && !place.trip_id) patch.trip_id = tripId;
          if (Object.keys(patch).length) await patchPlace(place.id, patch);
        }
      } catch (err) {
        errs.push(`${plan.name || 'Sted'}: ${errorMessage(err)}`);
        done += g.photos.length;
        setProgress({ done, total: photoCount });
        continue;
      }

      let ok = 0;
      for (const p of g.photos) {
        try {
          await uploadPhoto(user.id, placeId, p.file, { takenAt: p.takenAt, lat: p.lat, lng: p.lng });
          ok++;
        } catch (err) {
          errs.push(`${p.file.name}: ${errorMessage(err)}`);
        }
        done++;
        setProgress({ done, total: photoCount });
      }
      out.push({ placeId, name, countryCode, photos: ok, created });
    }
    setResults(out);
    setFailures(errs);
    setPhase('done');
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    start(e.dataTransfer.files);
  }

  const pct = progress.total ? (progress.done / progress.total) * 100 : 0;

  return (
    <>
      <p className="muted">
        {t("Vælg en masse feriebilleder på én gang. Appen læser, hvor og hvornår de er taget, og foreslår steder og datoer. Billederne gemmes uden GPS-data.")}
      </p>
      {error && <p className="alert alert--error">{error}</p>}

      {phase === 'pick' && (
        <div
          className={`dropzone dropzone--large${dragOver ? ' dropzone--over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        >
          <span className="dropzone__icon">
            <Images size={36} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <strong>{t("Vælg billeder")}</strong>
          <span className="muted small">{t("Træk dem hertil, eller klik for at vælge – gerne mange på én gang")}</span>
          <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => start(e.target.files)} />
        </div>
      )}

      {(phase === 'reading' || phase === 'locating' || phase === 'importing') && (
        <div className="card import-progress">
          <strong>
            {phase === 'reading' && t("Læser billeder… {0} af {1}", { 0: progress.done, 1: progress.total })}
            {phase === 'locating' && t("Finder stednavne… {0} af {1}", { 0: progress.done, 1: progress.total })}
            {phase === 'importing' && t("Uploader billeder… {0} af {1}", { 0: progress.done, 1: progress.total })}
          </strong>
          <div className="progress progress--world">
            <div className="progress__bar" style={{ width: `${pct}%` }} />
          </div>
          <span className="muted small">
            {phase === 'locating' && t("Stednavne slås op hos OpenStreetMap – ét i sekundet.")}
            {phase === 'importing' && t("Luk ikke siden, før importen er færdig.")}
          </span>
        </div>
      )}

      {phase === 'review' && (
        <>
          <p className="import-summary">
            {t("Vi fandt")} <strong>{plural(groups.filter((g) => g.lat !== null).length, 'sted', 'steder')}</strong> {t('i')}{' '}
            {plural(groups.reduce((n, g) => n + g.photos.length, 0), 'billede', 'billeder')}{t(". Tjek forslagene og tryk importér.")}
          </p>

          <div className="import-groups">
            {groups.map((g) => {
              const plan = plans[g.id];
              const options = placesByDistance(g, places);
              const shown = g.photos.slice(0, 8);
              return (
                <article key={g.id} className={`card import-group${plan.target ? '' : ' import-group--off'}`}>
                  <div className="import-group__photos">
                    {shown.map((p) => {
                      const url = preview(p);
                      return url ? (
                        <img key={p.id} src={url} alt="" loading="lazy" />
                      ) : (
                        <span key={p.id} className="import-group__heic" title={p.file.name}>
                          📷
                        </span>
                      );
                    })}
                    {g.photos.length > shown.length && <span className="import-group__more">+{g.photos.length - shown.length}</span>}
                  </div>

                  <div className="import-group__info">
                    <strong>
                      {g.lat === null
                        ? t("❓ Billeder uden GPS-position")
                        : `${flagEmoji(plan.target === 'new' ? plan.country_code : places.find((p) => p.id === plan.target)?.country_code)} ${
                            plan.target === 'new'
                              ? plan.name || t('Ukendt sted')
                              : (places.find((p) => p.id === plan.target)?.name ?? t('Springes over'))
                          }`}
                    </strong>
                    <span className="muted small">
                      {[plural(g.photos.length, 'billede', 'billeder'), formatPeriod(g.from, g.to)].filter(Boolean).join(' · ')}
                    </span>
                    {g.lat === null && (
                      <span className="muted small">{t("Vælg hvilket sted de hører til – eller spring dem over.")}</span>
                    )}
                  </div>

                  <div className="import-group__controls">
                    <select value={plan.target} onChange={(e) => chooseTarget(g, e.target.value)} aria-label={t("Hvor skal billederne hen?")}>
                      <option value="">{t("🚫 Spring over")}</option>
                      {g.lat !== null && <option value="new">{t("➕ Nyt sted")}</option>}
                      <optgroup label={t("Dine steder")}>
                        {options.map(({ place, km }) => (
                          <option key={place.id} value={place.id}>
                            {flagEmoji(place.country_code)} {place.name}
                            {km !== null ? ` (${km < 1 ? 'samme sted' : t('{0} væk', { 0: formatKm(km) })})` : ''}
                            {place.status === 'wishlist' ? t(" – ønske") : ''}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    {plan.target === 'new' && (
                      <input
                        value={plan.name}
                        maxLength={200}
                        placeholder={t("Navn på stedet")}
                        onChange={(e) => setPlan(g.id, { name: e.target.value })}
                        aria-label={t("Navn på det nye sted")}
                      />
                    )}
                    {plan.target && plan.target !== 'new' && (
                      <span className="small muted">{t("Billederne lægges på det eksisterende sted.")}</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="card import-footer">
            <label className="form">
              <span className="form__label">{t("Saml de importerede steder i en rejse (valgfrit)")}</span>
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
              <input
                placeholder={t("Fx Sommerferie 2024")}
                maxLength={120}
                value={newTripName}
                onChange={(e) => setNewTripName(e.target.value)}
                aria-label={t("Navn på den nye rejse")}
              />
            )}
            {noGps && !plans[noGps.id]?.target && (
              <p className="muted small">
                {plural(noGps.photos.length, 'billede', 'billeder')} {t("uden GPS springes over, medmindre du vælger et sted til dem.")}
              </p>
            )}
            <div className="form__actions">
              <button
                className="btn"
                onClick={() => {
                  setGroups([]);
                  setPhase('pick');
                }}
              >
                {t("Start forfra")}
              </button>
              <button className="btn btn--primary" onClick={runImport} disabled={photoCount === 0}>
                {t("Importér")} {plural(photoCount, 'billede', 'billeder')}
              </button>
            </div>
          </div>
        </>
      )}

      {phase === 'done' && (
        <div className="card">
          <SectionTitle icon={PartyPopper}>{t("Importen er færdig")}</SectionTitle>
          <ul className="rank">
            {results.map((r) => (
              <li key={r.placeId}>
                <Link to={`/sted/${r.placeId}`}>
                  {flagEmoji(r.countryCode)} {r.name}
                </Link>
                <span className="muted small">
                  {r.created ? t("nyt sted · ") : ''}
                  {plural(r.photos, 'billede', 'billeder')}
                </span>
              </li>
            ))}
          </ul>
          {failures.length > 0 && (
            <div className="alert alert--error">
              {t("Noget gik galt undervejs:")}
              <ul>
                {failures.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="form__actions">
            <button
              className="btn"
              onClick={() => {
                setGroups([]);
                setResults([]);
                setFailures([]);
                listPlaces().then(setPlaces).catch(() => undefined);
                setPhase('pick');
              }}
            >
              {t("Importér flere")}
            </button>
            <Link to="/" className="btn btn--primary">
              {t("Se kortet")}
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

type Source = 'billeder' | 'google';

export default function ImportPage() {
  const [params, setParams] = useSearchParams();
  const source: Source = params.get('kilde') === 'google' ? 'google' : 'billeder';
  return (
    <div className="page page--medium">
      <Link to="/" className="back">
        <ArrowLeft size={16} aria-hidden="true" /> {t("Tilbage til kortet")}
      </Link>
      <PageTitle icon={source === 'google' ? History : Images}>{t("Importér")}</PageTitle>
      <div className="segmented import-tabs" role="tablist" aria-label={t("Hvad vil du importere?")}>
        <button role="tab" aria-selected={source === 'billeder'} className={source === 'billeder' ? 'on' : ''} onClick={() => setParams({})}>
          <Images size={16} aria-hidden="true" /> {t("Billeder")}
        </button>
        <button
          role="tab"
          aria-selected={source === 'google'}
          className={source === 'google' ? 'on' : ''}
          onClick={() => setParams({ kilde: 'google' })}
        >
          <History size={16} aria-hidden="true" /> {t("Google Maps-historik")}
        </button>
      </div>
      {source === 'google' ? <GoogleImport /> : <PhotoImport />}
    </div>
  );
}
