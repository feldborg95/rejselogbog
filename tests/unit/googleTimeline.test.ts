import { describe, expect, it } from 'vitest';
import { analyzeTimeline, findHome, looksLikeRawRecords, parseLatLng, parseTimelineJson, tripName, type Visit } from '../../src/lib/googleTimeline';

const KBH = { lat: 55.6761, lng: 12.5683 };
const ROM = { lat: 41.9028, lng: 12.4964 };
const FIRENZE = { lat: 43.7696, lng: 11.2558 };
const LISSABON = { lat: 38.7223, lng: -9.1393 };

const v = (at: { lat: number; lng: number }, start: string, hours: number, name?: string): Visit => {
  const s = new Date(start);
  return { ...at, start: s, end: new Date(s.getTime() + hours * 3_600_000), name };
};

describe('parseLatLng', () => {
  it('forstår alle Googles skrivemåder', () => {
    expect(parseLatLng('55.6761°, 12.5683°')).toEqual(KBH);
    expect(parseLatLng('geo:55.6761,12.5683')).toEqual(KBH);
    expect(parseLatLng({ latLng: '-33.86°, 151.2°' })).toEqual({ lat: -33.86, lng: 151.2 });
    expect(parseLatLng({ latitudeE7: 556761000, longitudeE7: 125683000 })).toEqual(KBH);
  });
  it('afviser ugyldige værdier', () => {
    expect(parseLatLng('0°, 0°')).toBeNull();
    expect(parseLatLng('100, 200')).toBeNull();
    expect(parseLatLng('nonsens')).toBeNull();
    expect(parseLatLng(null)).toBeNull();
  });
});

describe('parseTimelineJson', () => {
  it('læser ny Android-eksport (semanticSegments)', () => {
    const visits = parseTimelineJson({
      semanticSegments: [
        { startTime: '2024-07-01T10:00:00.000+02:00', endTime: '2024-07-01T18:00:00.000+02:00', visit: { topCandidate: { placeLocation: { latLng: '41.9028°, 12.4964°' } } } },
        { startTime: '2024-07-01T18:00:00.000+02:00', endTime: '2024-07-01T19:00:00.000+02:00', timelinePath: [] },
      ],
      rawSignals: [],
    });
    expect(visits).toHaveLength(1);
    expect(visits[0]).toMatchObject(ROM);
    expect(visits[0].end.getTime() - visits[0].start.getTime()).toBe(8 * 3_600_000);
  });

  it('læser ny iPhone-eksport (array med geo:)', () => {
    const visits = parseTimelineJson([
      { startTime: '2023-04-02T09:00:00.000+01:00', endTime: '2023-04-02T21:00:00.000+01:00', visit: { topCandidate: { placeLocation: 'geo:38.7223,-9.1393' } } },
      { startTime: '2023-04-02T21:00:00.000+01:00', endTime: '2023-04-02T22:00:00.000+01:00', activity: {} },
    ]);
    expect(visits).toEqual([expect.objectContaining(LISSABON)]);
  });

  it('læser gammel Takeout med navne og begge tidsformater', () => {
    const visits = parseTimelineJson({
      timelineObjects: [
        { placeVisit: { location: { latitudeE7: 437696000, longitudeE7: 112558000, name: 'Uffizi' }, duration: { startTimestamp: '2019-05-03T08:00:00Z', endTimestamp: '2019-05-03T12:00:00Z' } } },
        { placeVisit: { location: { latitudeE7: 437700000, longitudeE7: 112500000 }, duration: { startTimestampMs: '1556899200000', endTimestampMs: '1556906400000' } } },
        { activitySegment: { distance: 1000 } },
      ],
    });
    expect(visits).toHaveLength(2);
    expect(visits[0].name).toBe('Uffizi');
    expect(visits[1].start.toISOString()).toBe('2019-05-03T16:00:00.000Z');
  });

  it('genkender rå GPS-punkter, som ikke kan bruges', () => {
    expect(looksLikeRawRecords({ locations: [{ latitudeE7: 1 }] })).toBe(true);
    expect(parseTimelineJson({ locations: [] })).toEqual([]);
  });
});

// En typisk historik: hjemme i København, to rejser
const history: Visit[] = [
  // Hjemme – mange lange besøg
  ...Array.from({ length: 30 }, (_, i) => v(KBH, `2024-06-${String(i + 1).padStart(2, '0')}T08:00:00Z`, 14)),
  // Rejse 1: Rom → Firenze
  v(ROM, '2024-07-01T09:00:00Z', 5),
  v({ lat: ROM.lat + 0.02, lng: ROM.lng }, '2024-07-01T15:00:00Z', 3),
  v(ROM, '2024-07-02T09:00:00Z', 6),
  v(FIRENZE, '2024-07-04T10:00:00Z', 6),
  v(FIRENZE, '2024-07-05T10:00:00Z', 6),
  v(KBH, '2024-07-07T12:00:00Z', 12), // hjem
  // Rejse 2: Lissabon
  v(LISSABON, '2024-09-10T10:00:00Z', 8, 'Belém'),
  v(LISSABON, '2024-09-11T10:00:00Z', 8, 'Alfama'),
  v(LISSABON, '2024-09-12T10:00:00Z', 8, 'Belém'),
  v(KBH, '2024-09-14T12:00:00Z', 12),
  // Korte ture inden for 60 km tæller ikke
  v({ lat: 55.95, lng: 12.5 }, '2024-08-01T10:00:00Z', 4),
];

describe('analyzeTimeline', () => {
  it('finder hjemmet der, hvor man har været mest', () => {
    const home = findHome(history)!;
    expect(home.lat).toBeCloseTo(KBH.lat, 2);
  });

  it('finder rejser og ophold og springer korte ture tæt på hjemmet over', () => {
    const a = analyzeTimeline(history);
    expect(a.trips).toHaveLength(2);
    const [lisbon, italy] = a.trips; // nyeste først
    expect(italy.stays.map((s) => [s.from, s.to, s.visits])).toEqual([
      ['2024-07-01', '2024-07-02', 3],
      ['2024-07-04', '2024-07-05', 2],
    ]);
    expect(italy.from).toBe('2024-07-01');
    expect(lisbon.stays).toHaveLength(1);
    expect(lisbon.stays[0].googleName).toBe('Belém'); // hyppigste navn
    expect(a.firstYear).toBe(2024);
  });

  it('kan tælle kortere ture med, når grænsen sænkes', () => {
    expect(analyzeTimeline(history, 20).trips).toHaveLength(3);
  });

  it('deler en lang pause uden besøg op i to rejser', () => {
    const a = analyzeTimeline([...history.slice(0, 30), v(ROM, '2024-07-01T09:00:00Z', 5), v(FIRENZE, '2024-07-20T10:00:00Z', 5)]);
    expect(a.trips).toHaveLength(2);
  });

  it('klarer en tom historik', () => {
    expect(analyzeTimeline([])).toMatchObject({ home: null, trips: [], visits: 0 });
  });
});

describe('tripName', () => {
  it('navngiver efter lande og måned', () => {
    expect(tripName(['Italien'], '2024-07-01')).toBe('Italien, juli 2024');
    expect(tripName(['Italien', 'Frankrig', 'Italien'], '2024-07-01')).toBe('Italien og Frankrig, juli 2024');
    expect(tripName(['Italien', 'Frankrig', 'Spanien'], '2024-07-01')).toBe('Italien, Frankrig m.fl., juli 2024');
    expect(tripName([null], '2024-07-01')).toBe('Rejse, juli 2024');
  });
});
