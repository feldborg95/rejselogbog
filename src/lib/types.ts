export interface UserSettings {
  /** Emoji som profilbillede (bruges, når der ikke er et eget billede) */
  avatar: string;
  /** Eget profilbillede: sti i det private billedlager (<user_id>/profil/…). Kun du kan se det. */
  avatarPhoto?: string | null;
  /** Forsidebillede på profilen: sti til et af dine egne rejsebilleder */
  coverPhoto?: string | null;
  /** Tæl hjemlandet med i "lande besøgt" og % af verden */
  countHomeCountry: boolean;
  /** Slå stednavne op hos OpenStreetMap ved klik på kortet og ved import */
  lookupNames: boolean;
  /** Gem hvornår billeder er taget (bruges til tidslinje og datoforslag) */
  saveTakenAt: boolean;
  /** Billedstørrelse ved upload */
  photoQuality: 'standard' | 'high';
  /** Hvornår du sidst hentede en backup (eksport) af dine data */
  lastBackupAt?: string | null;
}

export interface Profile {
  id: string;
  display_name: string;
  home_country_code: string | null;
  settings?: Partial<UserSettings> | null;
  created_at: string;
}

export type PlaceStatus = 'visited' | 'wishlist';

export interface Trip {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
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
  trip_id: string | null;
  status: PlaceStatus;
  rating: number | null; // 1-5
  tags: string[];
  /** Selvvalgt forsidebillede (ellers bruges det første) */
  cover_photo_id?: string | null;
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
  | 'name'
  | 'country'
  | 'country_code'
  | 'lat'
  | 'lng'
  | 'visited_from'
  | 'visited_to'
  | 'notes'
  | 'trip_id'
  | 'status'
  | 'rating'
  | 'tags'
>;

/** Sted med (op til et antal) billeder – til tidslinjen */
export interface PlaceWithPhotos extends Place {
  photos: { id: string; url: string; caption: string | null; path: string }[];
  photo_count: number;
}

export interface Photo {
  id: string;
  user_id: string;
  place_id: string;
  storage_path: string;
  caption: string | null;
  width: number | null;
  height: number | null;
  taken_at: string | null;
  /** Egen rækkefølge (lavest først) */
  sort_order?: number | null;
  created_at: string;
}

export interface PhotoWithUrl extends Photo {
  url: string;
  /** Lille udgave til oversigter (falder tilbage til url) */
  thumb_url: string;
}

/** Dagbogsindlæg for én dag på et sted */
export interface JournalEntry {
  id: string;
  user_id: string;
  place_id: string;
  entry_date: string; // YYYY-MM-DD
  body: string;
  created_at: string;
  updated_at: string;
}

/** Punkt på tjeklisten til en planlagt rejse */
export interface ChecklistItem {
  id: string;
  user_id: string;
  place_id: string;
  text: string;
  done: boolean;
  position: number;
  created_at: string;
}
