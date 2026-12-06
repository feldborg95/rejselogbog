// Rejsefilm: en fuldskærmsvisning af en rejse eller et år – kortet flyver fra stop til stop,
// billederne glider langsomt ind, og dagbogen fortæller undervejs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, RotateCcw, X } from 'lucide-react';
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { errorMessage, getTrip, listJournal, listPhotos, listPlaces } from '../lib/api';
import { loadSharedTrip } from '../lib/share';
import { arcPath } from '../lib/arc';
import { buildSlides, shorten, type FilmEntry, type FilmPhoto, type FilmStop, type Slide } from '../lib/film';
import { flagEmoji } from '../lib/geocode';
import { formatDay, formatPeriod, plural } from '../lib/format';
import { dayNumber } from '../lib/journal';
import { chronological, formatKm, routeKm, span } from '../lib/travel';
import { t } from '../i18n';

interface Film {
  title: string;
  subtitle: string;
  stops: FilmStop[];
  slides: Slide[];
  covers: Map<string, string | null>;
  start: string | null;
  end: string | null;
  backTo: string;
  photoCount: number;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Byg filmen ud fra stoppene (i rækkefølge), deres billeder og dagbog */
function makeFilm(
  title: string,
  stops: FilmStop[],
  photos: Map<string, FilmPhoto[]>,
  entries: Map<string, FilmEntry[]>,
  fallbackCovers: Map<string, string | null>,
  backTo: string,
): Film {
  const sp = span(stops as Parameters<typeof span>[0]);
  const countries = new Set(stops.map((s) => s.country_code).filter(Boolean)).size;
  return {
    title,
    subtitle: [formatPeriod(sp.from, sp.to), plural(stops.length, 'stop', 'stop'), countries ? plural(countries, 'land', 'lande') : '']
      .filter(Boolean)
      .join(' · '),
    stops,
    slides: buildSlides(stops, photos, entries),
    covers: new Map(stops.map((s) => [s.id, photos.get(s.id)?.[0]?.url ?? fallbackCovers.get(s.id) ?? null])),
    start: sp.from,
    end: sp.to,
    backTo,
    photoCount: [...photos.values()].reduce((n, l) => n + l.length, 0),
  };
}

/** En delt rejse (via hemmeligt link) som film */
async function loadSharedFilm(token: string): Promise<Film> {
  const shared = await loadSharedTrip(token);
  const stops = shared.places;
  const photos = new Map(stops.map((p) => [p.id, p.photos.map((ph) => ({ id: ph.id, url: ph.url, caption: ph.caption, taken_at: ph.taken_at }))]));
  const entries = new Map(stops.map((p) => [p.id, p.journal]));
  return makeFilm(shared.trip.name, stops, photos, entries, new Map(), `/delt/${token}`);
}

/** Hent alt til filmen: steder, op til et antal billeder pr. sted og dagbogen */
async function loadFilm(tripId: string | undefined, year: string | undefined): Promise<Film> {
  const all = await listPlaces();
  let title = '';
  let picked = all.filter((p) => p.status === 'visited');
  let backTo = '/';
  if (tripId) {
    const trip = await getTrip(tripId);
    title = trip.name;
    picked = picked.filter((p) => p.trip_id === tripId);
    backTo = `/rejser/${tripId}`;
  } else if (year) {
    title = t('Dit rejseår {0}', { 0: year });
    picked = picked.filter((p) => p.visited_from?.startsWith(year));
    backTo = `/rejsear/${year}`;
  }
  const stops = chronological(picked);
  const [photoLists, journal] = await Promise.all([
    Promise.all(stops.map((s) => (s.photo_count ? listPhotos(s.id).catch(() => []) : Promise.resolve([])))),
    listJournal(stops.map((s) => s.id)).catch(() => []),
  ]);
  const photos = new Map<string, FilmPhoto[]>();
  stops.forEach((s, i) => photos.set(s.id, photoLists[i].map((p) => ({ id: p.id, url: p.url, caption: p.caption, taken_at: p.taken_at }))));
  const entries = new Map<string, FilmEntry[]>();
  for (const e of journal) entries.set(e.place_id, [...(entries.get(e.place_id) ?? []), e]);
  return makeFilm(title, stops, photos, entries, new Map(stops.map((s) => [s.id, s.cover_url])), backTo);
}

/** Kortet bag filmen: flyver til det aktuelle stop og tegner ruten, så langt vi er nået */
function FilmMap({ stops, current }: { stops: FilmStop[]; current: number }) {
  const travelled = useMemo(() => arcPath(stops.slice(0, Math.max(1, current + 1))), [stops, current]);
  const all = useMemo(() => arcPath(stops), [stops]);
  return (
    <MapContainer
      className="film__map"
      center={[stops[0]?.lat ?? 30, stops[0]?.lng ?? 10]}
      zoom={4}
      zoomControl={false}
      attributionControl={false}
      dragging={false}
      scrollWheelZoom={false}
      doubleClickZoom={false}
      keyboard={false}
      touchZoom={false}
      boxZoom={false}
    >
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
      {all.length > 1 && <Polyline positions={all} pathOptions={{ color: '#ffffff', weight: 3, opacity: 0.5, dashArray: '2 8', lineCap: 'round' }} />}
      {travelled.length > 1 && <Polyline positions={travelled} pathOptions={{ color: '#f97316', weight: 4, opacity: 0.95, lineCap: 'round' }} />}
      {stops.slice(0, current + 1).map((s, i) => (
        <CircleMarker
          key={s.id}
          center={[s.lat, s.lng]}
          radius={i === current ? 9 : 6}
          pathOptions={{ color: '#fff', weight: 3, fillColor: i === current ? '#f97316' : '#0f766e', fillOpacity: 1 }}
        />
      ))}
      <Fly stops={stops} current={current} />
    </MapContainer>
  );
}

function Fly({ stops, current }: { stops: FilmStop[]; current: number }) {
  const map = useMap();
  useEffect(() => {
    const stop = stops[current];
    if (!stop) {
      if (stops.length > 1) map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng])), { padding: [80, 80], maxZoom: 7, animate: false });
      return;
    }
    const prev = stops[current - 1];
    // Langt væk: zoom ud undervejs; tæt på: glid stille og roligt
    const zoom = prev ? 7 : 6;
    if (reducedMotion()) map.setView([stop.lat, stop.lng], zoom, { animate: false });
    else map.flyTo([stop.lat, stop.lng], zoom, { duration: 2.4 });
  }, [map, stops, current]);
  return null;
}

export default function FilmPage() {
  const { id, year, token } = useParams();
  const navigate = useNavigate();
  const [film, setFilm] = useState<Film | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [chrome, setChrome] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    (token ? loadSharedFilm(token) : loadFilm(id, year))
      .then((f) => alive && setFilm(f))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [id, year, token]);

  const slides = film?.slides ?? [];
  const slide = slides[index];
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    if (film) navigate(film.backTo);
    else navigate(-1);
  }, [navigate, film]);

  const go = useCallback(
    (i: number) => {
      elapsed.current = 0;
      setIndex(Math.max(0, Math.min(slides.length - 1, i)));
    },
    [slides.length],
  );

  // Uret: tæller den aktuelle scenes tid op (og pauser), opdaterer fremdriften uden at tegne alt om
  useEffect(() => {
    if (!slide || !playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      elapsed.current += now - last;
      last = now;
      const progress = Math.min(1, elapsed.current / slide.duration);
      if (bar.current) bar.current.style.width = `${progress * 100}%`;
      if (progress >= 1) {
        if (index < slides.length - 1) go(index + 1);
        else setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [slide, playing, index, slides.length, go]);

  useEffect(() => {
    if (bar.current) bar.current.style.width = '0%';
  }, [index]);

  // Hent næste billede i forvejen, så det er klar
  useEffect(() => {
    const next = slides.slice(index + 1, index + 3).find((s) => s.kind === 'photo');
    if (next?.kind === 'photo') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = next.photo.url;
    }
  }, [slides, index]);

  // Knapperne gemmer sig, når man ser filmen
  useEffect(() => {
    if (!chrome || !playing) return;
    const timer = window.setTimeout(() => setChrome(false), 2800);
    return () => window.clearTimeout(timer);
  }, [chrome, playing, index]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => undefined);
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const restart = useCallback(() => {
    go(0);
    setPlaying(true);
  }, [go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      setChrome(true);
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        if (index === slides.length - 1 && !playing) restart();
        else setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'f') toggleFullscreen();
      else if (e.key === 'Escape' && !document.fullscreenElement) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, slides.length, playing, go, close, toggleFullscreen, restart]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const currentStop = slide && 'stop' in slide ? slide.stop : slide?.kind === 'outro' ? (film?.stops.length ?? 1) - 1 : -1;
  const stop = film && currentStop >= 0 ? film.stops[currentStop] : null;
  const ended = index === slides.length - 1 && !playing;

  const content = (
    <div
      ref={root}
      className={`film${chrome ? ' film--chrome' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={film ? t('Rejsefilm: {0}', { 0: film.title }) : t('Rejsefilm')}
      onMouseMove={() => setChrome(true)}
      onTouchStart={() => setChrome(true)}
    >
      {error && (
        <div className="film__center">
          <p>{error}</p>
          <button className="btn" onClick={close}>
            {t('Luk')}
          </button>
        </div>
      )}
      {!film && !error && <div className="film__center film__loading">{t('Gør filmen klar…')}</div>}
      {film && film.stops.length === 0 && (
        <div className="film__center">
          <p>{t('Der er ingen besøgte steder at vise endnu.')}</p>
          <button className="btn" onClick={close}>
            {t('Luk')}
          </button>
        </div>
      )}

      {film && film.stops.length > 0 && slide && (
        <>
          <div className={`film__layer film__layer--map${slide.kind === 'map' ? ' is-on' : ''}`} aria-hidden="true">
            <FilmMap stops={film.stops} current={slide.kind === 'intro' ? -1 : currentStop} />
          </div>

          <div className="film__stage" aria-live="polite">
            {slide.kind === 'intro' && (
              <div key={index} className="film__scene film__scene--title">
                {film.covers.get(film.stops[0].id) && <img className="film__bg" crossOrigin="anonymous" src={film.covers.get(film.stops[0].id)!} alt="" />}
                <div className="film__title">
                  <span className="film__flags">{[...new Set(film.stops.map((s) => flagEmoji(s.country_code)))].join(' ')}</span>
                  <h1>{film.title}</h1>
                  <p>{film.subtitle}</p>
                </div>
              </div>
            )}

            {slide.kind === 'map' && stop && (
              <div key={index} className="film__scene film__scene--map">
                <div className="film__label">
                  {dayNumber(film.start, stop.visited_from ?? '', film.end) && (
                    <span className="film__eyebrow">{t('Dag {0}', { 0: dayNumber(film.start, stop.visited_from!, film.end) })}</span>
                  )}
                  <strong>
                    {flagEmoji(stop.country_code)} {stop.name}
                  </strong>
                  <span>{formatPeriod(stop.visited_from, stop.visited_to)}</span>
                </div>
              </div>
            )}

            {slide.kind === 'photo' && (
              <div key={index} className="film__scene film__scene--photo">
                <img className="film__bg" crossOrigin="anonymous" src={slide.photo.url} alt="" />
                <img
                  className={`film__photo film__photo--kb${slide.variant}`}
                  style={{ animationDuration: `${slide.duration + 600}ms` }}
                  crossOrigin="anonymous"
                  src={slide.photo.url}
                  alt={slide.photo.caption ?? ''}
                />
                <div className="film__caption">
                  {slide.photo.caption && <p>{slide.photo.caption}</p>}
                  {stop && (
                    <span>
                      {flagEmoji(stop.country_code)} {stop.name}
                    </span>
                  )}
                </div>
              </div>
            )}

            {slide.kind === 'text' && (
              <div key={index} className="film__scene film__scene--text">
                {slide.background && <img className="film__bg" crossOrigin="anonymous" src={slide.background} alt="" />}
                <figure className="film__quote">
                  <figcaption>
                    {dayNumber(film.start, slide.entry.entry_date, film.end) && <span className="film__eyebrow">{t('Dag {0}', { 0: dayNumber(film.start, slide.entry.entry_date, film.end) })}</span>}
                    <span>{formatDay(slide.entry.entry_date)}</span>
                  </figcaption>
                  <blockquote>{shorten(slide.entry.body)}</blockquote>
                </figure>
              </div>
            )}

            {slide.kind === 'outro' && (
              <div key={index} className="film__scene film__scene--title">
                {film.covers.get(film.stops[film.stops.length - 1].id) && (
                  <img className="film__bg" crossOrigin="anonymous" src={film.covers.get(film.stops[film.stops.length - 1].id)!} alt="" />
                )}
                <div className="film__title">
                  <h1>{film.title}</h1>
                  <ul className="film__stats">
                    <li>
                      <strong>{film.stops.length}</strong> {film.stops.length === 1 ? t('stop') : t('stop')}
                    </li>
                    <li>
                      <strong>{new Set(film.stops.map((s) => s.country_code).filter(Boolean)).size}</strong> {t('lande')}
                    </li>
                    {routeKm(film.stops) > 0 && (
                      <li>
                        <strong>{formatKm(routeKm(film.stops))}</strong>
                      </li>
                    )}
                    {film.photoCount > 0 && (
                      <li>
                        <strong>{film.photoCount}</strong> {film.photoCount === 1 ? t('billede') : t('billeder')}
                      </li>
                    )}
                  </ul>
                  {ended && (
                    <div className="film__end">
                      <button className="btn btn--primary" onClick={restart}>
                        <RotateCcw size={16} aria-hidden="true" /> {t('Se igen')}
                      </button>
                      <button className="btn" onClick={close}>
                        {t('Luk')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Fremdrift øverst, én streg pr. scene (som "stories") */}
          <div className="film__progress" aria-hidden="true">
            {slides.map((_, i) => (
              <span key={i} className={i < index ? 'done' : ''}>
                {i === index && <span ref={bar} className="film__fill" />}
              </span>
            ))}
          </div>

          <div className="film__controls">
            <button onClick={() => go(index - 1)} disabled={index === 0} aria-label={t('Forrige')}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button className="film__play" onClick={() => (ended ? restart() : setPlaying((p) => !p))} aria-label={playing ? t('Pause') : t('Afspil')}>
              {playing ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
            </button>
            <button onClick={() => go(index + 1)} disabled={index === slides.length - 1} aria-label={t('Næste')}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
            {document.fullscreenEnabled && (
              <button onClick={toggleFullscreen} aria-label={fullscreen ? t('Afslut fuld skærm') : t('Fuld skærm')}>
                {fullscreen ? <Minimize size={20} aria-hidden="true" /> : <Maximize size={20} aria-hidden="true" />}
              </button>
            )}
          </div>
        </>
      )}

      <button className="film__close" onClick={close} aria-label={t('Luk filmen')}>
        <X size={24} aria-hidden="true" />
      </button>
    </div>
  );

  return createPortal(content, document.body);
}
