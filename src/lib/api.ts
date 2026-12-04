import { supabase } from './supabase';
import { prepareImage } from './image';
import { readPhotoMeta, type PhotoMeta } from './exif';
import { getSettings } from './account';
import type { Photo, PhotoWithUrl, Place, PlaceInput, PlaceSummary, PlaceWithPhotos, Profile, Trip } from './types';

const BUCKET = 'photos';
const URL_TTL = 60 * 60 * 6; // signerede links gælder 6 timer

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
  return 'Der opstod en ukendt fejl';
}

function check<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  if (res.data == null) throw new Error('Ikke fundet');
  return res.data as NonNullable<T>;
}

// ─── Signerede billed-links (bucket'en er privat) ─────────────────────────
// Cache, så samme billede får samme URL og browseren kan genbruge sin cache.
const urlCache = new Map<string, { url: string; expires: number }>();

async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const result = new Map<string, string>();
  const missing: string[] = [];
  for (const p of new Set(paths)) {
    const hit = urlCache.get(p);
    if (hit && hit.expires > now + 60_000) result.set(p, hit.url);
    else missing.push(p);
  }
  if (missing.length > 0) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(missing, URL_TTL);
    if (error) throw error;
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        result.set(item.path, item.signedUrl);
        urlCache.set(item.path, { url: item.signedUrl, expires: now + URL_TTL * 1000 });
      }
    }
  }
  return result;
}

async function withUrls(photos: Photo[]): Promise<PhotoWithUrl[]> {
  const urls = await signedUrls(photos.map((p) => p.storage_path));
  return photos.map((p) => ({ ...p, url: urls.get(p.storage_path) ?? '' }));
}

// Sørger for, at nye felter altid har en værdi – også hvis databasen endnu
// ikke er opdateret med schema.sql (så går appen ikke ned med en hvid skærm)
function normalize<T extends Partial<Place>>(row: T): T & Pick<Place, 'tags' | 'status' | 'rating' | 'trip_id'> {
  return {
    ...row,
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: row.status === 'wishlist' ? 'wishlist' : 'visited',
    rating: row.rating ?? null,
    trip_id: row.trip_id ?? null,
  };
}

// ─── Profil ──────────────────────────────────────────────────────────────
export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<Profile, 'display_name' | 'home_country_code'>>,
): Promise<Profile> {
  // upsert, så det også virker for brugere oprettet før triggeren fandtes
  return check(
    await supabase
      .from('profiles')
      .upsert({ id: userId, ...patch })
      .select()
      .single(),
  ) as Profile;
}

// ─── Steder ──────────────────────────────────────────────────────────────
interface PlaceRow extends Place {
  photo_count: { count: number }[];
  cover: { storage_path: string }[];
}

export async function listPlaces(): Promise<PlaceSummary[]> {
  const rows = check(
    await supabase
      .from('places')
      .select('*, photo_count:photos(count), cover:photos(storage_path)')
      .order('visited_from', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('created_at', { referencedTable: 'cover', ascending: true })
      .limit(1, { referencedTable: 'cover' }),
  ) as unknown as PlaceRow[];

  const coverPaths = rows.map((r) => r.cover[0]?.storage_path).filter((p): p is string => Boolean(p));
  const urls = coverPaths.length ? await signedUrls(coverPaths) : new Map<string, string>();

  return rows.map(({ photo_count, cover, ...place }) => ({
    ...normalize(place),
    photo_count: photo_count[0]?.count ?? 0,
    cover_url: cover[0] ? (urls.get(cover[0].storage_path) ?? null) : null,
  }));
}

export async function getPlace(id: string): Promise<Place> {
  return normalize(check(await supabase.from('places').select('*').eq('id', id).single()) as Place);
}

export async function createPlace(input: PlaceInput): Promise<Place> {
  return normalize(check(await supabase.from('places').insert(input).select().single()) as Place);
}

export async function updatePlace(id: string, input: PlaceInput): Promise<Place> {
  return normalize(check(await supabase.from('places').update(input).eq('id', id).select().single()) as Place);
}

export async function patchPlace(id: string, patch: Partial<PlaceInput>): Promise<Place> {
  return normalize(check(await supabase.from('places').update(patch).eq('id', id).select().single()) as Place);
}

/** Besøgte steder med de første billeder – til tidslinjen */
export async function listPlacesWithPhotos(photosPerPlace = 8): Promise<PlaceWithPhotos[]> {
  type Row = Place & {
    photo_count: { count: number }[];
    pics: { id: string; storage_path: string; caption: string | null }[];
  };
  const rows = check(
    await supabase
      .from('places')
      // Billederne skal have et alias (pics) – ellers rammer sorteringen også optællingen
      .select('*, photo_count:photos(count), pics:photos(id, storage_path, caption)')
      .eq('status', 'visited')
      .order('visited_from', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('created_at', { referencedTable: 'pics', ascending: true })
      .limit(photosPerPlace, { referencedTable: 'pics' }),
  ) as unknown as Row[];

  const paths = rows.flatMap((r) => r.pics.map((p) => p.storage_path));
  const urls = paths.length ? await signedUrls(paths) : new Map<string, string>();
  return rows.map(({ photo_count, pics, ...place }) => ({
    ...normalize(place),
    photo_count: photo_count[0]?.count ?? 0,
    photos: pics.map((p) => ({ id: p.id, caption: p.caption, url: urls.get(p.storage_path) ?? '' })),
  }));
}

export async function deletePlace(id: string): Promise<void> {
  // Fjern først filerne – rækkerne i photos slettes automatisk (on delete cascade)
  const { data: photos, error } = await supabase.from('photos').select('storage_path').eq('place_id', id);
  if (error) throw error;
  const paths = (photos ?? []).map((p) => p.storage_path as string);
  if (paths.length) {
    const { error: rmErr } = await supabase.storage.from(BUCKET).remove(paths);
    if (rmErr) throw rmErr;
  }
  const { error: delErr } = await supabase.from('places').delete().eq('id', id);
  if (delErr) throw delErr;
}

// ─── Billeder ────────────────────────────────────────────────────────────
export async function listPhotos(placeId: string): Promise<PhotoWithUrl[]> {
  const rows = check(
    await supabase.from('photos')
      .select('*')
      .eq('place_id', placeId)
      // I den rækkefølge billederne er taget; billeder uden dato til sidst
      .order('taken_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  ) as Photo[];
  return withUrls(rows);
}

export type UploadedPhoto = PhotoWithUrl & { meta: PhotoMeta };

/**
 * Uploader et billede. Optagelsestidspunktet læses fra EXIF (eller gives med, hvis det
 * allerede er læst). Selve filen gemmes uden EXIF – så din GPS-position ikke ligger i filen.
 */
export async function uploadPhoto(
  userId: string,
  placeId: string,
  file: File,
  meta?: PhotoMeta,
): Promise<UploadedPhoto> {
  const settings = getSettings();
  const [img, info] = await Promise.all([prepareImage(file, settings.photoQuality), meta ?? readPhotoMeta(file)]);
  const path = `${userId}/${placeId}/${crypto.randomUUID()}.jpg`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, img.blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('photos')
    .insert({
      place_id: placeId,
      storage_path: path,
      width: img.width,
      height: img.height,
      // Kun hvis brugeren vil have det gemt (Indstillinger → Billeder)
      taken_at: settings.saveTakenAt ? (info.takenAt?.toISOString() ?? null) : null,
    })
    .select()
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]); // ryd op, så der ikke ligger forældreløse filer
    throw error;
  }
  const [photo] = await withUrls([data as Photo]);
  return { ...photo, meta: info };
}

export async function updatePhotoCaption(id: string, caption: string | null): Promise<void> {
  const { error } = await supabase.from('photos').update({ caption }).eq('id', id);
  if (error) throw error;
}

export async function deletePhoto(photo: Photo): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([photo.storage_path]);
  if (error) throw error;
  const { error: delErr } = await supabase.from('photos').delete().eq('id', photo.id);
  if (delErr) throw delErr;
  urlCache.delete(photo.storage_path);
}

// ─── Rejser ──────────────────────────────────────────────────────────────
export async function listTrips(): Promise<Trip[]> {
  return check(await supabase.from('trips').select('*').order('created_at', { ascending: false })) as Trip[];
}

export async function getTrip(id: string): Promise<Trip> {
  return check(await supabase.from('trips').select('*').eq('id', id).single()) as Trip;
}

export async function createTrip(name: string, description: string | null = null): Promise<Trip> {
  return check(await supabase.from('trips').insert({ name, description }).select().single()) as Trip;
}

export async function updateTrip(id: string, patch: Partial<Pick<Trip, 'name' | 'description'>>): Promise<Trip> {
  return check(await supabase.from('trips').update(patch).eq('id', id).select().single()) as Trip;
}

/** Sletter kun rejsen – stederne bliver liggende (trip_id sættes til null) */
export async function deleteTrip(id: string): Promise<void> {
  const { error } = await supabase.from('trips').delete().eq('id', id);
  if (error) throw error;
}
