import type { PlaceSummary, Trip } from '../../src/lib/types';

let n = 0;
/** Lav et sted til tests – kun det relevante skal angives */
export function place(p: Partial<PlaceSummary> = {}): PlaceSummary {
  n++;
  return {
    id: `p${n}`,
    user_id: 'u1',
    name: `Sted ${n}`,
    country: null,
    country_code: null,
    lat: 0,
    lng: 0,
    visited_from: null,
    visited_to: null,
    notes: null,
    trip_id: null,
    status: 'visited',
    rating: null,
    tags: [],
    created_at: `2020-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`,
    updated_at: '2020-01-01',
    photo_count: 0,
    cover_url: null,
    ...p,
  };
}

export function trip(id: string, name: string): Trip {
  return { id, user_id: 'u1', name, description: null, created_at: '2020-01-01' };
}

export const LISBON = { lat: 38.7223, lng: -9.1393 };
export const ROME = { lat: 41.9028, lng: 12.4964 };
export const COPENHAGEN = { lat: 55.6761, lng: 12.5683 };
