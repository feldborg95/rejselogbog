// Læser optagelsestidspunkt og GPS-position fra billedets metadata (EXIF).
// Biblioteket hentes først, når der faktisk uploades billeder.

export interface PhotoMeta {
  /** Hvornår billedet blev taget (kameraets lokale tid) */
  takenAt: Date | null;
  lat: number | null;
  lng: number | null;
}

const EMPTY: PhotoMeta = { takenAt: null, lat: null, lng: null };

function validDate(d: unknown): Date | null {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  // Kameraer uden indstillet ur skriver fx år 1970 eller 2000-01-01
  if (y < 1990 || d.getTime() > Date.now() + 86_400_000) return null;
  return d;
}

export async function readPhotoMeta(file: File): Promise<PhotoMeta> {
  try {
    const { default: exifr } = await import('exifr');
    const data = (await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: false,
      icc: false,
      iptc: false,
      jfif: false,
      ihdr: false,
    })) as Record<string, unknown> | undefined;
    if (!data) return EMPTY;

    const takenAt = validDate(data.DateTimeOriginal) ?? validDate(data.CreateDate) ?? validDate(data.ModifyDate);
    let lat = typeof data.latitude === 'number' ? data.latitude : null;
    let lng = typeof data.longitude === 'number' ? data.longitude : null;
    // 0,0 ("Null Island") betyder i praksis "ingen GPS"
    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      lat = null;
      lng = null;
    }
    return { takenAt, lat, lng };
  } catch {
    return EMPTY; // ingen eller ulæselig EXIF – billedet kan stadig uploades
  }
}

/** Dato som "YYYY-MM-DD" ud fra kameraets lokale tid */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Første og sidste dag blandt en række tidspunkter */
export function dayRange(dates: (Date | null | undefined)[]): { from: string | null; to: string | null } {
  const days = dates.filter((d): d is Date => d instanceof Date).map(isoDay).sort();
  return { from: days[0] ?? null, to: days[days.length - 1] ?? null };
}
