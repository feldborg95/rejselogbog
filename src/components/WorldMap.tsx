import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import type { PlaceSummary } from '../lib/types';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';

// Egne SVG-pins i stedet for Leaflets standardikon (som kræver ekstra billedfiler)
function pinIcon(variant: 'place' | 'pending' | 'active') {
  return L.divIcon({
    className: `pin pin--${variant}`,
    html: '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.6 0 20.3 12 32 12 32s12-11.7 12-20.4C24 5.2 18.6 0 12 0z"/><circle cx="12" cy="11.5" r="4.5"/></svg>',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -32],
  });
}

const ICONS = { place: pinIcon('place'), pending: pinIcon('pending'), active: pinIcon('active') };

interface Props {
  places: PlaceSummary[];
  /** Klik på et tomt sted på kortet */
  onMapClick?: (lat: number, lng: number) => void;
  /** Midlertidig pin for et sted, der er ved at blive oprettet */
  pending?: { lat: number; lng: number } | null;
  /** Sted, kortet skal flyve hen til */
  focus?: { id?: string; lat: number; lng: number } | null;
  /** Kompakt kort uden popups, fx på et steds side */
  compact?: boolean;
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      // Normaliser længdegrad, hvis man har scrollet "rundt om jorden"
      onClick(e.latlng.lat, e.latlng.wrap().lng);
    },
  });
  return null;
}

function FitToPlaces({ places, compact }: { places: PlaceSummary[]; compact?: boolean }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || places.length === 0) return;
    fitted.current = true;
    if (places.length === 1) {
      map.setView([places[0].lat, places[0].lng], compact ? 9 : 5);
    } else {
      map.fitBounds(L.latLngBounds(places.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 8 });
    }
  }, [map, places, compact]);
  return null;
}

function FlyTo({ focus }: { focus: Props['focus'] }) {
  const map = useMap();
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 6), { duration: 0.8 });
  }, [map, focus]);
  return null;
}

export default function WorldMap({ places, onMapClick, pending, focus, compact }: Props) {
  // Sorter så det fokuserede sted tegnes øverst
  const sorted = useMemo(
    () => [...places].sort((a, b) => Number(a.id === focus?.id) - Number(b.id === focus?.id)),
    [places, focus],
  );

  return (
    <MapContainer
      className="map"
      center={[30, 10]}
      zoom={2}
      minZoom={2}
      worldCopyJump
      scrollWheelZoom={!compact}
      maxBounds={[
        [-85, -Infinity],
        [85, Infinity],
      ]}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        subdomains="abcd"
        maxZoom={19}
      />
      <FitToPlaces places={places} compact={compact} />
      <FlyTo focus={focus} />
      {onMapClick && <ClickHandler onClick={onMapClick} />}

      {sorted.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={p.id === focus?.id ? ICONS.active : ICONS.place} title={p.name}>
          {!compact && (
            <Popup>
              <Link to={`/sted/${p.id}`} className="popup">
                {p.cover_url && <img src={p.cover_url} alt="" className="popup__img" />}
                <strong>
                  {flagEmoji(p.country_code)} {p.name}
                </strong>
                <span className="muted small">
                  {[formatPeriod(p.visited_from, p.visited_to), p.photo_count ? plural(p.photo_count, 'billede', 'billeder') : '']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
            </Popup>
          )}
        </Marker>
      ))}

      {pending && <Marker position={[pending.lat, pending.lng]} icon={ICONS.pending} />}
    </MapContainer>
  );
}
