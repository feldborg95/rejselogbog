/// <reference types="leaflet.markercluster" />
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Camera, Map as MapIcon, Palette, Satellite } from 'lucide-react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import MarkerClusterGroup from 'react-leaflet-cluster';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.css';
import { Link } from 'react-router-dom';
import type { PlaceSummary } from '../lib/types';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { chronological, formatKm, routeKm } from '../lib/travel';
import { arcPath, type Point } from '../lib/arc';
import { fillZoom } from '../lib/mapZoom';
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

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Ikon med forsidebilledet, så kortet bliver et fotoalbum. Billedets adresse huskes til klyngerne. */
interface PhotoIconOptions extends L.DivIconOptions {
  cover?: string;
}
const photoIcons = new Map<string, L.DivIcon>();
function photoIcon(url: string, active: boolean): L.DivIcon {
  const key = `${active ? 1 : 0}${url}`;
  let icon = photoIcons.get(key);
  if (!icon) {
    if (photoIcons.size > 500) photoIcons.clear(); // adresserne udløber og skifter – hold cachen lille
    const options: PhotoIconOptions = {
      className: `photo-pin${active ? ' photo-pin--active' : ''}`,
      html: `<span class="photo-pin__frame"><img src="${escapeAttr(url)}" alt="" crossorigin="anonymous" draggable="false"></span>`,
      iconSize: [48, 56],
      iconAnchor: [24, 56],
      popupAnchor: [0, -52],
      cover: url,
    };
    icon = L.divIcon(options);
    photoIcons.set(key, icon);
  }
  return icon;
}

// Farver til rejseruter – hver rejse får sin egen
const ROUTE_COLORS = ['#0f766e', '#2563eb', '#c026d3', '#d97706', '#dc2626', '#4f46e5', '#059669'];

/** Klynge-ikon: antal steder (med et af billederne, hvis der er nogen); lilla hvis det kun er ønsker */
function clusterIcon(cluster: L.MarkerCluster) {
  const markers = cluster.getAllChildMarkers();
  const n = markers.length;
  const options = markers.map((m) => (m.options.icon?.options ?? {}) as PhotoIconOptions);
  const allWishes = options.every((o) => String(o.className ?? '').includes('pin--wish'));
  const covers = [...new Set(options.map((o) => o.cover).filter((c): c is string => !!c))];
  const cover = covers[0];
  const label = `<span class="sr-only">${t('{0} steder – klik for at zoome ind', { 0: n })}</span>`;
  if (covers.length > 1) {
    // Mosaik af op til fire forsidebilleder fra stederne i klyngen
    const tiles = covers
      .slice(0, 4)
      .map((c) => `<img src="${escapeAttr(c)}" alt="" crossorigin="anonymous" draggable="false">`)
      .join('');
    return L.divIcon({
      className: `cluster cluster--photo cluster--mosaic mosaic--${Math.min(covers.length, 4)}`,
      html: `<span class="cluster__tiles" aria-hidden="true">${tiles}</span><span class="cluster__count" aria-hidden="true">${n}</span>${label}`,
      iconSize: [62, 62],
    });
  }
  if (cover) {
    return L.divIcon({
      className: 'cluster cluster--photo',
      html: `<img src="${escapeAttr(cover)}" alt="" crossorigin="anonymous" draggable="false"><span class="cluster__count" aria-hidden="true">${n}</span>${label}`,
      iconSize: [56, 56],
    });
  }
  const size = n < 10 ? 38 : n < 50 ? 46 : 54;
  return L.divIcon({
    className: `cluster${allWishes ? ' cluster--wish' : ''}`,
    html: `<span aria-hidden="true">${n}</span>${label}`,
    iconSize: [size, size],
  });
}

export interface TripRef {
  id: string;
  name: string;
}

export interface MapFocus {
  id?: string;
  lat: number;
  lng: number;
  /** Zoom ind på et område i stedet for et punkt */
  bounds?: [number, number][];
  /** Højeste zoom ved flyvning (standard 6 for et punkt, 8 for et område) */
  maxZoom?: number;
}

interface Props {
  places: PlaceSummary[];
  /** Klik på et tomt sted på kortet */
  onMapClick?: (lat: number, lng: number) => void;
  /** Midlertidig pin for et sted, der er ved at blive oprettet */
  pending?: { lat: number; lng: number } | null;
  /** Sted eller område, kortet skal flyve hen til */
  focus?: MapFocus | null;
  /** Kompakt kort uden popups, fx på et steds side */
  compact?: boolean;
  /** Rejser – steder med samme rejse forbindes med en rute */
  trips?: TripRef[];
  /** Steder, hvis lande skal farves (standard: places). Så filtre ikke "affarver" lande. */
  countryPlaces?: PlaceSummary[];
  /** Et rejsespor gennem stederne i rækkefølge (bruges, når rejserne afspilles) – erstatter rejseruterne */
  trail?: PlaceSummary[];
  /** Klik på et farvet land */
  onCountrySelect?: (code: string, lat: number, lng: number) => void;
  selectedCountry?: string | null;
  /** Ekstra knapper ved kortets knapper */
  extraControls?: ReactNode;
  hideControls?: boolean;
  /** Skift værdien for at zoome ud til alle steder igen */
  fitKey?: number;
  onZoomChange?: (zoom: number) => void;
  /** Sted, der skal fremhæves på kortet (fx når musen er over det i listen) */
  highlightId?: string | null;
  /** Musen over en pin (id) eller væk igen (null) */
  onMarkerHover?: (id: string | null) => void;
  /** Flyv hen til et sted og åbn dets boble. Skift n for at gøre det igen. */
  reveal?: { id: string; n: number } | null;
}

/** Verden fylder altid kortets højde – også når vinduet ændrer størrelse */
function FillHeight() {
  const map = useMap();
  useEffect(() => {
    const update = () => {
      const min = fillZoom(map.getSize().y);
      map.setMinZoom(min);
      if (map.getZoom() < min) map.setZoom(min, { animate: false });
    };
    update();
    map.on('resize', update);
    return () => {
      map.off('resize', update);
    };
  }, [map]);
  return null;
}

type MarkerRefs = RefObject<Map<string, L.Marker>>;
type ClusterRef = RefObject<L.MarkerClusterGroup | null>;

/** Fremhæv stedets pin – eller klyngen, den ligger i, når den er samlet med andre */
function Highlight({ id, markers, cluster }: { id?: string | null; markers: MarkerRefs; cluster: ClusterRef }) {
  const map = useMap();
  useEffect(() => {
    if (!id) return;
    let el: HTMLElement | undefined;
    const apply = () => {
      el?.classList.remove('is-highlighted');
      const marker = markers.current.get(id);
      if (!marker) return;
      const parent = (cluster.current?.getVisibleParent(marker) ?? marker) as L.Marker | null;
      el = parent?.getElement();
      el?.classList.add('is-highlighted');
    };
    apply();
    map.on('zoomend', apply);
    return () => {
      map.off('zoomend', apply);
      el?.classList.remove('is-highlighted');
    };
  }, [id, map, markers, cluster]);
  return null;
}

/** Flyv hen til stedet, fold klyngen ud og åbn boblen */
function Reveal({ reveal, markers, cluster }: { reveal?: Props['reveal']; markers: MarkerRefs; cluster: ClusterRef }) {
  const map = useMap();
  useEffect(() => {
    if (!reveal) return;
    const marker = markers.current.get(reveal.id);
    if (!marker) return;
    const open = () => {
      if (cluster.current?.hasLayer(marker)) cluster.current.zoomToShowLayer(marker, () => marker.openPopup());
      else marker.openPopup();
    };
    const zoom = Math.max(map.getZoom(), 6);
    if (reducedMotion()) {
      map.setView(marker.getLatLng(), zoom, { animate: false });
      open();
      return;
    }
    map.once('moveend', open);
    map.flyTo(marker.getLatLng(), zoom, { duration: 0.8 });
    return () => {
      map.off('moveend', open);
    };
  }, [reveal, map, markers, cluster]);
  return null;
}

function ZoomWatcher({ onChange }: { onChange: (zoom: number) => void }) {
  const map = useMap();
  // Egen, stabil lytter – så den ikke er midlertidigt fjernet, når andre effekter flytter kortet
  useEffect(() => {
    const update = () => onChange(map.getZoom());
    update();
    map.on('zoomend moveend', update);
    return () => {
      map.off('zoomend moveend', update);
    };
  }, [map, onChange]);
  return null;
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

function FitToPlaces({ places, compact, fitKey = 0 }: { places: PlaceSummary[]; compact?: boolean; fitKey?: number }) {
  const map = useMap();
  const fitted = useRef<number | null>(null);
  useEffect(() => {
    if (fitted.current === fitKey || places.length === 0) return;
    const first = fitted.current === null;
    fitted.current = fitKey;
    if (places.length === 1) {
      map.setView([places[0].lat, places[0].lng], compact ? 9 : 5, { animate: !first });
    } else {
      map.fitBounds(L.latLngBounds(places.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 8, animate: !first });
    }
  }, [map, places, compact, fitKey]);
  return null;
}

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function FlyTo({ focus }: { focus: Props['focus'] }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    const animate = !reducedMotion();
    if (focus.bounds && focus.bounds.length > 1) {
      const b = L.latLngBounds(focus.bounds);
      const opts = { padding: [60, 60] as [number, number], maxZoom: focus.maxZoom ?? 8 };
      if (animate) map.flyToBounds(b, { ...opts, duration: 1 });
      else map.fitBounds(b, { ...opts, animate: false });
    } else {
      const zoom = focus.maxZoom ?? Math.max(map.getZoom(), 6);
      if (animate) map.flyTo([focus.lat, focus.lng], zoom, { duration: 0.8 });
      else map.setView([focus.lat, focus.lng], zoom, { animate: false });
    }
  }, [map, focus]);
  return null;
}

/** En bue med prikker, der bevæger sig i rejsens retning */
function FlowLine({ points, color, weight = 3, children, faint }: { points: Point[]; color: string; weight?: number; children?: ReactNode; faint?: boolean }) {
  return (
    <>
      <Polyline positions={points} pathOptions={{ color, weight: weight + 1, opacity: faint ? 0.25 : 0.4, lineCap: 'round' }}>
        {children}
      </Polyline>
      {!faint && (
        <Polyline
          positions={points}
          interactive={false}
          pathOptions={{ color, weight: weight + 1, opacity: 0.95, dashArray: '1 13', lineCap: 'round', className: 'route-flow' }}
        />
      )}
    </>
  );
}

export default function WorldMap({
  places,
  onMapClick,
  pending,
  focus,
  compact,
  trips = [],
  countryPlaces,
  trail,
  onCountrySelect,
  selectedCountry,
  extraControls,
  hideControls,
  fitKey,
  onZoomChange,
  highlightId,
  onMarkerHover,
  reveal,
}: Props) {
  const prefs = usePrefs();
  const markerRefs = useRef(new Map<string, L.Marker>());
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);

  // Faste ref- og hover-funktioner pr. sted. Nye funktioner ved hver gengivelse får Leaflet til at
  // tegne alle pins forfra, så de blinker, når musen bevæger sig hen over listen.
  const hoverRef = useRef(onMarkerHover);
  hoverRef.current = onMarkerHover;
  const refFns = useRef(new Map<string, (m: L.Marker | null) => void>());
  const handlerFns = useRef(new Map<string, L.LeafletEventHandlerFnMap>());
  function markerRef(id: string) {
    let fn = refFns.current.get(id);
    if (!fn) {
      fn = (m) => {
        if (m) markerRefs.current.set(id, m);
        else markerRefs.current.delete(id);
      };
      refFns.current.set(id, fn);
    }
    return fn;
  }
  // Samme position-array, så længe stedet ikke flytter sig: et nyt array får klyngerne til at tage
  // pinnen ud og sætte den ind igen (setLatLng), og så tegnes alle pins forfra.
  const positions = useRef(new Map<string, [number, number]>());
  function positionOf(p: PlaceSummary): [number, number] {
    const cur = positions.current.get(p.id);
    if (cur && cur[0] === p.lat && cur[1] === p.lng) return cur;
    const next: [number, number] = [p.lat, p.lng];
    positions.current.set(p.id, next);
    return next;
  }
  function hoverHandlers(id: string) {
    let h = handlerFns.current.get(id);
    if (!h) {
      h = { mouseover: () => hoverRef.current?.(id), mouseout: () => hoverRef.current?.(null) };
      handlerFns.current.set(id, h);
    }
    return h;
  }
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
    if (trail) return [];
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
          name: trips.find((tr) => tr.id === tripId)?.name ?? t('Rejse'),
          color: ROUTE_COLORS[i % ROUTE_COLORS.length],
          points: arcPath(ordered),
          km: routeKm(ordered),
        };
      });
  }, [places, trips, trail]);

  // Rejsesporet: alle tidligere strækninger svagt, den seneste med bevægelse
  const trailLines = useMemo(() => {
    if (!trail || trail.length < 2) return null;
    return { past: arcPath(trail.slice(0, -1)), latest: arcPath(trail.slice(-2)) };
  }, [trail]);

  function iconFor(p: PlaceSummary) {
    const active = p.id === focus?.id;
    if (p.status === 'wishlist') return active ? ICONS.active : ICONS.wish;
    if (prefs.photoPins && p.cover_url) return photoIcon(p.cover_url, active);
    return active ? ICONS.active : ICONS.place;
  }

  return (
    <div className={`map-wrap${theme === 'dark' && !satellite ? ' map-wrap--dark' : ''}${compact ? ' map-wrap--compact' : ''}`}>
    <MapContainer
      className="map"
      center={[30, 10]}
      zoom={2}
      minZoom={2}
      zoomSnap={0.25}
      zoomControl={false}
      worldCopyJump
      scrollWheelZoom={!compact}
      maxBounds={[
        [-85, -Infinity],
        [85, Infinity],
      ]}
      maxBoundsViscosity={1}
    >
      <FillHeight />
      <ZoomControl position="bottomright" zoomInTitle={t('Zoom ind')} zoomOutTitle={t('Zoom ud')} />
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
      {prefs.countries && (
        <CountryLayer
          visited={countries.visited}
          wishes={countries.wishes}
          satellite={satellite}
          onSelect={onCountrySelect}
          selected={selectedCountry ?? null}
        />
      )}
      <FitToPlaces places={places} compact={compact} fitKey={fitKey} />
      <FlyTo focus={focus} />
      {onMapClick && <ClickHandler onClick={onMapClick} />}
      {onZoomChange && <ZoomWatcher onChange={onZoomChange} />}

      {routes.map((r) => (
        <FlowLine key={r.tripId} points={r.points} color={r.color}>
          <Tooltip sticky>
            🧳 {r.name} · {formatKm(r.km)}
          </Tooltip>
        </FlowLine>
      ))}
      {trailLines && (
        <>
          {trailLines.past.length > 1 && <FlowLine points={trailLines.past} color="#0f766e" faint />}
          <FlowLine key={trail!.length} points={trailLines.latest} color="#0f766e" weight={4} />
        </>
      )}

      <Highlight id={highlightId} markers={markerRefs} cluster={clusterRef} />
      <Reveal reveal={reveal} markers={markerRefs} cluster={clusterRef} />
      <MarkerClusterGroup
        ref={clusterRef}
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
          ref={markerRef(p.id)}
          position={positionOf(p)}
          icon={iconFor(p)}
          eventHandlers={onMarkerHover ? hoverHandlers(p.id) : undefined}
          title={p.status === 'wishlist' ? t("Ønske: {0}", { 0: p.name }) : p.name}
        >
          {!compact && (
            <Popup>
              <Link to={`/sted/${p.id}`} className="popup" viewTransition>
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
      {!compact && !hideControls && (
        <div className="map-controls">
          {extraControls}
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
          <button
            className={`map-controls__toggle${prefs.photoPins ? ' on' : ''}`}
            aria-pressed={prefs.photoPins}
            onClick={() => setPrefs({ photoPins: !prefs.photoPins })}
            title={t("Vis forsidebilledet som pin")}
          >
            <Camera size={15} aria-hidden="true" /> {t("Billedpins")}
          </button>
        </div>
      )}
    </div>
  );
}
