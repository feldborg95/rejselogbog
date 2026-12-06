// Gendan fra backup: læser en ZIP-fil fra "Download alt" og lægger indholdet ind på
// kontoen igen. Steder, der allerede findes, springes over, så man trygt kan gendanne
// den samme backup flere gange.
import { strFromU8, unzipSync } from 'fflate';
import { createJournalEntry, createPlace, createTrip, savePhotoOrder, setCoverPhoto, updatePhotoCaption, uploadPhoto } from './api';
import { saveProfile, saveSettings } from './account';
import type { PhotoMeta } from './exif';
import type { Place, PlaceInput, Profile, Trip, UserSettings } from './types';
import { t } from '../i18n';

export interface BackupPhoto {
  id: string;
  file: string | null;
  caption: string | null;
  taken_at: string | null;
  /** Var det stedets forsidebillede? (findes fra version 5) */
  is_cover?: boolean;
}

export interface BackupPlace extends Place {
  trip_name: string | null;
  photos: BackupPhoto[];
  /** Dagbog (findes kun i backups fra version 7 og frem) */
  journal?: { date: string; text: string }[];
}

export interface Backup {
  exportedAt: string;
  profile: (Profile & { settings?: Partial<UserSettings> | null }) | null;
  trips: Trip[];
  places: BackupPlace[];
  /** Billedfiler fra ZIP'en (sti → indhold) */
  files: Map<string, Uint8Array>;
  photoCount: number;
  /** Antal billeder, der faktisk ligger i filen (0 for "kun data") */
  filesIncluded: number;
}

/**
 * Pak ud direkte (ikke i en baggrunds-worker): billederne ligger ukomprimeret i ZIP'en,
 * så det går hurtigt – og det virker også, hvor browseren ikke tillader workers.
 */
async function unzipFiles(data: Uint8Array): Promise<Record<string, Uint8Array>> {
  await new Promise((r) => setTimeout(r, 0)); // lad "Læser backup…" blive vist først
  return unzipSync(data);
}

/** Læs og kontrollér en backup-fil */
export async function parseBackup(file: Blob): Promise<Backup> {
  let files: Record<string, Uint8Array>;
  try {
    files = await unzipFiles(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error(t("Filen kunne ikke åbnes. Vælg den ZIP-fil, du har hentet under \"Dine data\"."));
  }
  const raw = files['data.json'];
  if (!raw) throw new Error(t("Det ligner ikke en backup fra Rejselogbog (data.json mangler)."));
  let json: {
    app?: string;
    format?: number;
    exported_at?: string;
    profile?: Backup['profile'];
    trips?: Trip[];
    places?: BackupPlace[];
  };
  try {
    json = JSON.parse(strFromU8(raw));
  } catch {
    throw new Error(t("Backupens data.json er beskadiget."));
  }
  if (json.app !== 'Rejselogbog' || json.format !== 1) {
    throw new Error(t("Det ligner ikke en backup fra Rejselogbog – eller den er fra en nyere version af appen."));
  }

  const images = new Map<string, Uint8Array>();
  for (const [path, bytes] of Object.entries(files)) if (path.startsWith('billeder/') && path.endsWith('.jpg')) images.set(path, bytes);

  const places = (json.places ?? []).map((p) => ({ ...p, tags: p.tags ?? [], photos: p.photos ?? [], journal: p.journal ?? [] }));
  return {
    exportedAt: json.exported_at ?? '',
    profile: json.profile ?? null,
    trips: json.trips ?? [],
    places,
    files: images,
    photoCount: places.reduce((n, p) => n + p.photos.length, 0),
    filesIncluded: places.reduce((n, p) => n + p.photos.filter((ph) => ph.file && images.has(ph.file)).length, 0),
  };
}

// ─── Plan: hvad er nyt, hvad findes allerede? ────────────────────────────
type Comparable = Pick<Place, 'name' | 'lat' | 'lng' | 'visited_from'>;

/** Samme navn, samme sted (±100 m) og samme startdato = samme sted */
export function placeKey(p: Comparable): string {
  return [p.name.trim().toLowerCase(), p.lat.toFixed(3), p.lng.toFixed(3), p.visited_from ?? ''].join('|');
}

export interface RestorePlan {
  toCreate: BackupPlace[];
  duplicates: BackupPlace[];
  /** Rejser, der skal oprettes (navn → beskrivelse) */
  newTrips: { name: string; description: string | null }[];
  /** Rejser i backuppen, der matcher en eksisterende rejse på navn */
  existingTrips: Map<string, string>;
  photos: number;
}

export function planRestore(backup: Pick<Backup, 'places' | 'trips'>, existingPlaces: Comparable[], existingTrips: Pick<Trip, 'id' | 'name'>[]): RestorePlan {
  const have = new Set(existingPlaces.map(placeKey));
  const toCreate: BackupPlace[] = [];
  const duplicates: BackupPlace[] = [];
  for (const p of backup.places) {
    const key = placeKey(p);
    if (have.has(key)) duplicates.push(p);
    else {
      toCreate.push(p);
      have.add(key); // også dubletter inde i selve backuppen
    }
  }

  const tripByName = new Map(existingTrips.map((t) => [t.name.trim().toLowerCase(), t.id]));
  const usedTripIds = new Set(toCreate.map((p) => p.trip_id).filter(Boolean));
  const existing = new Map<string, string>();
  const newTrips: RestorePlan['newTrips'] = [];
  for (const t of backup.trips.filter((t) => usedTripIds.has(t.id))) {
    const match = tripByName.get(t.name.trim().toLowerCase());
    if (match) existing.set(t.id, match);
    else newTrips.push({ name: t.name, description: t.description });
  }
  return {
    toCreate,
    duplicates,
    newTrips,
    existingTrips: existing,
    photos: toCreate.reduce((n, p) => n + p.photos.length, 0),
  };
}

// ─── Gendan ──────────────────────────────────────────────────────────────
export interface RestoreResult {
  places: number;
  trips: number;
  photos: number;
  journal: number;
  skipped: number;
  failed: string[];
}

export type Uploader = (userId: string, placeId: string, file: File, meta: PhotoMeta) => Promise<{ id: string }>;

export async function restoreBackup(
  userId: string,
  backup: Backup,
  plan: RestorePlan,
  options: { profile: boolean },
  onProgress: (done: number, total: number, label: string) => void,
  uploader: Uploader = uploadPhoto,
): Promise<RestoreResult> {
  const result: RestoreResult = { places: 0, trips: 0, photos: 0, journal: 0, skipped: plan.duplicates.length, failed: [] };
  const total = plan.toCreate.length + plan.photos;
  let done = 0;
  const step = (label: string) => onProgress(done, total, label);

  // Rejser: genbrug eksisterende med samme navn, opret resten
  const tripIds = new Map(plan.existingTrips);
  for (const trip of backup.trips) {
    const fresh = plan.newTrips.find((n) => n.name === trip.name);
    if (!fresh || tripIds.has(trip.id)) continue;
    try {
      tripIds.set(trip.id, (await createTrip(trip.name, trip.description)).id);
      result.trips++;
    } catch (err) {
      result.failed.push(t('Rejsen "{0}": {1}', { 0: trip.name, 1: (err as Error).message }));
    }
  }

  for (const p of plan.toCreate) {
    step(t('Gendanner {0}…', { 0: p.name }));
    const input: PlaceInput = {
      name: p.name,
      country: p.country,
      country_code: p.country_code,
      lat: p.lat,
      lng: p.lng,
      visited_from: p.visited_from,
      visited_to: p.visited_to,
      notes: p.notes,
      trip_id: p.trip_id ? (tripIds.get(p.trip_id) ?? null) : null,
      status: p.status === 'wishlist' ? 'wishlist' : 'visited',
      rating: p.rating ?? null,
      tags: p.tags ?? [],
    };
    let placeId: string;
    try {
      placeId = (await createPlace(input)).id;
      result.places++;
    } catch (err) {
      result.failed.push(`${p.name}: ${(err as Error).message}`);
      done += 1 + p.photos.length;
      continue;
    }
    done++;

    for (const e of p.journal ?? []) {
      try {
        await createJournalEntry(placeId, e.date, e.text);
        result.journal++;
      } catch (err) {
        result.failed.push(t('Dagbog fra {0}: {1}', { 0: p.name, 1: (err as Error).message }));
      }
    }

    const restored: { id: string; sort_order: null }[] = [];
    for (const ph of p.photos) {
      const bytes = ph.file ? backup.files.get(ph.file) : undefined;
      if (bytes) {
        try {
          const file = new File([bytes as BlobPart], ph.file!.split('/').pop()!, { type: 'image/jpeg' });
          const uploaded = await uploader(userId, placeId, file, {
            takenAt: ph.taken_at ? new Date(ph.taken_at) : null,
            lat: null,
            lng: null,
          });
          if (ph.caption) await updatePhotoCaption(uploaded.id, ph.caption);
          if (ph.is_cover) await setCoverPhoto(placeId, uploaded.id).catch(() => undefined);
          restored.push({ id: uploaded.id, sort_order: null });
          result.photos++;
        } catch (err) {
          result.failed.push(t('Billede fra {0}: {1}', { 0: p.name, 1: (err as Error).message }));
        }
      }
      done++;
      step(t('Gendanner billeder fra {0}…', { 0: p.name }));
    }
    // Backuppen har billederne i den rækkefølge, de blev vist i
    if (restored.length > 1) await savePhotoOrder(restored).catch(() => undefined);
  }

  if (options.profile && backup.profile) {
    try {
      await saveProfile(userId, {
        display_name: backup.profile.display_name,
        home_country_code: backup.profile.home_country_code,
      });
      if (backup.profile.settings) await saveSettings(userId, backup.profile.settings);
    } catch (err) {
      result.failed.push(t('Profil: {0}', { 0: (err as Error).message }));
    }
  }
  onProgress(total, total, t('Færdig'));
  return result;
}
