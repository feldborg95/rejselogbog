// Gør billeder klar til upload: konverterer HEIC (iPhone), retter rotation og
// skalerer ned, så et 12 MB mobilbillede typisk bliver ~500 KB.
// Standard: 2048 px (~0,5 MB). Høj: 3072 px (~1,2 MB) – flottere, men fylder mere.
const SIZES = { standard: { side: 2048, quality: 0.85 }, high: { side: 3072, quality: 0.9 } } as const;
const QUALITY = 0.85;

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

function isHeic(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  // imageOrientation: 'from-image' respekterer EXIF-rotation
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

export async function prepareImage(file: File, size: keyof typeof SIZES = 'standard'): Promise<PreparedImage> {
  const { side: MAX_SIDE, quality } = SIZES[size];
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    if (!isHeic(file)) throw new Error('Filen kunne ikke læses som et billede');
    // Kun Safari kan selv læse HEIC – andre browsere får en konverter (hentes kun ved behov)
    const { default: heic2any } = await import('heic2any');
    const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: QUALITY });
    bitmap = await decode(Array.isArray(converted) ? converted[0] : converted);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Din browser kan ikke behandle billeder');
  ctx.fillStyle = '#fff'; // gennemsigtige PNG'er får hvid baggrund i JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('Billedet kunne ikke komprimeres');
  return { blob, width, height };
}
