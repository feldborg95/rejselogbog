const dateFmt = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('da-DK', { month: 'long', year: 'numeric' });

function parse(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
}

/** "3. jun. 2024 – 12. jun. 2024" / "3. jun. 2024" / "" */
export function formatPeriod(from: string | null, to: string | null): string {
  if (!from && !to) return '';
  if (from && to && from !== to) {
    const a = parse(from);
    const b = parse(to);
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
      return `${a.getDate()}.–${dateFmt.format(b)}`;
    }
    return `${dateFmt.format(a)} – ${dateFmt.format(b)}`;
  }
  return dateFmt.format(parse((from ?? to)!));
}

export function formatMonth(d: string): string {
  return monthFmt.format(parse(d));
}

export function nights(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}

export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
