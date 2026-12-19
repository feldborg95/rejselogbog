import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from '../lib/toast';
import { ArrowLeft, MapPin, Pencil, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Modal from '../components/Modal';
import { PageSkeleton } from '../components/Skeleton';
import PlaceForm from '../components/PlaceForm';
import PhotoUploader from '../components/PhotoUploader';
import PhotoGallery from '../components/PhotoGallery';
import WorldMap from '../components/WorldMap';
import StarRating from '../components/StarRating';
import Journal from '../components/Journal';
import Checklist from '../components/Checklist';
import { daysUntil, todayIso } from '../lib/planned';
import { deletePlace, errorMessage, getPlace, getTrip, listPhotos, patchPlace, resolveSyncedId, updatePlace, type UploadedPhoto } from '../lib/api';
import { isLocalId } from '../lib/outboxModel';
import { dayRange } from '../lib/exif';
import { distanceKm } from '../lib/travel';
import { tagLabel } from '../lib/travel';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, nights, plural } from '../lib/format';
import type { PhotoWithUrl, Place, PlaceInput, Trip } from '../lib/types';
import { t } from '../i18n';

function toInput(p: Place): PlaceInput {
  const { name, country, country_code, lat, lng, visited_from, visited_to, notes, trip_id, status, rating, tags } = p;
  return { name, country, country_code, lat, lng, visited_from, visited_to, notes, trip_id, status, rating, tags };
}

export default function PlacePage() {
  const { id = '' } = useParams();
  const user = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const justCreated = (location.state as { justCreated?: boolean } | null)?.justCreated;

  const [place, setPlace] = useState<Place | null>(null);
  const [photos, setPhotos] = useState<PhotoWithUrl[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  /** Værdierne redigeringsformularen åbnes med – null = lukket */
  const [editInitial, setEditInitial] = useState<PlaceInput | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPlace(null);
    setError(null);
    Promise.all([getPlace(id), listPhotos(id)])
      .then(([p, ph]) => {
        if (cancelled) return;
        setPlace(p);
        setPhotos(ph);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Når ændringer lavet uden net er sendt: skift til stedets rigtige adresse og hent det friske
  useEffect(() => {
    const onSynced = () => {
      const real = isLocalId(id) ? resolveSyncedId(id) : null;
      if (real) navigate(`/sted/${real}`, { replace: true });
      else if (!isLocalId(id)) listPhotos(id).then(setPhotos).catch(() => undefined);
    };
    window.addEventListener('rejselogbog:synced', onSynced);
    return () => window.removeEventListener('rejselogbog:synced', onSynced);
  }, [id, navigate]);

  // Hent navnet på rejsen, stedet hører til
  const tripId = place?.trip_id ?? null;
  useEffect(() => {
    setTrip(null);
    if (tripId) getTrip(tripId).then(setTrip).catch(() => setTrip(null));
  }, [tripId]);

  const closeEdit = useCallback(() => setEditInitial(null), []);
  const edit = () => place && setEditInitial(toInput(place));
  // Fra ønskeliste til besøgt: åbn formularen med status "besøgt", så datoer og stjerner kan udfyldes
  const markVisited = () =>
    place &&
    setEditInitial({
      ...toInput(place),
      status: 'visited',
      // Udfyld datoer fra billederne, hvis stedet ikke har nogen
      visited_from: place.visited_from ?? photoRange.from,
      visited_to: place.visited_to ?? photoRange.to,
    });
  // Billeder med GPS langt fra stedet – så kan vi foreslå import i stedet
  const [farAway, setFarAway] = useState(0);
  const [dismissDates, setDismissDates] = useState(false);
  const onUploaded = useCallback(
    (photo: UploadedPhoto) => {
      const { meta, ...rest } = photo;
      setPhotos((list) => [...list, rest]);
      if (place && meta.lat !== null && meta.lng !== null && distanceKm(place, { lat: meta.lat, lng: meta.lng }) > 100) {
        setFarAway((n) => n + 1);
      }
    },
    [place],
  );

  // Datoforslag ud fra billedernes optagelsestidspunkt
  const photoRange = useMemo(() => dayRange(photos.map((p) => (p.taken_at ? new Date(p.taken_at) : null))), [photos]);
  const dateSuggestion = useMemo(() => {
    if (!place || !photoRange.from || !photoRange.to) return null;
    const curFrom = place.visited_from;
    const curTo = place.visited_to ?? place.visited_from;
    const from = curFrom && curFrom < photoRange.from ? curFrom : photoRange.from;
    const to = curTo && curTo > photoRange.to ? curTo : photoRange.to;
    if (from === curFrom && to === curTo) return null; // datoerne passer allerede
    return { from, to, extend: Boolean(curFrom) };
  }, [place, photoRange]);

  async function applyDates() {
    if (!dateSuggestion) return;
    try {
      setPlace(await patchPlace(id, { visited_from: dateSuggestion.from, visited_to: dateSuggestion.to }));
      toast(t("Datoerne er opdateret"));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const mapPlaces = useMemo(() => (place ? [{ ...place, photo_count: 0, cover_url: null }] : []), [place]);

  async function save(values: PlaceInput) {
    const updated = await updatePlace(id, values);
    setPlace(updated);
    toast(place?.status === 'wishlist' && updated.status === 'visited' ? t("Flyttet til dine besøgte steder 🎉") : t("Stedet er gemt"));
    setEditInitial(null);
  }

  async function remove() {
    const msg = photos.length
      ? t('Slet "{0}" og {1}? Det kan ikke fortrydes.', { 0: place?.name, 1: plural(photos.length, 'billede', 'billeder') })
      : t('Slet "{0}"?', { 0: place?.name });
    if (!confirm(msg)) return;
    setDeleting(true);
    try {
      await deletePlace(id);
      toast(t("Stedet er slettet"));
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setDeleting(false);
    }
  }

  if (error && !place) {
    return (
      <div className="page">
        <Link to="/" className="back">
          <ArrowLeft size={16} aria-hidden="true" /> {t("Tilbage til kortet")}
        </Link>
        <p className="alert alert--error">{t("Stedet kunne ikke hentes:")} {error}</p>
      </div>
    );
  }

  if (!place) return <PageSkeleton />;

  const wish = place.status === 'wishlist';
  const period = formatPeriod(place.visited_from, place.visited_to);
  const n = nights(place.visited_from, place.visited_to);

  return (
    <div className="page">
      <Link to="/" className="back">
        <ArrowLeft size={16} aria-hidden="true" /> {t("Tilbage til kortet")}
      </Link>

      <header className="place-header">
        <div>
          <h1 style={{ viewTransitionName: 'place-title' }}>
            <span className="place-header__flag">{flagEmoji(place.country_code)}</span> {place.name}
          </h1>
          <p className="muted">
            {[place.country, period, n ? plural(n, 'nat', 'nætter') : ''].filter(Boolean).join(' · ') || t("Ingen dato")}
          </p>
          <div className="place-header__meta">
            {wish && <span className="tag tag--wish">{t("⭐ Ønskeliste")}</span>}
            {wish && place.visited_from && daysUntil(place.visited_from, todayIso()) > 0 && (
              <span className="tag tag--planned">
                {daysUntil(place.visited_from, todayIso()) === 1 ? t('✈️ I morgen!') : t('✈️ Om {0} dage', { 0: daysUntil(place.visited_from, todayIso()) })}
              </span>
            )}
            <StarRating value={place.rating} />
            {trip && (
              <Link to={`/rejser/${trip.id}`} className="tag tag--trip">
                🧳 {trip.name}
              </Link>
            )}
            {place.tags.map((t) => (
              <span key={t} className="chip chip--static chip--small">
                {tagLabel(t)}
              </span>
            ))}
          </div>
        </div>
        <div className="place-header__actions">
          <button className="btn" onClick={edit}>
            <Pencil size={16} aria-hidden="true" /> {t("Redigér")}
          </button>
          <button className="btn btn--danger" onClick={remove} disabled={deleting}>
            <Trash2 size={16} aria-hidden="true" /> {deleting ? t("Sletter…") : t("Slet")}
          </button>
        </div>
      </header>

      {justCreated && photos.length === 0 && (
        <p className="alert alert--success">
          {wish
            ? t("⭐ Stedet er føjet til din ønskeliste. God fornøjelse med drømmeriet!")
            : t("📍 Stedet er gemt! Tilføj nu nogle billeder fra turen.")}
        </p>
      )}
      {wish && (
        <div className="wish-banner">
          <span>
            <strong>{t("Har du været her nu?")}</strong>
            <span className="muted small block">{t("Flyt stedet fra ønskelisten over til dine besøgte steder.")}</span>
          </span>
          <button className="btn btn--primary" onClick={markVisited}>
            <MapPin size={16} aria-hidden="true" /> {t("Jeg har været her!")}
          </button>
        </div>
      )}
      {error && <p className="alert alert--error">{error}</p>}
      {isLocalId(place.id) && (
        <p className="alert alert--info pending-note">{t('⏳ Stedet er gemt på enheden og sendes, så snart du er online igen.')}</p>
      )}

      {!wish && dateSuggestion && !dismissDates && (
        <div className="suggest-banner">
          <span>
            {t("📅 Dine billeder er taget")} <strong>{formatPeriod(photoRange.from, photoRange.to)}</strong>.{' '}
            {dateSuggestion.extend
              ? t("Vil du udvide stedets datoer til {0}?", { 0: formatPeriod(dateSuggestion.from, dateSuggestion.to) })
              : t("Vil du bruge det som datoer for besøget?")}
          </span>
          <span className="suggest-banner__actions">
            <button className="btn btn--primary" onClick={applyDates}>
              {t("Brug datoerne")}
            </button>
            <button className="btn" onClick={() => setDismissDates(true)}>
              {t("Nej tak")}
            </button>
          </span>
        </div>
      )}
      {farAway > 0 && (
        <p className="alert alert--info">
          🧭 {farAway === 1 ? t("Et af billederne") : t("{0} af billederne", { 0: farAway })} {t("ser ud til at være taget et helt andet sted end")}{' '}
          {place.name}{t(". Brug")} <Link to="/importer">{t("Importér billeder")}</Link> {t("for automatisk at fordele billeder på de rigtige steder.")}
        </p>
      )}

      <div className="place-layout">
        <div className="place-layout__main">
          {place.notes ? (
            <div className="card notes">{place.notes}</div>
          ) : (
            <button className="card notes notes--empty" onClick={edit}>
              {wish
                ? t("✏️ Skriv hvorfor du vil derhen, og hvad du skal opleve")
                : t("✏️ Skriv lidt om turen – hvad oplevede du, hvor boede du, hvad skal du huske?")}
            </button>
          )}

          {!wish && <Journal place={place} photos={photos} />}
          {wish && <Checklist placeId={place.id} />}

          <h2 className="section-title">
            {t("Billeder")} <span className="muted">({photos.length})</span>
          </h2>
          <PhotoUploader userId={user.id} placeId={place.id} onUploaded={onUploaded} />
          <PhotoGallery
            photos={photos}
            onChange={setPhotos}
            placeId={place.id}
            coverId={place.cover_photo_id ?? null}
            onCoverChange={(id) => setPlace((p) => (p ? { ...p, cover_photo_id: id } : p))}
          />
        </div>

        <aside className="place-layout__side">
          <div className="mini-map">
            <WorldMap places={mapPlaces} compact />
          </div>
          <p className="muted small">
            {place.lat.toFixed(4)}, {place.lng.toFixed(4)} ·{' '}
            <a
              href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=10/${place.lat}/${place.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              {t("Åbn i OpenStreetMap")}
            </a>
          </p>
        </aside>
      </div>

      {editInitial && (
        <Modal title={wish && editInitial.status === 'visited' ? t("Du har været her! 🎉") : t("Redigér sted")} onClose={closeEdit}>
          <PlaceForm initial={editInitial} submitLabel={t("Gem ændringer")} onSubmit={save} onCancel={closeEdit} />
        </Modal>
      )}
    </div>
  );
}
