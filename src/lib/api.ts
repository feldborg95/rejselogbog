import { supabase } from './supabase';
import { prepareImage, thumbnailFromBlob } from './image';
import { readPhotoMeta, type PhotoMeta } from './exif';
import { getSettings } from './account';
import { URL_STORE } from './storageKeys';
import type { JournalEntry, Photo, PhotoWithUrl, Place, PlaceInput, PlaceSummary, PlaceWithPhotos, Profile, Trip } from './types';
import { t } from '../i18n';

const BUCKET = 'photos';
const URL_TTL = 60 * 60 * 6; // signerede links gælder 6 timer

export function errorMessage(err: unknown): string {
  if (isNetworkError(err)) return t('Ingen forbindelse til internettet. Tjek dit net, og prøv igen.');
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
  return t('Der opstod en ukendt fejl');
}

function check<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  if (res.data == null) throw new Error(t("Ikke fundet"));
  return res.data as NonNullable<T>;
}

// ─── Signerede billed-links (bucket'en er privat) ─────────────────────────
// Cache, så samme billede får samme URL og browseren kan genbruge sin cache.
// Linkene huskes også i browseren, så billederne kan vises fra enhedens cache uden net.
type UrlEntry = { url: string; expires: number };
const urlCache = new Map<string, UrlEntry>(loadUrlCache());

function loadUrlCache(): [string, UrlEntry][] {
  try {
    return Object.entries(JSON.parse(localStorage.getItem(URL_STORE) ?? '{}') as Record<string, UrlEntry>);
  } catch {
    return [];
  }
}

// Gemmes med det samme – navigerer man videre, før en forsinket gemning når at ske,
// mangler linkene ellers, når man senere er uden net.
function saveUrlCache() {
  try {
    if (urlCache.size > 1500) {
      // Kun de nyeste links, så det ikke vokser for evigt
      const keep = [...urlCache.entries()].sort((a, b) => b[1].expires - a[1].expires).slice(0, 1200);
      urlCache.clear();
      for (const [k, v] of keep) urlCache.set(k, v);
    }
    localStorage.setItem(URL_STORE, JSON.stringify(Object.fromEntries(urlCache)));
  } catch {
    // fx privat browsing – så virker det bare kun online
  }
}

/** Netværksfejl (ingen forbindelse) i modsætning til fejl fra serveren */
export function isNetworkError(err: unknown): boolean {
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : '';
  return (typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
}

let signingOffline = false;

/** Stien til et billedes miniature: abc.jpg → abc.thumb.jpg */
export function thumbPath(path: string): string {
  return path.replace(/\.jpg$/i, '') + '.thumb.jpg';
}

async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const result = new Map<string, string>();
  const missing: string[] = [];
  for (const p of new Set(paths)) {
    const hit = urlCache.get(p);
    if (hit && hit.expires > now + 60_000) result.set(p, hit.url);
    else missing.push(p);
  }
  signingOffline = false;
  if (missing.length > 0) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(missing, URL_TTL);
    if (error) {
      if (!isNetworkError(error)) throw error;
      // Uden net: brug de links, vi har set før – billederne ligger i enhedens cache
      signingOffline = true;
      for (const p of missing) {
        const old = urlCache.get(p);
        if (old) result.set(p, old.url);
      }
      return result;
    }
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        result.set(item.path, item.signedUrl);
        urlCache.set(item.path, { url: item.signedUrl, expires: now + URL_TTL * 1000 });
      }
    }
    saveUrlCache();
  }
  return result;
}

// Miniaturer, vi ved ikke findes (ældre billeder) – så vi ikke spørger igen
const noThumb = new Set<string>();

/**
 * Link til miniaturen for hvert billede – eller til originalen, hvis billedet
 * er uploadet, før appen lavede miniaturer.
 */
async function thumbUrls(paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths)];
  const tryThumbs = unique.filter((p) => !noThumb.has(p));
  const thumbs = tryThumbs.length ? await signedUrls(tryThumbs.map(thumbPath)) : new Map<string, string>();
  const offline = signingOffline;
  const result = new Map<string, string>();
  const fallback: string[] = [];
  for (const p of unique) {
    const t = thumbs.get(thumbPath(p));
    if (t) result.set(p, t);
    else {
      if (!offline) noThumb.add(p); // uden net ved vi ikke, om miniaturen findes
      fallback.push(p);
    }
  }
  if (fallback.length) for (const [p, url] of await signedUrls(fallback)) result.set(p, url);
  return result;
}

async function withUrls(photos: Photo[]): Promise<PhotoWithUrl[]> {
  const paths = photos.map((p) => p.storage_path);
  const [urls, thumbs] = await Promise.all([signedUrls(paths), thumbUrls(paths)]);
  return photos.map((p) => {
    const url = urls.get(p.storage_path) ?? '';
    return { ...p, url, thumb_url: thumbs.get(p.storage_path) ?? url };
  });
}

// Sørger for, at nye felter altid har en værdi – også hvis databasen endnu
// ikke er opdateret med schema.sql (så går appen ikke ned med en hvid skærm)
function normalize<T extends Partial<Place>>(row: T): T & Pick<Place, 'tags' | 'status' | 'rating' | 'trip_id' | 'cover_photo_id'> {
  return {
    ...row,
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: row.status === 'wishlist' ? 'wishlist' : 'visited',
    rating: row.rating ?? null,
    trip_id: row.trip_id ?? null,
    cover_photo_id: row.cover_photo_id ?? null,
  };
}

/**
 * Er fejlen, at databasen mangler en kolonne? (fx før schema.sql er kørt efter en opdatering)
 * Så kan vi falde tilbage til den gamle måde i stedet for at vise en fejl.
 */
export function isMissingColumn(err: unknown, column: string): boolean {
  const e = err as { code?: string; message?: string } | null;
  return Boolean(e && (e.code === '42703' || e.code === 'PGRST204' || /does not exist|could not find/i.test(e.message ?? '')) && (e.message ?? '').includes(column));
}

const NEEDS_SCHEMA = t('Databasen mangler en opdatering. Kør supabase/schema.sql igen i Supabase (SQL Editor).');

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

  // Selvvalgte forsidebilleder (cover_photo_id) – ellers det første billede
  const chosenIds = rows.map((r) => r.cover_photo_id).filter((id): id is string => Boolean(id));
  const chosen = new Map<string, { storage_path: string; place_id: string }>();
  if (chosenIds.length) {
    const { data } = await supabase.from('photos').select('id, storage_path, place_id').in('id', chosenIds);
    for (const ph of data ?? []) chosen.set(ph.id as string, { storage_path: ph.storage_path as string, place_id: ph.place_id as string });
  }
  const coverPath = (r: PlaceRow) => {
    const c = r.cover_photo_id ? chosen.get(r.cover_photo_id) : undefined;
    return c && c.place_id === r.id ? c.storage_path : r.cover[0]?.storage_path;
  };

  const coverPaths = rows.map(coverPath).filter((p): p is string => Boolean(p));
  const urls = coverPaths.length ? await thumbUrls(coverPaths) : new Map<string, string>();

  return rows.map((row) => {
    const { photo_count, cover: _cover, ...place } = row;
    const path = coverPath(row);
    return {
      ...normalize(place),
      photo_count: photo_count[0]?.count ?? 0,
      cover_url: path ? (urls.get(path) ?? null) : null,
    };
  });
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
  const query = (bySortOrder: boolean) => {
    let q = supabase
      .from('places')
      // Billederne skal have et alias (pics) – ellers rammer sorteringen også optællingen
      .select('*, photo_count:photos(count), pics:photos(id, storage_path, caption)')
      .eq('status', 'visited')
      .order('visited_from', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (bySortOrder) q = q.order('sort_order', { referencedTable: 'pics', ascending: true, nullsFirst: false });
    return q
      .order('taken_at', { referencedTable: 'pics', ascending: true, nullsFirst: false })
      .order('created_at', { referencedTable: 'pics', ascending: true })
      .limit(photosPerPlace, { referencedTable: 'pics' });
  };
  let res = await query(true);
  if (res.error && isMissingColumn(res.error, 'sort_order')) res = await query(false);
  const rows = check(res) as unknown as Row[];

  const paths = rows.flatMap((r) => r.pics.map((p) => p.storage_path));
  const urls = paths.length ? await thumbUrls(paths) : new Map<string, string>();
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
  // Både originaler og miniaturer (findes en miniature ikke, ignoreres den bare)
  const paths = (photos ?? []).flatMap((p) => [p.storage_path as string, thumbPath(p.storage_path as string)]);
  if (paths.length) {
    const { error: rmErr } = await supabase.storage.from(BUCKET).remove(paths);
    if (rmErr) throw rmErr;
  }
  const { error: delErr } = await supabase.from('places').delete().eq('id', id);
  if (delErr) throw delErr;
}

// ─── Billeder ────────────────────────────────────────────────────────────
export async function listPhotos(placeId: string): Promise<PhotoWithUrl[]> {
  const query = (bySortOrder: boolean) => {
    let q = supabase.from('photos').select('*').eq('place_id', placeId);
    // Din egen rækkefølge først; ellers den rækkefølge, billederne er taget i
    if (bySortOrder) q = q.order('sort_order', { ascending: true, nullsFirst: false });
    return q.order('taken_at', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true });
  };
  let res = await query(true);
  if (res.error && isMissingColumn(res.error, 'sort_order')) res = await query(false);
  return withUrls(check(res) as Photo[]);
}

/** Vælg (eller fjern) stedets forsidebillede */
export async function setCoverPhoto(placeId: string, photoId: string | null): Promise<void> {
  const { error } = await supabase.from('places').update({ cover_photo_id: photoId }).eq('id', placeId);
  if (error) throw isMissingColumn(error, 'cover_photo_id') ? new Error(NEEDS_SCHEMA) : error;
}

/** Gem billedernes rækkefølge (kun dem, der har flyttet sig) */
export async function savePhotoOrder(photos: Pick<Photo, 'id' | 'sort_order'>[]): Promise<void> {
  const changed = photos.map((p, i) => ({ id: p.id, sort_order: i, before: p.sort_order })).filter((p) => p.before !== p.sort_order);
  for (let i = 0; i < changed.length; i += 8) {
    const results = await Promise.all(
      changed.slice(i, i + 8).map((p) => supabase.from('photos').update({ sort_order: p.sort_order }).eq('id', p.id)),
    );
    const failed = results.find((r) => r.error)?.error;
    if (failed) throw isMissingColumn(failed, 'sort_order') ? new Error(NEEDS_SCHEMA) : failed;
  }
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
  // Miniaturen er "nice to have": fejler den, vises originalen i stedet
  const thumbUp = await supabase.storage
    .from(BUCKET)
    .upload(thumbPath(path), img.thumb, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  if (thumbUp.error) noThumb.add(path);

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
    await supabase.storage.from(BUCKET).remove([path, thumbPath(path)]); // ryd op, så der ikke ligger forældreløse filer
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
  const { error } = await supabase.storage.from(BUCKET).remove([photo.storage_path, thumbPath(photo.storage_path)]);
  if (error) throw error;
  const { error: delErr } = await supabase.from('photos').delete().eq('id', photo.id);
  if (delErr) throw delErr;
  urlCache.delete(photo.storage_path);
  urlCache.delete(thumbPath(photo.storage_path));
}

/**
 * Laver miniaturer til billeder, der er uploadet før appen kunne det.
 * Returnerer hvor mange der blev lavet.
 */
export async function createMissingThumbnails(onProgress: (done: number, total: number) => void): Promise<number> {
  const all: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('photos').select('storage_path').order('created_at').range(from, from + 999);
    if (error) throw error;
    all.push(...(data ?? []).map((r) => r.storage_path as string));
    if (!data || data.length < 1000) break;
  }
  // Find dem uden miniature: et signeret link kan ikke laves til en fil, der ikke findes
  const missing: string[] = [];
  for (let i = 0; i < all.length; i += 200) {
    const batch = all.slice(i, i + 200);
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(batch.map(thumbPath), 60);
    if (error) throw error;
    const ok = new Set((data ?? []).filter((d) => d.signedUrl).map((d) => d.path));
    missing.push(...batch.filter((p) => !ok.has(thumbPath(p))));
  }
  let done = 0;
  onProgress(0, missing.length);
  for (const path of missing) {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (!error && data) {
      try {
        const thumb = await thumbnailFromBlob(data);
        const up = await supabase.storage
          .from(BUCKET)
          .upload(thumbPath(path), thumb, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
        if (!up.error) noThumb.delete(path);
      } catch {
        // springer over – originalen vises stadig
      }
    }
    onProgress(++done, missing.length);
  }
  return missing.length;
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

// ─── Billedtekster til søgningen ─────────────────────────────────────────
export interface CaptionHit {
  id: string;
  caption: string;
  place_id: string;
  place_name: string;
  country_code: string | null;
}

/**
 * Alle billedtekster (kun billeder med tekst). Hentes samlet, så søgningen kan ignorere
 * accenter ("pasteis" finder "Pastéis") og også virker uden net.
 */
export async function listCaptions(): Promise<CaptionHit[]> {
  const { data, error } = await supabase
    .from('photos')
    .select('id, caption, place_id, places(name, country_code)')
    .not('caption', 'is', null)
    .limit(5000);
  if (error) return []; // søgningen i steder og rejser virker stadig
  type Row = { id: string; caption: string; place_id: string; places: { name: string; country_code: string | null } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    caption: r.caption,
    place_id: r.place_id,
    place_name: r.places?.name ?? '',
    country_code: r.places?.country_code ?? null,
  }));
}

// ─── Dagbog ──────────────────────────────────────────────────────────────
/** Mangler tabellen, fordi schema.sql ikke er kørt efter opdateringen? */
function isMissingTable(err: unknown, table: string): boolean {
  const e = err as { code?: string; message?: string } | null;
  return Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table/i.test(e.message ?? '')) && (e.message ?? '').includes(table));
}

/** Dagbogsindlæg – for ét sted, flere steder eller (uden argument) alle */
export async function listJournal(placeIds?: string[]): Promise<JournalEntry[]> {
  let q = supabase.from('journal_entries').select('*');
  if (placeIds) {
    if (!placeIds.length) return [];
    q = q.in('place_id', placeIds);
  }
  const { data, error } = await q.order('entry_date', { ascending: true }).order('created_at', { ascending: true });
  if (error) {
    if (isMissingTable(error, 'journal_entries')) return []; // resten af appen virker stadig
    throw error;
  }
  return (data ?? []) as JournalEntry[];
}

export async function createJournalEntry(placeId: string, entryDate: string, body: string): Promise<JournalEntry> {
  const res = await supabase.from('journal_entries').insert({ place_id: placeId, entry_date: entryDate, body }).select().single();
  if (res.error && isMissingTable(res.error, 'journal_entries')) throw new Error(NEEDS_SCHEMA);
  return check(res) as JournalEntry;
}

export async function updateJournalEntry(id: string, patch: Partial<Pick<JournalEntry, 'entry_date' | 'body'>>): Promise<JournalEntry> {
  return check(await supabase.from('journal_entries').update(patch).eq('id', id).select().single()) as JournalEntry;
}

export async function deleteJournalEntry(id: string): Promise<void> {
  const { error } = await supabase.from('journal_entries').delete().eq('id', id);
  if (error) throw error;
}
