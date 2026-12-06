import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { strFromU8, unzipSync } from 'fflate';
import { Check, FileJson, ShieldCheck } from 'lucide-react';
import { createPlace, createTrip, errorMessage, listPlaces } from '../lib/api';
import { useAccount } from '../lib/account';
import { flagEmoji, reverseGeocode } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { distanceKm } from '../lib/travel';
import { sleep } from '../lib/importer';
import { analyzeTimeline, looksLikeRawRecords, parseTimelineJson, tripName, type Stay, type TimelineAnalysis, type Visit } from '../lib/googleTimeline';
import type { PlaceSummary } from '../lib/types';
import { t } from '../i18n';

type Phase = 'pick' | 'reading' | 'locating' | 'review' | 'importing' | 'done';

interface StayPlan {
  include: boolean;
  name: string;
  country: string | null;
  country_code: string | null;
  /** Navn på et eksisterende sted, som opholdet ser ud til at være */
  existing: string | null;
}

const DAY = 86_400_000;

/** Er opholdet allerede i logbogen? (tæt på og med overlappende datoer) */
function findExisting(stay: Stay, places: PlaceSummary[]): PlaceSummary | null {
  const t = (d: string) => new Date(`${d}T12:00:00`).getTime();
  return (
    places.find(
      (p) =>
        p.status === 'visited' &&
        p.visited_from &&
        distanceKm(p, stay) <= 25 &&
        t(p.visited_from) - 3 * DAY <= t(stay.to) &&
        t(stay.from) - 3 * DAY <= t(p.visited_to ?? p.visited_from),
    ) ?? null
  );
}

/** Læs de relevante JSON-filer fra en Takeout-ZIP eller enkeltfiler */
async function readVisits(files: File[]): Promise<{ visits: Visit[]; rawOnly: boolean }> {
  const visits: Visit[] = [];
  let rawOnly = false;
  const handle = (text: string) => {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return;
    }
    const found = parseTimelineJson(json);
    if (!found.length && looksLikeRawRecords(json)) rawOnly = true;
    visits.push(...found);
  };
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      // Kun de filer, vi kan bruge – Records.json kan være flere hundrede MB
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (f) => /\.json$/i.test(f.name) && !/records\.json$/i.test(f.name) && /semantic|timeline|tidslinje|location/i.test(f.name),
      });
      for (const bytes of Object.values(entries)) handle(strFromU8(bytes));
    } else {
      handle(await file.text());
    }
  }
  return { visits, rawOnly: rawOnly && visits.length === 0 };
}

export default function GoogleImport() {
  const { settings } = useAccount();
  const input = useRef<HTMLInputElement>(null);
  const skip = useRef(false);
  const [phase, setPhase] = useState<Phase>('pick');
  const [error, setError] = useState<string | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [awayKm, setAwayKm] = useState(60);
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [plans, setPlans] = useState<Record<string, StayPlan>>({});
  const [tripNames, setTripNames] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ places: number; trips: number; failed: string[] } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const analysis: TimelineAnalysis | null = useMemo(() => (visits.length ? analyzeTimeline(visits, awayKm) : null), [visits, awayKm]);

  useEffect(() => {
    listPlaces().then(setPlaces).catch(() => setPlaces([]));
  }, []);

  // Advar, hvis man lukker siden midt i en import
  useEffect(() => {
    if (phase !== 'importing') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  async function start(list: FileList | File[] | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setError(null);
    setPhase('reading');
    try {
      const { visits: found, rawOnly } = await readVisits(files);
      if (!found.length) {
        setError(
          rawOnly
            ? t("Den fil indeholder kun rå GPS-punkter (Records.json). Vælg i stedet mappen \"Semantic Location History\" fra Takeout – eller den nye tidslinje-eksport fra telefonen.")
            : t("Vi fandt ingen besøg i filen. Er det den rigtige fil? Se vejledningen herunder."),
        );
        setPhase('pick');
        return;
      }
      setVisits(found);
      setPhase('review'); // planer laves i effekten herunder
    } catch (err) {
      setError(t("Filen kunne ikke læses: {0}", { 0: errorMessage(err) }));
      setPhase('pick');
    }
  }

  // Lav forslag, når analysen ændres (ny fil eller ny afstand)
  useEffect(() => {
    if (!analysis) return;
    const next: Record<string, StayPlan> = {};
    const names: Record<string, string> = {};
    for (const trip of analysis.trips) {
      for (const s of trip.stays) {
        const ex = findExisting(s, places);
        next[s.id] = plans[s.id] ?? {
          include: !ex,
          name: s.googleName ?? '',
          country: null,
          country_code: null,
          existing: ex ? ex.name : null,
        };
      }
      names[trip.id] = tripNames[trip.id] ?? '';
    }
    setPlans(next);
    setTripNames(names);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, places]);

  const allStays = useMemo(() => analysis?.trips.flatMap((t) => t.stays) ?? [], [analysis]);
  const needsLookup = allStays.filter((s) => plans[s.id]?.include && !plans[s.id]?.country_code);

  async function lookupNames() {
    if (!settings.lookupNames) return;
    skip.current = false;
    setPhase('locating');
    setProgress({ done: 0, total: needsLookup.length });
    // Samme by på flere rejser slås kun op én gang
    const cache = new Map<string, Awaited<ReturnType<typeof reverseGeocode>>>();
    let done = 0;
    for (const s of needsLookup) {
      if (skip.current) break;
      const key = `${s.lat.toFixed(1)},${s.lng.toFixed(1)}`;
      let geo = cache.get(key);
      if (geo === undefined) {
        try {
          geo = await reverseGeocode(s.lat, s.lng);
        } catch {
          geo = null;
        }
        cache.set(key, geo);
        await sleep(1100); // OpenStreetMap tillader ét opslag i sekundet
      }
      if (geo) {
        setPlans((cur) => ({
          ...cur,
          [s.id]: { ...cur[s.id], name: cur[s.id].name || geo!.name, country: geo!.country, country_code: geo!.countryCode },
        }));
      }
      setProgress({ done: ++done, total: needsLookup.length });
    }
    setPhase('review');
  }

  function setPlan(id: string, patch: Partial<StayPlan>) {
    setPlans((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }));
  }

  function defaultTripName(tripId: string) {
    const trip = analysis?.trips.find((t) => t.id === tripId);
    if (!trip) return '';
    return tripName(
      trip.stays.filter((s) => plans[s.id]?.include).map((s) => plans[s.id]?.country ?? null),
      trip.from,
    );
  }

  const chosen = allStays.filter((s) => plans[s.id]?.include);
  const fallbackName = (s: Stay) => `Sted ved ${s.lat.toFixed(2)}, ${s.lng.toFixed(2)}`;

  async function runImport() {
    if (!analysis) return;
    setPhase('importing');
    setProgress({ done: 0, total: chosen.length });
    const failed: string[] = [];
    let placesMade = 0;
    let tripsMade = 0;
    let done = 0;
    for (const trip of analysis.trips) {
      const stays = trip.stays.filter((s) => plans[s.id]?.include);
      if (!stays.length) continue;
      let tripId: string | null = null;
      // En rejse giver kun mening med mindst to steder
      if (stays.length >= 2) {
        try {
          tripId = (await createTrip(tripNames[trip.id]?.trim() || defaultTripName(trip.id))).id;
          tripsMade++;
        } catch (err) {
          failed.push(`Rejse: ${errorMessage(err)}`);
        }
      }
      for (const s of stays) {
        const plan = plans[s.id];
        try {
          await createPlace({
            name: plan.name.trim() || fallbackName(s),
            country: plan.country,
            country_code: plan.country_code,
            lat: s.lat,
            lng: s.lng,
            visited_from: s.from,
            visited_to: s.to !== s.from ? s.to : null,
            notes: null,
            trip_id: tripId,
            status: 'visited',
            rating: null,
            tags: [],
          });
          placesMade++;
        } catch (err) {
          failed.push(`${plan.name || fallbackName(s)}: ${errorMessage(err)}`);
        }
        setProgress({ done: ++done, total: chosen.length });
      }
    }
    setResult({ places: placesMade, trips: tripsMade, failed });
    setPhase('done');
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    start(e.dataTransfer.files);
  }

  // ─── Visning ─────────────────────────────────────────────────────────
  if (phase === 'pick' || phase === 'reading') {
    return (
      <>
        <div
          className={`dropzone dropzone--large${dragOver ? ' dropzone--over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => phase === 'pick' && input.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        >
          <span className="dropzone__icon">
            <FileJson size={36} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <strong>{phase === 'reading' ? t("Læser din historik…") : t("Vælg din Google Maps-historik")}</strong>
          <span className="muted small">{t("Timeline.json fra telefonen eller ZIP-filen fra Google Takeout")}</span>
          <input
            ref={input}
            type="file"
            accept=".json,.zip,application/json,application/zip"
            multiple
            hidden
            aria-label={t("Vælg historik-fil")}
            onChange={(e) => start(e.target.files)}
          />
        </div>
        {error && <p className="alert alert--error">{error}</p>}
        <p className="privacy-note">
          <ShieldCheck size={16} aria-hidden="true" /> {t("Filen læses kun her på din enhed og sendes ikke nogen steder hen. Kun midtpunktet af hvert fundet sted slås op hos OpenStreetMap for at finde navnet")}
          {settings.lookupNames ? t(" (kan slås fra under Profil → Privatliv)") : t(" – men det har du slået fra")}.
        </p>
        <details className="card howto">
          <summary>{t("Sådan henter du din historik fra Google")}</summary>
          <h3>{t("Android")}</h3>
          <ol>
            <li>
              {t("Åbn telefonens")} <strong>{t("Indstillinger → Placering → Placeringstjenester → Tidslinje")}</strong>
            </li>
            <li>
              {t("Tryk")} <strong>{t("Eksportér tidslinjedata")}</strong>{t(", og gem filen")} <code>Timeline.json</code>
            </li>
          </ol>
          <h3>{t("iPhone")}</h3>
          <ol>
            <li>
              {t("Åbn")} <strong>{t("Google Maps → dit profilbillede → Din tidslinje")}</strong>
            </li>
            <li>
              {t("Tryk")} <strong>{t("⋯ → Indstillinger for placering og privatliv → Eksportér tidslinjedata")}</strong>
            </li>
          </ol>
          <h3>{t("Ældre historik (før 2024)")}</h3>
          <ol>
            <li>
              {t("Gå til")} <strong>takeout.google.com</strong>{t(", vælg kun")} <strong>{t("Placeringshistorik (Tidslinje)")}</strong>{t(", og hent ZIP-filen")}
            </li>
            <li>{t("Vælg ZIP-filen her – vi finder selv de rigtige filer i den")}</li>
          </ol>
          <p className="muted small">
            {t("Har du ikke haft placeringshistorik slået til, findes der desværre ingen historik at hente.")}
          </p>
        </details>
      </>
    );
  }

  if (phase === 'locating' || phase === 'importing') {
    return (
      <div className="card import-progress">
        <strong>
          {phase === 'locating' ? t("Finder stednavne… {0} af {1}", { 0: progress.done, 1: progress.total }) : t("Opretter steder… {0} af {1}", { 0: progress.done, 1: progress.total })}
        </strong>
        <div className="progress progress--world">
          <div className="progress__bar" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
        </div>
        {phase === 'locating' ? (
          <span className="muted small">
            {t("OpenStreetMap tillader ét opslag i sekundet.")}{' '}
            <button className="link" onClick={() => (skip.current = true)}>
              {t("Spring resten over")}
            </button>
          </span>
        ) : (
          <span className="muted small">{t("Luk ikke siden, før importen er færdig.")}</span>
        )}
      </div>
    );
  }

  if (phase === 'done' && result) {
    return (
      <div className="card">
        <h2>{t("🎉 Din historik er importeret")}</h2>
        <p>
          {plural(result.places, 'sted', 'steder')} {t("og")} {plural(result.trips, 'rejse', 'rejser')} {t("er lagt i din logbog.")}
        </p>
        {result.failed.length > 0 && (
          <div className="alert alert--error">
            {t("Noget kunne ikke oprettes:")}
            <ul>
              {result.failed.slice(0, 10).map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="form__actions" style={{ justifyContent: 'flex-start' }}>
          <Link to="/" className="btn btn--primary">
            {t("Se kortet")}
          </Link>
          <Link to="/rejsear" className="btn">
            {t("Se dit rejseår")}
          </Link>
          <Link to="/tidslinje" className="btn">
            {t("Tidslinje")}
          </Link>
        </div>
      </div>
    );
  }

  // ─── Gennemsyn ───────────────────────────────────────────────────────
  if (!analysis) return null;
  const years = analysis.firstYear && analysis.lastYear && analysis.firstYear !== analysis.lastYear ? `${analysis.firstYear}–${analysis.lastYear}` : analysis.firstYear;

  return (
    <>
      <div className="card google-summary">
        <p>
          {t("Vi fandt")} <strong>{plural(analysis.trips.length, 'rejse', 'rejser')}</strong> {t("med")}{' '}
          <strong>{plural(allStays.length, 'sted', 'steder')}</strong> {t('i')} {plural(analysis.visits, 'besøg', 'besøg')} {t("fra")} {years}.
        </p>
        <label className="google-summary__distance">
          <span>{t("Tæl steder mindst")}</span>
          <select value={awayKm} onChange={(e) => setAwayKm(Number(e.target.value))} aria-label={t("Mindste afstand fra hjemmet")}>
            {[30, 60, 100, 200].map((km) => (
              <option key={km} value={km}>
                {km} {t("km")}
              </option>
            ))}
          </select>
          <span>{t("fra dit hjem som rejser")}</span>
        </label>
        {settings.lookupNames && needsLookup.length > 0 && (
          <div className="google-summary__lookup">
            <span className="muted small">
              {plural(needsLookup.length, 'sted', 'steder')} {t("mangler navn og land.")}
            </span>
            <button className="btn" onClick={lookupNames}>
              {t('Find navne (ca. {0} min.)', { 0: Math.ceil((needsLookup.length * 1.1) / 60) })}
            </button>
          </div>
        )}
        <div className="google-summary__select">
          <button className="link" onClick={() => allStays.forEach((s) => setPlan(s.id, { include: !plans[s.id]?.existing }))}>
            {t("Vælg alle nye")}
          </button>
          <button className="link" onClick={() => allStays.forEach((s) => setPlan(s.id, { include: false }))}>
            {t("Fravælg alle")}
          </button>
        </div>
      </div>

      <div className="google-trips">
        {analysis.trips.map((trip) => {
          const included = trip.stays.filter((s) => plans[s.id]?.include).length;
          return (
            <article key={trip.id} className={`card google-trip${included ? '' : ' google-trip--off'}`}>
              <header className="google-trip__head">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={included === trip.stays.length}
                    ref={(el) => {
                      if (el) el.indeterminate = included > 0 && included < trip.stays.length;
                    }}
                    onChange={(e) => trip.stays.forEach((s) => setPlan(s.id, { include: e.target.checked }))}
                    aria-label={t("Vælg hele rejsen {0}", { 0: formatPeriod(trip.from, trip.to) })}
                  />
                </label>
                <div className="google-trip__title">
                  {trip.stays.length > 1 ? (
                    <input
                      value={tripNames[trip.id] ?? ''}
                      placeholder={defaultTripName(trip.id)}
                      onChange={(e) => setTripNames((cur) => ({ ...cur, [trip.id]: e.target.value }))}
                      aria-label={t("Rejsens navn")}
                      maxLength={120}
                    />
                  ) : (
                    <strong>{t("Enkelt sted")}</strong>
                  )}
                  <span className="muted small">
                    {formatPeriod(trip.from, trip.to)} · {plural(trip.stays.length, 'sted', 'steder')}
                  </span>
                </div>
              </header>
              <ul className="google-stays">
                {trip.stays.map((s) => {
                  const plan = plans[s.id];
                  if (!plan) return null;
                  return (
                    <li key={s.id} className={plan.include ? '' : 'off'}>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={plan.include}
                          onChange={(e) => setPlan(s.id, { include: e.target.checked })}
                          aria-label={t("Medtag {0}", { 0: plan.name || fallbackName(s) })}
                        />
                      </label>
                      <span className="google-stays__flag" aria-hidden="true">
                        {plan.country_code ? flagEmoji(plan.country_code) : '📍'}
                      </span>
                      <input
                        className="google-stays__name"
                        value={plan.name}
                        placeholder={fallbackName(s)}
                        onChange={(e) => setPlan(s.id, { name: e.target.value })}
                        aria-label={t("Stedets navn")}
                        maxLength={200}
                      />
                      <span className="muted small google-stays__date">{formatPeriod(s.from, s.to)}</span>
                      {plan.existing && <span className="tag">Findes: {plan.existing}</span>}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </div>

      <div className="card import-footer">
        {analysis.trips.length === 0 && <p className="muted">{t("Ingen rejser fundet med den afstand. Prøv en mindre afstand.")}</p>}
        <div className="form__actions">
          <button
            className="btn"
            onClick={() => {
              setVisits([]);
              setPlans({});
              setPhase('pick');
            }}
          >
            {t("Start forfra")}
          </button>
          <button className="btn btn--primary" onClick={runImport} disabled={chosen.length === 0}>
            <Check size={16} aria-hidden="true" /> {t("Importér")} {plural(chosen.length, 'sted', 'steder')}
          </button>
        </div>
      </div>
    </>
  );
}
