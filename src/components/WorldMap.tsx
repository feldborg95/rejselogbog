/// <reference types="leaflet.markercluster" />
import { useEffect, useMemo, useRef } from 'react';
import { Map as MapIcon, Palette, Satellite } from 'lucide-react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import MarkerClusterGroup from 'react-leaflet-cluster';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.css';
import { Link } from 'react-router-dom';
import type { PlaceSummary } from '../lib/types';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { chronological, formatKm, routeKm } from '../lib/travel';
import StarRating from './StarRating';
import CountryLayer from './CountryLayer';
import { setPrefs, usePrefs, useResolvedTheme } from '../lib/prefs';
import { t } from '../i18n';

// Egne SVG-pins i stedet for Leaflets standardikon (som kræver ekstra billedfiler)
function pinIcon(variant: 'place' | 'pending' | 'active' | 'wish') {
  return L.divIcon({
    className: `pin pin--${variant}`,
    html: '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.6 0 20.3 12 32 12 32s12-11.7 12-20.4C24 5.2 18.6 0 12 0z"/><circle cx="12" cy="11.5" r="4.5"/></svg>',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -32],
  });
}

const ICONS = { place: pinIcon('place'), pending: pinIcon('pending'), active: pinIcon('active'), wish: pinIcon('wish') };

// Farver til rejseruter – hver rejse får sin egen
const ROUTE_COLORS = ['#0f766e', '#2563eb', '#c026d3', '#d97706', '#dc2626', '#4f46e5', '#059669'];

/** Klynge-ikon: antal steder; lilla hvis det kun er ønsker */
function clusterIcon(cluster: L.MarkerCluster) {
  const markers = cluster.getAllChildMarkers();
  const n = markers.length;
  const allWishes = markers.every((m) => String((m.options.icon as L.DivIcon | undefined)?.options.className ?? '').includes('pin--wish'));
  const size = n < 10 ? 38 : n < 50 ? 46 : 54;
  return L.divIcon({
    className: `cluster${allWishes ? ' cluster--wish' : ''}`,
    html: `<span aria-hidden="true">${n}</span><span class="sr-only">${t('{0} steder – klik for at zoome ind', { 0: n })}</span>`,
    iconSize: [size, size],
  });
}

export interface TripRef {
  id: string;
  name: string;
}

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
  /** Rejser – steder med samme rejse forbindes med en rute */
  trips?: TripRef[];
  /** Steder, hvis lande skal farves (standard: places). Så filtre ikke "affarver" lande. */
  countryPlaces?: PlaceSummary[];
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

export default function WorldMap({ places, onMapClick, pending, focus, compact, trips = [], countryPlaces }: Props) {
  const prefs = usePrefs();
  const theme = useResolvedTheme();
  const satellite = prefs.base === 'satellite';

  // Lande at farve: besøgte (med antal steder) og lande kun på ønskelisten
  const source = countryPlaces ?? places;
  const countries = useMemo(() => {
    const visited = new Map<string, number>();
    const wishes = new Set<string>();
    for (const p of source) {
      if (!p.country_code) continue;
      if (p.status === 'visited') visited.set(p.country_code, (visited.get(p.country_code) ?? 0) + 1);
    }
    for (const p of source) if (p.country_code && p.status === 'wishlist' && !visited.has(p.country_code)) wishes.add(p.country_code);
    return { visited, wishes };
  }, [source]);

  // Sorter så det fokuserede sted tegnes øverst
  const sorted = useMemo(
    () => [...places].sort((a, b) => Number(a.id === focus?.id) - Number(b.id === focus?.id)),
    [places, focus],
  );

  const routes = useMemo(() => {
    const byTrip = new Map<string, PlaceSummary[]>();
    for (const p of places) {
      if (!p.trip_id || p.status !== 'visited') continue;
      byTrip.set(p.trip_id, [...(byTrip.get(p.trip_id) ?? []), p]);
    }
    return [...byTrip.entries()]
      .filter(([, list]) => list.length > 1)
      .map(([tripId, list], i) => {
        const ordered = chronological(list);
        return {
          tripId,
          name: trips.find((t) => t.id === tripId)?.name ?? t('Rejse'),
          color: ROUTE_COLORS[i % ROUTE_COLORS.length],
          points: ordered.map((p) => [p.lat, p.lng] as [number, number]),
          km: routeKm(ordered),
        };
      });
  }, [places, trips]);

  return (
    <div className={`map-wrap${theme === 'dark' && !satellite ? ' map-wrap--dark' : ''}`}>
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
      {satellite ? (
        <>
          <TileLayer
            key="sat"
            attribution={`${t("Satellit")} &copy; Esri, Maxar, Earthstar Geographics`}
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
          {/* Grænser og bynavne oven på satellitbilledet */}
          <TileLayer
            key="sat-labels"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        </>
      ) : (
        <TileLayer
          key="osm"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
      )}
      {prefs.countries && <CountryLayer visited={countries.visited} wishes={countries.wishes} satellite={satellite} />}
      <FitToPlaces places={places} compact={compact} />
      <FlyTo focus={focus} />
      {onMapClick && <ClickHandler onClick={onMapClick} />}

      {routes.map((r) => (
        <Polyline
          key={r.tripId}
          positions={r.points}
          pathOptions={{ color: r.color, weight: 3, opacity: 0.8, dashArray: '8 6' }}
        >
          <Tooltip sticky>
            🧳 {r.name} · {formatKm(r.km)}
          </Tooltip>
        </Polyline>
      ))}

      <MarkerClusterGroup
        // Pins tæt på hinanden samles, så kortet ikke drukner i pins
        maxClusterRadius={compact ? 0 : 44}
        disableClusteringAtZoom={compact ? 0 : 11}
        showCoverageOnHover={false}
        spiderfyOnMaxZoom
        iconCreateFunction={clusterIcon}
        chunkedLoading
      >
      {sorted.map((p) => (
        <Marker
          key={p.id}
          position={[p.lat, p.lng]}
          icon={p.id === focus?.id ? ICONS.active : p.status === 'wishlist' ? ICONS.wish : ICONS.place}
          title={p.status === 'wishlist' ? t("Ønske: {0}", { 0: p.name }) : p.name}
        >
          {!compact && (
            <Popup>
              <Link to={`/sted/${p.id}`} className="popup">
                {p.cover_url && <img crossOrigin="anonymous" src={p.cover_url} alt="" className="popup__img" />}
                <strong>
                  {flagEmoji(p.country_code)} {p.name}
                </strong>
                {p.status === 'wishlist' && <span className="tag tag--wish">{t("⭐ Ønskeliste")}</span>}
                <StarRating value={p.rating} size="small" />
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
      </MarkerClusterGroup>

      {/* Midlertidig pin – kun til at se på, ikke til at klikke på */}
      {pending && <Marker position={[pending.lat, pending.lng]} icon={ICONS.pending} interactive={false} keyboard={false} />}
    </MapContainer>
      {!compact && (
        <div className="map-controls">
          <div className="map-controls__group" role="radiogroup" aria-label={t("Korttype")}>
            <button role="radio" aria-checked={!satellite} className={!satellite ? 'on' : ''} onClick={() => setPrefs({ base: 'map' })}>
              <MapIcon size={15} aria-hidden="true" /> {t("Kort")}
            </button>
            <button role="radio" aria-checked={satellite} className={satellite ? 'on' : ''} onClick={() => setPrefs({ base: 'satellite' })}>
              <Satellite size={15} aria-hidden="true" /> {t("Satellit")}
            </button>
          </div>
          <button
            className={`map-controls__toggle${prefs.countries ? ' on' : ''}`}
            aria-pressed={prefs.countries}
            onClick={() => setPrefs({ countries: !prefs.countries })}
            title={t("Farv de lande, du har besøgt")}
          >
            <Palette size={15} aria-hidden="true" /> {t("Farv lande")}
          </button>
        </div>
      )}
    </div>
  );
}
