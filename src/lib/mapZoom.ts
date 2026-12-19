/**
 * Laveste zoom, hvor verden fylder kortets højde, så der ikke er grå bånd over og under.
 * Verden er 256 px høj ved zoom 0 og fordobles for hvert zoom-trin. Rundes op til kvarte trin.
 */
export function fillZoom(height: number): number {
  if (!(height > 0)) return 2;
  return Math.max(2, Math.ceil(Math.log2(height / 256) * 4) / 4);
}
