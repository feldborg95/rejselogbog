import { useEffect, useMemo, useState } from 'react';
import { GeoJSON, useMap } from 'react-leaflet';
import type { Feature, FeatureCollection, Geometry, MultiPolygon } from 'geojson';
import L, { type PathOptions } from 'leaflet';
import { countryName } from '../lib/countries';
import { flagEmoji } from '../lib/geocode';
import { plural } from '../lib/format';
import { t } from '../i18n';

/** Lande kan kun vælges, når man har zoomet ud – tættere på sætter et klik en pin som før */
export const COUNTRY_SELECT_MAX_ZOOM = 4;

type CountryFeature = Feature<MultiPolygon, { c: string }>;

// Landegrænserne (~240 KB komprimeret) hentes først, når der er brug for dem, og kun én gang
let shapes: Promise<CountryFeature[]> | null = null;
function loadShapes(): Promise<CountryFeature[]> {
  shapes ??= fetch('/countries.json')
    .then((r) => {
      if (!r.ok) throw new Error(t("Landegrænser kunne ikke hentes"));
      return r.json() as Promise<FeatureCollection<MultiPolygon, { c: string }>>;
    })
    .then((fc) => fc.features)
    .catch((err) => {
      shapes = null; // prøv igen næste gang
      throw err;
    });
  return shapes;
}

interface Props {
  /** Landekode → antal besøgte steder */
  visited: Map<string, number>;
  /** Lande kun på ønskelisten */
  wishes: Set<string>;
  satellite: boolean;
  /** Klik på et land (stopper klikket, så der ikke også sættes en pin) */
  onSelect?: (code: string, lat: number, lng: number) => void;
  selected?: string | null;
}

export default function CountryLayer({ visited, wishes, satellite, onSelect, selected = null }: Props) {
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const map = useMap();

  useEffect(() => {
    let alive = true;
    loadShapes()
      .then((f) => alive && setFeatures(f))
      .catch(() => alive && setFeatures([]));
    return () => {
      alive = false;
    };
  }, []);

  const data = useMemo<FeatureCollection<MultiPolygon, { c: string }> | null>(() => {
    if (!features) return null;
    return {
      type: 'FeatureCollection',
      features: features.filter((f) => visited.has(f.properties.c) || wishes.has(f.properties.c)),
    };
  }, [features, visited, wishes]);

  if (!data || data.features.length === 0) return null;

  const style = (f?: Feature<Geometry, { c: string }>): PathOptions => {
    const code = f?.properties.c;
    const isVisited = code ? visited.has(code) : false;
    const base: PathOptions = isVisited
      ? { color: '#0d9488', weight: 1.2, fillColor: '#14b8a6', fillOpacity: satellite ? 0.35 : 0.3 }
      : { color: '#7c3aed', weight: 1, dashArray: '4 4', fillColor: '#8b5cf6', fillOpacity: satellite ? 0.22 : 0.12 };
    return code && code === selected ? { ...base, weight: 3, dashArray: undefined, fillOpacity: (base.fillOpacity ?? 0.3) + 0.2 } : base;
  };

  // GeoJSON-laget opdaterer ikke selv sine data, så key tvinger en ny tegning ved ændringer
  const key = [...visited.entries()].map(([c, n]) => c + n).join() + '|' + [...wishes].join() + satellite + selected + Boolean(onSelect);

  return (
    <GeoJSON
      key={key}
      data={data}
      style={style}
      onEachFeature={(feature, layer) => {
        const code = (feature as CountryFeature).properties.c;
        const n = visited.get(code);
        layer.bindTooltip(
          `${flagEmoji(code)} ${countryName(code)}<br><small>${n ? plural(n, 'besøgt sted', 'besøgte steder') : t('⭐ På ønskelisten')}</small>`,
          { sticky: true, className: 'country-tooltip' },
        );
        if (!onSelect) return;
        const path = layer as L.Path;
        layer.on({
          click(e: L.LeafletMouseEvent) {
            if (map.getZoom() > COUNTRY_SELECT_MAX_ZOOM) return; // lad klikket sætte en pin
            L.DomEvent.stopPropagation(e);
            onSelect(code, e.latlng.lat, e.latlng.wrap().lng);
          },
          mouseover() {
            if (code !== selected && map.getZoom() <= COUNTRY_SELECT_MAX_ZOOM) path.setStyle({ fillOpacity: ((path.options.fillOpacity as number) ?? 0.3) + 0.15 });
          },
          mouseout() {
            path.setStyle(style(feature as CountryFeature));
          },
        });
      }}
    />
  );
}
