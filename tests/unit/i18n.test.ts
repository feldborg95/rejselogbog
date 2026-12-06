// Sikrer, at alle tekster i appen har en engelsk oversættelse – og at {pladsholdere} passer.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { CONTINENTS } from '../../src/lib/continents';
import { PRESET_TAGS } from '../../src/lib/travel';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === 'i18n' ? [] : sourceFiles(p)) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

/** Alle danske tekster, der sendes til t() eller plural() i koden */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>(); // tekst → fil
  for (const file of sourceFiles('src')) {
    const code = readFileSync(file, 'utf8');
    const add = (s: string) => keys.set(s, file);
    for (const m of code.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) add(JSON.parse(`"${m[1]}"`));
    for (const m of code.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) add(m[1].replace(/\\'/g, "'").replace(/\\"/g, '"'));
    for (const m of code.matchAll(/\bt\([^'"()]*\?\s*'([^']*)'\s*:\s*'([^']*)'/g)) [m[1], m[2]].forEach(add);
    for (const m of code.matchAll(/\bplural\([^,()]+(?:\([^()]*\))?,\s*'([^']*)',\s*'([^']*)'\)/g)) [m[1], m[2]].forEach(add);
  }
  return keys;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('engelsk oversættelse', () => {
  const keys = usedKeys();

  it('finder teksterne i koden', () => {
    expect(keys.size).toBeGreaterThan(500);
  });

  it('har en oversættelse af hver tekst', () => {
    const missing = [...keys].filter(([k]) => !(k in en)).map(([k, f]) => `${f}: ${k}`);
    expect(missing, `Mangler i src/i18n/en.ts:\n${missing.join('\n')}`).toEqual([]);
  });

  it('har de samme {pladsholdere} på begge sprog', () => {
    const wrong = Object.entries(en)
      .filter(([da, eng]) => placeholders(da).join() !== placeholders(eng).join())
      .map(([da, eng]) => `${da} → ${eng}`);
    expect(wrong).toEqual([]);
  });

  it('oversætter verdensdele og faste mærker', () => {
    for (const c of CONTINENTS) expect(en[c], c).toBeTruthy();
    for (const tag of PRESET_TAGS) expect(en[tag.tag], tag.tag).toBeTruthy();
  });

  it('har ingen tomme oversættelser', () => {
    expect(Object.entries(en).filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
  });
});
