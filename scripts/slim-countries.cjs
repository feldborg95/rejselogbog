// Bruges til at lave public/countries.json ud fra Natural Earth (public domain):
// curl -L -o ne_50m.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
// node scripts/slim-countries.cjs ne_50m.geojson public/countries.json 2 0.02
// Slanker Natural Earth-landegrænser: kun ISO-kode + afrundede koordinater
const fs = require('fs');
const [src, out, digits, tol = '0'] = process.argv.slice(2);
const TOL = Number(tol);
let TOL_OVERRIDE = null;
const d = Number(digits);
const f = 10 ** d;
const gj = JSON.parse(fs.readFileSync(src, 'utf8'));
// Douglas-Peucker-forenkling (tolerance i grader)
function rdp(pts, eps) {
  if (pts.length < 3 || !eps) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = pts[a], [x2, y2] = pts[b];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-12;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// Lukkede ringe: del ved punktet længst fra start, så RDP har en reel linje at arbejde med
function rdpRing(pts, eps) {
  if (!eps || pts.length < 5) return pts;
  let m = 1, best = -1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > best) { best = d; m = i; }
  }
  const a = rdp(pts.slice(0, m + 1), eps);
  const b = rdp(pts.slice(m), eps);
  return a.concat(b.slice(1));
}
const ring = (r0) => {
  const r = rdpRing(r0, TOL_OVERRIDE ?? TOL);
  const res = [];
  for (const [x, y] of r) {
    const p = [Math.round(x * f) / f, Math.round(y * f) / f];
    const last = res[res.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) res.push(p);
  }
  return res.length >= 4 ? res : null;
};
const poly = (rings) => { const rs = rings.map(ring).filter(Boolean); return rs.length && rs[0] ? rs : null; };
const features = [];
const missing = [];
for (const ft of gj.features) {
  const pr = ft.properties;
  let code = [pr.ISO_A2_EH, pr.ISO_A2, pr.WB_A2].find((c) => c && /^[A-Z]{2}$/.test(c));
  if (!code) { missing.push(pr.NAME); continue; }
  const g = ft.geometry;
  let coords;
  if (g.type === 'Polygon') coords = [poly(g.coordinates)].filter(Boolean);
  else coords = g.coordinates.map(poly).filter(Boolean);
  if (!coords.length) {
    // Bittesmå lande (fx Vatikanstaten) forsvinder ved forenkling – behold dem uforenklet
    TOL_OVERRIDE = 0;
    const exact = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(poly).filter(Boolean);
    TOL_OVERRIDE = null;
    if (!exact.length) continue;
    coords = exact;
  }
  features.push({ type: 'Feature', properties: { c: code }, geometry: { type: 'MultiPolygon', coordinates: coords } });
}
fs.writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(src.split('/').pop(), 'features', features.length, 'skipped(no code)', missing.join(', ') || '-');
