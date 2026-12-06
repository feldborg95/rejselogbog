import { useEffect, useMemo, useState } from 'react';
import { GeoJSON } from 'react-leaflet';
import type { Feature, FeatureCollection, Geometry, MultiPolygon } from 'geojson';
import type { PathOptions } from 'leaflet';
import { countryName } from '../lib/countries';
import { flagEmoji } from '../lib/geocode';
import { plural } from '../lib/format';
import { t } from '../i18n';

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
}

export default function CountryLayer({ visited, wishes, satellite }: Props) {
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);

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
    const isVisited = f ? visited.has(f.properties.c) : false;
    return isVisited
      ? { color: '#0d9488', weight: 1.2, fillColor: '#14b8a6', fillOpacity: satellite ? 0.35 : 0.3 }
      : { color: '#7c3aed', weight: 1, dashArray: '4 4', fillColor: '#8b5cf6', fillOpacity: satellite ? 0.22 : 0.12 };
  };

  // GeoJSON-laget opdaterer ikke selv sine data, så key tvinger en ny tegning ved ændringer
  const key = [...visited.entries()].map(([c, n]) => c + n).join() + '|' + [...wishes].join() + satellite;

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
      }}
    />
  );
}
