// Deling af en rejse via et hemmeligt link. Kun den rejse, ejeren vælger – og linket kan slettes igen.
import { supabase } from './supabase';
import { thumbPath } from './api';
import { t } from '../i18n';

export interface TripShare {
  token: string;
  trip_id: string;
  show_journal: boolean;
  created_at: string;
}

export interface SharedPhoto {
  id: string;
  url: string;
  thumb_url: string;
  caption: string | null;
  taken_at: string | null;
}

export interface SharedPlace {
  id: string;
  name: string;
  country: string | null;
  country_code: string | null;
  lat: number;
  lng: number;
  visited_from: string | null;
  visited_to: string | null;
  rating: number | null;
  tags: string[];
  notes: string | null;
  cover_photo_id: string | null;
  photos: SharedPhoto[];
  journal: { id: string; entry_date: string; body: string }[];
}

export interface SharedTrip {
  trip: { name: string; description: string | null };
  owner: string | null;
  show_journal: boolean;
  places: SharedPlace[];
}

const missing = (err: { code?: string; message?: string }) =>
  err.code === '42P01' || err.code === 'PGRST205' || err.code === 'PGRST202' || /does not exist|could not find/i.test(err.message ?? '');

const SCHEMA = () => t('Databasen mangler en opdatering. Kør supabase/schema.sql igen i Supabase (SQL Editor).');

/** Et langt, tilfældigt og ugætteligt token (192 bit) */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const shareUrl = (token: string) => `${window.location.origin}/delt/${token}`;

export async function getShare(tripId: string): Promise<TripShare | null> {
  const { data, error } = await supabase.from('trip_shares').select('*').eq('trip_id', tripId).maybeSingle();
  if (error) {
    if (missing(error)) return null;
    throw error;
  }
  return data as TripShare | null;
}

export async function createShare(tripId: string, showJournal: boolean): Promise<TripShare> {
  const { data, error } = await supabase.from('trip_shares').insert({ trip_id: tripId, token: newToken(), show_journal: showJournal }).select().single();
  if (error) throw missing(error) ? new Error(SCHEMA()) : error;
  return data as TripShare;
}

export async function updateShare(tripId: string, showJournal: boolean): Promise<TripShare> {
  const { data, error } = await supabase.from('trip_shares').update({ show_journal: showJournal }).eq('trip_id', tripId).select().single();
  if (error) throw error;
  return data as TripShare;
}

export async function deleteShare(tripId: string): Promise<void> {
  const { error } = await supabase.from('trip_shares').delete().eq('trip_id', tripId);
  if (error) throw error;
}

type RawPhoto = { id: string; path: string; caption: string | null; taken_at: string | null };
type RawTrip = Omit<SharedTrip, 'places'> & { places: (Omit<SharedPlace, 'photos'> & { photos: RawPhoto[] })[] };

/** Hent en delt rejse – virker også uden at være logget ind */
export async function loadSharedTrip(token: string): Promise<SharedTrip> {
  const { data, error } = await supabase.rpc('get_shared_trip', { share_token: token });
  if (error && !missing(error)) throw error;
  if (error || !data) throw new Error(t('Linket virker ikke længere. Måske er delingen stoppet.'));
  const raw = data as RawTrip;

  // Signerede links til billederne (og miniaturerne) – gælder en time
  const paths = raw.places.flatMap((p) => p.photos.flatMap((ph) => [ph.path, thumbPath(ph.path)]));
  const urls = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 200) {
    const { data: signed } = await supabase.storage.from('photos').createSignedUrls(paths.slice(i, i + 200), 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) urls.set(s.path, s.signedUrl);
  }

  return {
    ...raw,
    places: raw.places.map((p) => ({
      ...p,
      tags: p.tags ?? [],
      journal: p.journal ?? [],
      photos: p.photos
        .filter((ph) => urls.has(ph.path))
        .map((ph) => ({
          id: ph.id,
          url: urls.get(ph.path)!,
          thumb_url: urls.get(thumbPath(ph.path)) ?? urls.get(ph.path)!,
          caption: ph.caption,
          taken_at: ph.taken_at,
        })),
    })),
  };
}
