import { t } from '../i18n';
// Gør billeder klar til upload: konverterer HEIC (iPhone), retter rotation og
// skalerer ned, så et 12 MB mobilbillede typisk bliver ~500 KB.
// Standard: 2048 px (~0,5 MB). Høj: 3072 px (~1,2 MB) – flottere, men fylder mere.
const SIZES = { standard: { side: 2048, quality: 0.85 }, high: { side: 3072, quality: 0.9 } } as const;
/** Miniature til oversigter (gallerier, kort, tidslinje): ~40 KB */
const THUMB = { side: 640, quality: 0.75 };

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
  /** Lille udgave til oversigter */
  thumb: Blob;
}

function isHeic(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  // imageOrientation: 'from-image' respekterer EXIF-rotation
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

/** Tegn billedet i en given maks-størrelse og lav en JPEG (uden metadata) */
async function render(bitmap: ImageBitmap, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t("Din browser kan ikke behandle billeder"));
  ctx.fillStyle = '#fff'; // gennemsigtige PNG'er får hvid baggrund i JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error(t("Billedet kunne ikke komprimeres"));
  return { blob, width, height };
}

export async function prepareImage(file: File, size: keyof typeof SIZES = 'standard'): Promise<PreparedImage> {
  const { side, quality } = SIZES[size];
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    if (!isHeic(file)) throw new Error(t("Filen kunne ikke læses som et billede"));
    // Kun Safari kan selv læse HEIC – andre browsere får en konverter (hentes kun ved behov)
    const { default: heic2any } = await import('heic2any');
    const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality });
    bitmap = await decode(Array.isArray(converted) ? converted[0] : converted);
  }
  try {
    const main = await render(bitmap, side, quality);
    const thumb = await render(bitmap, THUMB.side, THUMB.quality);
    return { ...main, thumb: thumb.blob };
  } finally {
    bitmap.close();
  }
}

/** Miniature ud fra et allerede gemt billede (til ældre billeder uden miniature) */
export async function thumbnailFromBlob(blob: Blob): Promise<Blob> {
  const bitmap = await decode(blob);
  try {
    return (await render(bitmap, THUMB.side, THUMB.quality)).blob;
  } finally {
    bitmap.close();
  }
}

/** Kvadratisk profilbillede (512 px, beskåret om midten), uden metadata */
export async function prepareAvatar(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    if (!isHeic(file)) throw new Error(t("Filen kunne ikke læses som et billede"));
    const { default: heic2any } = await import('heic2any');
    const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    bitmap = await decode(Array.isArray(converted) ? converted[0] : converted);
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const out = Math.min(512, side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(t("Din browser kan ikke behandle billeder"));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out, out);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error(t("Billedet kunne ikke komprimeres"));
    return blob;
  } finally {
    bitmap.close();
  }
}
