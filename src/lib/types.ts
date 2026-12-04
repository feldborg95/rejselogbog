export interface Profile {
  id: string;
  display_name: string;
  home_country_code: string | null;
  created_at: string;
}

export interface Place {
  id: string;
  user_id: string;
  name: string;
  country: string | null;
  country_code: string | null;
  lat: number;
  lng: number;
  visited_from: string | null; // YYYY-MM-DD
  visited_to: string | null; // YYYY-MM-DD
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Sted med antal billeder og evt. forsidebillede (til kort og lister) */
export interface PlaceSummary extends Place {
  photo_count: number;
  cover_url: string | null;
}

export type PlaceInput = Pick<
  Place,
  'name' | 'country' | 'country_code' | 'lat' | 'lng' | 'visited_from' | 'visited_to' | 'notes'
>;

export interface Photo {
  id: string;
  user_id: string;
  place_id: string;
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  taken_at: string | null;
  created_at: string;
}

export interface PhotoWithUrl extends Photo {
  url: string;
}
