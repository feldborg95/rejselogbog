// "Dine data": eksport af alt til en ZIP-fil og permanent sletning af kontoen.
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate';
import { supabase } from './supabase';
import { saveSettings } from './account';
import type { JournalEntry, Photo, Place, Profile, Trip } from './types';
import { PREFS_KEY, URL_STORE } from './storageKeys';
import { lang, locale, t } from '../i18n';

const BUCKET = 'photos';
const PAGE = 1000; // Supabase returnerer højst 1000 rækker ad gangen

async function fetchAll<T>(table: string, order = 'created_at'): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(order, { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return rows;
  }
}

export interface DataCounts {
  places: number;
  wishes: number;
  trips: number;
  photos: number;
}

export async function countMyData(): Promise<DataCounts> {
  const count = async (table: string, filter?: [string, string]) => {
    let q = supabase.from(table).select('id', { count: 'exact', head: true });
    if (filter) q = q.eq(filter[0], filter[1]);
    const { count: n, error } = await q;
    if (error) throw error;
    return n ?? 0;
  };
  const [places, wishes, trips, photos] = await Promise.all([
    count('places', ['status', 'visited']),
    count('places', ['status', 'wishlist']),
    count('trips'),
    count('photos'),
  ]);
  return { places, wishes, trips, photos };
}

// ─── Eksport ─────────────────────────────────────────────────────────────
const safe = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'uden navn';

function csvCell(v: unknown): string {
  const s = v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const README_DA = (date: string, withPhotos: boolean) => `REJSELOGBOG – DINE DATA
Eksporteret ${date}

Det her er alt, hvad Rejselogbog har gemt om dig. Filerne er i åbne formater,
så du kan bruge dem uden appen:

  data.json       Alt samlet: profil, indstillinger, rejser, steder, dagbog og billeder (til programmer)
  steder.csv      Dine steder som regneark – kan åbnes i Excel, Numbers eller Google Sheets
  steder.geojson  Dine steder som kortpunkter – kan åbnes i fx Google Earth eller geojson.io
${withPhotos ? '  billeder/       Dine billeder, én mappe pr. sted (navngivet "dato stednavn")\n' : '  (Billederne er ikke med i denne eksport)\n'}
Billederne er de formindskede kopier, appen har gemt, uden GPS og andre metadata.
`;

const README_EN = (date: string, withPhotos: boolean) => `REJSELOGBOG – YOUR DATA
Exported ${date}

This is everything Rejselogbog has stored about you. The files use open formats,
so you can use them without the app:

  data.json       Everything in one file: profile, settings, trips, places, journal and photos (for software)
  steder.csv      Your places as a spreadsheet – opens in Excel, Numbers or Google Sheets
  steder.geojson  Your places as map points – opens in e.g. Google Earth or geojson.io
${withPhotos ? '  billeder/       Your photos, one folder per place (named "date place")\n' : '  (Photos are not included in this export)\n'}
The photos are the resized copies stored by the app, without GPS or other metadata.
(File and folder names are kept in Danish so backups can be restored in any language.)
`;

const README = (date: string, withPhotos: boolean) => (lang === 'en' ? README_EN : README_DA)(date, withPhotos);

export interface ExportProgress {
  done: number;
  total: number;
  label: string;
}

export async function exportMyData(
  withPhotos: boolean,
  onProgress: (p: ExportProgress) => void,
): Promise<{ blob: Blob; filename: string }> {
  onProgress({ done: 0, total: 1, label: t("Henter dine data…") });
  const { data: auth } = await supabase.auth.getUser();
  const [profiles, trips, places, photos, journal] = await Promise.all([
    fetchAll<Profile>('profiles'),
    fetchAll<Trip>('trips'),
    fetchAll<Place>('places'),
    fetchAll<Photo>('photos'),
    // Dagbogen findes først efter databaseopdateringen – mangler den, eksporteres resten
    fetchAll<JournalEntry>('journal_entries', 'entry_date').catch(() => [] as JournalEntry[]),
  ]);

  // Mappe pr. sted: "2024-12-01 Lissabon" (unik)
  const folders = new Map<string, string>();
  const used = new Set<string>();
  for (const p of places) {
    let name = safe(`${p.visited_from ?? 'uden dato'} ${p.name}`);
    if (used.has(name)) name = `${name} (${p.id.slice(0, 4)})`;
    used.add(name);
    folders.set(p.id, `billeder/${name}`);
  }
  const photoFile = new Map<string, string>();
  const perPlace = new Map<string, number>();
  // Daterede billeder i optagelsesrækkefølge, derefter billeder uden dato
  // Samme rækkefølge som i appen: egen rækkefølge, så optagelsestid, så upload
  const sortedPhotos = [...photos].sort(
    (a, b) =>
      (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) ||
      Number(!a.taken_at) - Number(!b.taken_at) ||
      (a.taken_at ?? a.created_at).localeCompare(b.taken_at ?? b.created_at),
  );
  for (const ph of sortedPhotos) {
    const n = (perPlace.get(ph.place_id) ?? 0) + 1;
    perPlace.set(ph.place_id, n);
    const date = ph.taken_at ? ` ${ph.taken_at.slice(0, 10)}` : '';
    photoFile.set(ph.id, `${folders.get(ph.place_id) ?? 'billeder/andet'}/${String(n).padStart(3, '0')}${date}.jpg`);
  }

  const tripName = new Map(trips.map((t) => [t.id, t.name]));
  const exportedAt = new Date();

  const json = {
    app: 'Rejselogbog',
    format: 1,
    exported_at: exportedAt.toISOString(),
    account: { email: auth.user?.email ?? null, created_at: auth.user?.created_at ?? null },
    profile: profiles[0] ?? null,
    trips,
    places: places.map((p) => ({
      ...p,
      trip_name: p.trip_id ? (tripName.get(p.trip_id) ?? null) : null,
      photos: sortedPhotos
        .filter((ph) => ph.place_id === p.id)
        .map((ph) => ({
          id: ph.id,
          file: withPhotos ? photoFile.get(ph.id) : null,
          caption: ph.caption,
          taken_at: ph.taken_at,
          is_cover: p.cover_photo_id === ph.id,
          width: ph.width,
          height: ph.height,
          uploaded_at: ph.created_at,
        })),
      journal: journal
        .filter((e) => e.place_id === p.id)
        .map((e) => ({ date: e.entry_date, text: e.body, written_at: e.created_at })),
    })),
  };

  const header = ['Navn', 'Land', 'Landekode', 'Fra', 'Til', 'Status', 'Stjerner', 'Mærker', 'Rejse', 'Breddegrad', 'Længdegrad', 'Billeder', 'Noter'].map((h) => t(h));
  const csv =
    '﻿' + // BOM, så Excel viser æ, ø og å korrekt
    [header, ...places.map((p) => [
      p.name,
      p.country,
      p.country_code,
      p.visited_from,
      p.visited_to,
      t(p.status === 'wishlist' ? 'Ønske' : 'Besøgt'),
      p.rating,
      p.tags,
      p.trip_id ? tripName.get(p.trip_id) : '',
      p.lat,
      p.lng,
      perPlace.get(p.id) ?? 0,
      p.notes,
    ])]
      .map((row) => row.map(csvCell).join(';'))
      .join('\r\n');

  const geojson = {
    type: 'FeatureCollection',
    features: places.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: {
        name: p.name,
        country: p.country,
        visited_from: p.visited_from,
        visited_to: p.visited_to,
        status: p.status,
        rating: p.rating,
        tags: p.tags,
        trip: p.trip_id ? tripName.get(p.trip_id) : null,
        notes: p.notes,
      },
    })),
  };

  // Byg ZIP-filen løbende
  const chunks: Uint8Array[] = [];
  let finish!: () => void;
  let fail!: (e: Error) => void;
  const finished = new Promise<void>((res, rej) => {
    finish = res;
    fail = rej;
  });
  const zip = new Zip((err, chunk, final) => {
    if (err) return fail(err);
    chunks.push(chunk);
    if (final) finish();
  });
  const add = (name: string, data: Uint8Array, compress: boolean) => {
    const f = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(f);
    f.push(data, true);
  };

  const date = exportedAt.toISOString().slice(0, 10);
  add('LÆS MIG.txt', strToU8(README(exportedAt.toLocaleString(locale()), withPhotos)), true);
  add('data.json', strToU8(JSON.stringify(json, null, 2)), true);
  add('steder.csv', strToU8(csv), true);
  add('steder.geojson', strToU8(JSON.stringify(geojson, null, 2)), true);

  const failed: string[] = [];
  if (withPhotos && photos.length) {
    let done = 0;
    onProgress({ done, total: photos.length, label: t("Henter billeder…") });
    // Hent 4 billeder ad gangen
    const queue = [...sortedPhotos];
    const worker = async () => {
      for (let ph = queue.shift(); ph; ph = queue.shift()) {
        const { data, error } = await supabase.storage.from(BUCKET).download(ph.storage_path);
        if (error || !data) failed.push(ph.storage_path);
        else add(photoFile.get(ph.id)!, new Uint8Array(await data.arrayBuffer()), false); // JPEG kan ikke komprimeres mere
        onProgress({ done: ++done, total: photos.length, label: t("Henter billeder…") });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
  if (failed.length) {
    add('FEJL.txt', strToU8(`${t('Disse billeder kunne ikke hentes:')}\n${failed.join('\n')}\n`), true);
  }

  zip.end();
  await finished;
  // Husk hvornår der sidst er taget backup – så appen kan minde dig om det (fejler det, er det ikke vigtigt)
  if (auth.user) await saveSettings(auth.user.id, { lastBackupAt: exportedAt.toISOString() }).catch(() => undefined);
  return {
    blob: new Blob(chunks as BlobPart[], { type: 'application/zip' }),
    filename: `rejselogbog-${withPhotos ? 'alt' : 'data'}-${date}.zip`,
  };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ─── Sletning af konto ───────────────────────────────────────────────────
/** Alle filer i brugerens mappe i billedlageret – også "forældreløse" filer */
async function listAllFiles(userId: string): Promise<string[]> {
  const paths = new Set<string>();
  const listDir = async (dir: string) => {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await supabase.storage.from(BUCKET).list(dir, { limit: PAGE, offset });
      if (error) throw error;
      for (const item of data ?? []) {
        // Mapper har intet id; filer har
        if (item.id) paths.add(`${dir}/${item.name}`);
        else await listDir(`${dir}/${item.name}`);
      }
      if (!data || data.length < PAGE) break;
    }
  };
  await listDir(userId);
  for (const ph of await fetchAll<Photo>('photos')) paths.add(ph.storage_path);
  return [...paths];
}

export async function deleteMyAccount(userId: string, onProgress: (label: string) => void): Promise<void> {
  onProgress(t('Finder dine billeder…'));
  const files = await listAllFiles(userId);
  for (let i = 0; i < files.length; i += 100) {
    onProgress(t('Sletter billeder… {0} af {1}', { 0: Math.min(i + 100, files.length), 1: files.length }));
    const { error } = await supabase.storage.from(BUCKET).remove(files.slice(i, i + 100));
    if (error) throw error;
  }
  onProgress(t('Sletter konto og alle data…'));
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    if (/delete_my_account|function/i.test(error.message)) {
      throw new Error(t("Databasen mangler funktionen til at slette kontoen. Kør supabase/schema.sql igen i Supabase og prøv igen."));
    }
    throw error;
  }
  // Ryd også det, appen har gemt i denne browser
  try {
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(URL_STORE);
  } catch {
    // ignorer
  }
  await supabase.auth.signOut({ scope: 'local' });
}
