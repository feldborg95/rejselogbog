// Søgning på tværs af steder, rejser, billedtekster og sider. Rene funktioner.

/** Små bogstaver og uden accenter, så "malmo" finder "Malmö" og "cote" finder "Côte" */
export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export interface Field {
  text: string | null | undefined;
  /** Vægt: navnet tæller mere end noterne */
  weight: number;
}

/**
 * Point for, hvor godt søgningen matcher. Alle ord skal findes et sted (OG-søgning).
 * Starten af feltet > starten af et ord > et sted inde i et ord. 0 = intet match.
 */
export function score(query: string, fields: Field[]): number {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  const norm = fields.map((f) => ({ text: normalize(f.text ?? ''), weight: f.weight }));
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of norm) {
      if (!f.text) continue;
      const i = f.text.indexOf(token);
      if (i < 0) continue;
      const s = (i === 0 ? 100 : /[\s\-–(,/.]/.test(f.text[i - 1]) ? 60 : 25) * f.weight;
      if (s > best) best = s;
    }
    if (!best) return 0;
    total += best;
  }
  return total;
}

/** Del en tekst op i stykker med det matchende fremhævet (til <mark>) */
export function highlight(text: string, query: string): { text: string; match: boolean }[] {
  const tokens = normalize(query).split(/\s+/).filter((t) => t.length > 0);
  const norm = normalize(text);
  if (!tokens.length || norm.length !== text.length) return [{ text, match: false }];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const tok of tokens) {
    let i = norm.indexOf(tok);
    while (i >= 0) {
      for (let k = i; k < i + tok.length; k++) marks[k] = true;
      i = norm.indexOf(tok, i + tok.length);
    }
  }
  const parts: { text: string; match: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.match === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], match: marks[i] });
  }
  return parts;
}

export type ResultKind = 'place' | 'trip' | 'journal' | 'photo' | 'page';

export interface SearchItem {
  kind: ResultKind;
  id: string;
  title: string;
  subtitle?: string;
  icon: string;
  to: string;
  fields: Field[];
}

export interface SearchResult extends SearchItem {
  score: number;
}

/** Find og sortér – højst `perKind` af hver slags */
export function search(query: string, items: SearchItem[], perKind = 6): SearchResult[] {
  const scored = items
    .map((it) => ({ ...it, score: score(query, it.fields) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  const count = new Map<ResultKind, number>();
  return scored.filter((r) => {
    const n = count.get(r.kind) ?? 0;
    count.set(r.kind, n + 1);
    return n < perKind;
  });
}
