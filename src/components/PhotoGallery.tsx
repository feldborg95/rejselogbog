import { useCallback, useEffect, useState } from 'react';
import Modal from './Modal';
import { deletePhoto, errorMessage, savePhotoOrder, setCoverPhoto, updatePhotoCaption } from '../lib/api';
import type { PhotoWithUrl } from '../lib/types';
import { ArrowDownUp, Check, ChevronLeft, ChevronRight, ExternalLink, Star, Trash2 } from 'lucide-react';
import { toast } from '../lib/toast';

interface Props {
  photos: PhotoWithUrl[];
  onChange: (photos: PhotoWithUrl[]) => void;
  placeId: string;
  /** Stedets valgte forsidebillede (ellers er det første billede forside) */
  coverId: string | null;
  onCoverChange: (photoId: string | null) => void;
}

export default function PhotoGallery({ photos, onChange, placeId, coverId, onCoverChange }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [arranging, setArranging] = useState(false);
  const close = useCallback(() => setOpen(null), []);
  const effectiveCover = photos.some((p) => p.id === coverId) ? coverId : (photos[0]?.id ?? null);

  async function makeCover(photoId: string) {
    const before = coverId;
    onCoverChange(photoId);
    try {
      await setCoverPhoto(placeId, photoId);
      toast('Forsidebilledet er valgt');
    } catch (err) {
      onCoverChange(before);
      toast(errorMessage(err), 'error');
    }
  }

  async function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= photos.length) return;
    const before = photos;
    const next = [...photos];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
    try {
      await savePhotoOrder(next);
      // Husk de gemte positioner, så kun ændringer sendes næste gang
      onChange(next.map((p, i) => ({ ...p, sort_order: i })));
    } catch (err) {
      onChange(before);
      toast(errorMessage(err), 'error');
    }
  }

  if (photos.length === 0) {
    return <p className="muted empty">Ingen billeder endnu. Tilføj dine første minder ovenfor.</p>;
  }

  return (
    <>
      {photos.length > 1 && (
        <div className="gallery-tools">
          <button className={`btn btn--small${arranging ? ' btn--primary' : ''}`} onClick={() => setArranging((a) => !a)} aria-pressed={arranging}>
            {arranging ? <Check size={15} aria-hidden="true" /> : <ArrowDownUp size={15} aria-hidden="true" />}
            {arranging ? 'Færdig' : 'Arrangér billeder'}
          </button>
          {arranging && <span className="muted small">Flyt billederne, og vælg hvilket der skal være forside.</span>}
        </div>
      )}
      <div className={`gallery${arranging ? ' gallery--arranging' : ''}`}>
        {photos.map((p, i) => (
          <div key={p.id} className="gallery__cell">
            <button
              className="gallery__item"
              onClick={() => setOpen(i)}
              title={p.caption ?? undefined}
              aria-label={p.caption ? `Vis billede: ${p.caption}` : `Vis billede ${i + 1} af ${photos.length}`}
            >
              <img crossOrigin="anonymous" src={p.thumb_url || p.url} alt={p.caption ?? ''} loading="lazy" decoding="async" />
              {p.caption && <span className="gallery__caption">{p.caption}</span>}
            </button>
            {p.id === effectiveCover && photos.length > 1 && (
              <span className="gallery__badge">
                <Star size={12} aria-hidden="true" /> Forside
              </span>
            )}
            {arranging && (
              <div className="gallery__controls">
                <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Flyt billede ${i + 1} tilbage`}>
                  <ChevronLeft size={18} />
                </button>
                <button
                  className={`icon-btn${p.id === effectiveCover ? ' on' : ''}`}
                  onClick={() => makeCover(p.id)}
                  aria-pressed={p.id === effectiveCover}
                  aria-label={`Brug billede ${i + 1} som forsidebillede`}
                >
                  <Star size={17} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => move(i, 1)}
                  disabled={i === photos.length - 1}
                  aria-label={`Flyt billede ${i + 1} frem`}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {open !== null && photos[open] && (
        <Lightbox
          photos={photos}
          index={open}
          setIndex={setOpen}
          onClose={close}
          onChange={onChange}
          isCover={photos[open].id === effectiveCover}
          onMakeCover={() => makeCover(photos[open].id)}
        />
      )}
    </>
  );
}

interface LightboxProps {
  isCover: boolean;
  onMakeCover: () => void;
  photos: PhotoWithUrl[];
  index: number;
  setIndex: (i: number) => void;
  onClose: () => void;
  onChange: (photos: PhotoWithUrl[]) => void;
}

function Lightbox({ photos, index, setIndex, onClose, onChange, isCover, onMakeCover }: LightboxProps) {
  const photo = photos[index];
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCaption(photo.caption ?? '');
    setError(null);
  }, [photo]);

  const go = useCallback(
    (d: number) => setIndex((index + d + photos.length) % photos.length),
    [index, photos.length, setIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Swipe på mobil
  const [touchX, setTouchX] = useState<number | null>(null);

  async function saveCaption() {
    const value = caption.trim() || null;
    if (value === (photo.caption ?? null)) return;
    try {
      await updatePhotoCaption(photo.id, value);
      onChange(photos.map((p) => (p.id === photo.id ? { ...p, caption: value } : p)));
      toast('Billedteksten er gemt');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove() {
    if (!confirm('Slet dette billede? Det kan ikke fortrydes.')) return;
    setBusy(true);
    try {
      await deletePhoto(photo);
      const rest = photos.filter((p) => p.id !== photo.id);
      onChange(rest);
      toast('Billedet er slettet');
      if (rest.length === 0) onClose();
      else setIndex(Math.min(index, rest.length - 1));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} variant="fullscreen" title={`Billede ${index + 1} af ${photos.length}`}>
      <div
        className="lightbox"
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX === null) return;
          const dx = e.changedTouches[0].clientX - touchX;
          if (Math.abs(dx) > 50) go(dx > 0 ? -1 : 1);
          setTouchX(null);
        }}
      >
        {photos.length > 1 && (
          <button className="lightbox__nav lightbox__nav--prev" onClick={() => go(-1)} aria-label="Forrige">
            <ChevronLeft size={28} />
          </button>
        )}
        {/* Miniaturen vises med det samme som baggrund, mens det store billede hentes */}
        <img
          key={photo.id}
          crossOrigin="anonymous"
          src={photo.url}
          alt={photo.caption ?? ''}
          style={photo.thumb_url && photo.thumb_url !== photo.url ? { backgroundImage: `url(${photo.thumb_url})` } : undefined}
          className="lightbox__img"
          // Kendte mål giver pladsen med det samme, så miniaturen kan ses under indlæsning
          width={photo.width ?? undefined}
          height={photo.height ?? undefined}
        />
        {photos.length > 1 && (
          <button className="lightbox__nav lightbox__nav--next" onClick={() => go(1)} aria-label="Næste">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
      <div className="lightbox__bar">
        <input
          placeholder="Tilføj en billedtekst…"
          value={caption}
          maxLength={500}
          onChange={(e) => setCaption(e.target.value)}
          onBlur={saveCaption}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        {photos.length > 1 && (
          <button className="btn" onClick={onMakeCover} disabled={isCover} aria-pressed={isCover}>
            <Star size={16} aria-hidden="true" /> {isCover ? 'Forsidebillede' : 'Brug som forside'}
          </button>
        )}
        <a className="btn" href={photo.url} target="_blank" rel="noreferrer">
          <ExternalLink size={16} /> Åbn original
        </a>
        <button className="btn btn--danger" onClick={remove} disabled={busy}>
          <Trash2 size={16} /> {busy ? 'Sletter…' : 'Slet'}
        </button>
      </div>
      {error && <p className="alert alert--error">{error}</p>}
    </Modal>
  );
}
