// "Afspil dine rejser": stederne dukker op ét for ét i den rækkefølge, du har rejst.
import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { flagEmoji } from '../lib/geocode';
import { formatMonth } from '../lib/format';
import { formatKm, routeKm } from '../lib/travel';
import type { PlaceSummary } from '../lib/types';
import { locale, t } from '../i18n';

const SPEEDS = [1, 2, 4];
const STEP_MS = 1600;

/** Tilstanden for afspilningen – deles mellem kortet og kontrolpanelet */
export function usePlayback(stops: PlaceSummary[]) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(1);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!open || !playing) return;
    if (step >= stops.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep((s) => s + 1), STEP_MS / speed);
    return () => window.clearTimeout(timer);
  }, [open, playing, step, speed, stops.length]);

  const revealed = useMemo(() => (open ? stops.slice(0, step) : []), [open, stops, step]);

  return {
    open,
    playing,
    step,
    speed,
    revealed,
    current: open ? (stops[step - 1] ?? null) : null,
    total: stops.length,
    start() {
      setStep(1);
      setOpen(true);
      setPlaying(true);
    },
    close() {
      setOpen(false);
      setPlaying(false);
    },
    toggle() {
      if (step >= stops.length) setStep(1);
      setPlaying((p) => !p);
    },
    restart() {
      setStep(1);
      setPlaying(true);
    },
    seek(n: number) {
      setStep(Math.max(1, Math.min(stops.length, n)));
      setPlaying(false);
    },
    nextSpeed() {
      setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]);
    },
  };
}

export type Playback = ReturnType<typeof usePlayback>;

export default function TravelPlayer({ playback, skipHome }: { playback: Playback; skipHome: string | null }) {
  const { revealed, current, step, total, playing, speed } = playback;
  const close = playback.close;

  const counts = useMemo(() => {
    const countries = new Set(revealed.map((p) => p.country_code).filter((c) => c && c !== skipHome));
    return { countries: countries.size, places: revealed.length, km: routeKm(revealed) };
  }, [revealed, skipHome]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  if (!current) return null;
  const n = (v: number) => v.toLocaleString(locale());

  return (
    <section className="player" aria-label={t('Afspil dine rejser')}>
      <div className="player__now" aria-live="polite">
        {current.cover_url ? (
          <img key={current.id} className="player__img" crossOrigin="anonymous" src={current.cover_url} alt="" />
        ) : (
          <span key={current.id} className="player__img player__img--flag" aria-hidden="true">
            {flagEmoji(current.country_code) || '📍'}
          </span>
        )}
        <div className="player__text">
          <span className="player__date">{current.visited_from ? formatMonth(current.visited_from) : ''}</span>
          <strong>
            {flagEmoji(current.country_code)} {current.name}
          </strong>
        </div>
        <button className="icon-btn player__close" onClick={close} aria-label={t('Luk')}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="player__stats" aria-hidden="true">
        <span>
          <strong>{n(counts.countries)}</strong> {counts.countries === 1 ? t('land') : t('lande')}
        </span>
        <span>
          <strong>{n(counts.places)}</strong> {counts.places === 1 ? t('sted') : t('steder')}
        </span>
        <span>
          <strong>{formatKm(counts.km)}</strong>
        </span>
      </div>

      <div className="player__controls">
        <button className="player__btn player__btn--main" onClick={playback.toggle} aria-label={playing ? t('Pause') : t('Afspil')}>
          {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
        <button className="player__btn" onClick={playback.restart} aria-label={t('Forfra')}>
          <RotateCcw size={16} aria-hidden="true" />
        </button>
        <input
          type="range"
          className="player__range"
          min={1}
          max={total}
          value={step}
          onChange={(e) => playback.seek(Number(e.target.value))}
          aria-label={t('Tidspunkt')}
          aria-valuetext={`${current.visited_from ? formatMonth(current.visited_from) : ''} – ${current.name}`}
        />
        <span className="player__count small">
          {n(step)}/{n(total)}
        </span>
        <button className="player__btn player__speed" onClick={playback.nextSpeed} aria-label={t('Hastighed: {0}×', { 0: speed })}>
          {speed}×
        </button>
      </div>
    </section>
  );
}
