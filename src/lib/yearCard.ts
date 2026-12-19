// Tegner et delbart billede af rejseåret (1080×1350 – passer til Instagram/Facebook).
import { flagEmoji } from './geocode';
import type { YearReview } from './yearReview';
import { locale } from '../i18n';
import { t } from '../i18n';

const W = 1080;
const H = 1350;
const FONT = '"Twemoji Country Flags", "Inter Variable", system-ui, -apple-system, "Segoe UI", sans-serif';

async function loadImage(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch {
    return null; // fx hvis billedet ikke må hentes – kortet laves så uden
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Tegn billedet beskåret til at fylde rammen ("object-fit: cover") */
function drawCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number, r: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

export async function drawYearCard(review: YearReview, who: { name: string; avatar: string }): Promise<Blob> {
  await document.fonts?.load(`800 100px ${FONT}`).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Baggrund
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f766e');
  bg.addColorStop(1, '#0b3b38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(94, 234, 212, 0.10)';
  ctx.beginPath();
  ctx.arc(W - 80, 120, 320, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(249, 115, 22, 0.12)';
  ctx.beginPath();
  ctx.arc(60, H - 200, 260, 0, Math.PI * 2);
  ctx.fill();

  // Overskrift
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 40px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${who.avatar}  ${who.name ? t('{0}s rejseår', { 0: who.name }) : t('Mit rejseår')}`, 80, 140);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 210px ${FONT}`;
  ctx.fillText(String(review.year), 70, 340);

  // Tal
  const stats: [string, string][] = [
    [String(review.countries.length), t(review.countries.length === 1 ? 'land' : 'lande')],
    [String(review.places.length), t(review.places.length === 1 ? 'sted' : 'steder')],
    [Math.round(review.km).toLocaleString(locale()), t('km rejst')],
    [String(review.nights), t(review.nights === 1 ? 'nat ude' : 'nætter ude')],
  ];
  stats.forEach(([value, label], i) => {
    const x = 80 + (i % 2) * 470;
    const y = 470 + Math.floor(i / 2) * 170;
    ctx.fillStyle = '#5eead4';
    ctx.font = `800 96px ${FONT}`;
    ctx.fillText(value, x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `500 34px ${FONT}`;
    ctx.fillText(label, x + 4, y + 48);
  });

  // Flag
  const flags = review.countries.slice(0, 11).map(flagEmoji).join(' ');
  ctx.font = `60px ${FONT}`;
  ctx.fillText(flags + (review.countries.length > 11 ? ' …' : ''), 80, 830);
  if (review.newCountries.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `500 32px ${FONT}`;
    ctx.fillText(
      t(review.newCountries.length === 1 ? '{0} nyt land for første gang' : '{0} nye lande for første gang', { 0: review.newCountries.length }),
      80,
      885,
    );
  }

  // Billeder (op til 3)
  const urls = review.places.map((p) => p.cover_url).filter((u): u is string => Boolean(u));
  const favouriteUrl = review.favourite?.cover_url;
  const picks = [...new Set([...(favouriteUrl ? [favouriteUrl] : []), ...urls])].slice(0, 3);
  const images = (await Promise.all(picks.map(loadImage))).filter((i): i is ImageBitmap => Boolean(i));
  const top = 930;
  const h = 300;
  if (images.length) {
    const gap = 20;
    const w = (W - 160 - gap * (images.length - 1)) / images.length;
    images.forEach((img, i) => drawCover(ctx, img, 80 + i * (w + gap), top, w, h, 28));
    images.forEach((img) => img.close());
  } else if (review.continents.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 44px ${FONT}`;
    ctx.fillText(review.continents.join(' · '), 80, top + 120);
  }

  // Fod
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText('📍 Rejselogbog', 80, H - 50); // appens navn oversættes ikke

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Billedet kunne ikke laves')))), 'image/png'),
  );
}
