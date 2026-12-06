// Rejsekalender: et år som et "heatmap", hvor dine rejsedage er farvet ind,
// og et årshjul over hvornår på året du rejser.
import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { SectionTitle } from './Title';
import { calendarYears, monthTotals, travelDays, yearSummary, yearWeeks } from '../lib/calendar';
import { flagEmoji } from '../lib/geocode';
import { formatDay, plural } from '../lib/format';
import type { PlaceSummary } from '../lib/types';
import { locale, t } from '../i18n';

const monthName = (m: number, style: 'short' | 'long') => new Intl.DateTimeFormat(locale(), { month: style }).format(new Date(2024, m, 1));
const weekday = (d: number) => new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(new Date(2024, 0, 1 + d)); // 1. jan. 2024 = mandag

export default function TravelCalendar({ places }: { places: PlaceSummary[] }) {
  const days = useMemo(() => travelDays(places), [places]);
  const years = useMemo(() => calendarYears(days), [days]);
  const [chosen, setChosen] = useState<number | null>(null);
  const year = chosen ?? years[0];
  const weeks = useMemo(() => (year ? yearWeeks(year) : []), [year]);
  const summary = useMemo(() => (year ? yearSummary(year, days) : null), [year, days]);
  const totals = useMemo(() => monthTotals(days), [days]);
  const maxTotal = Math.max(1, ...totals);

  if (!year || !summary) return null;

  // Månedsnavne over den uge, hvor måneden begynder
  const monthStarts = weeks.map((w) => {
    const first = w.find((d) => d && d.endsWith('-01'));
    return first ? Number(first.slice(5, 7)) - 1 : null;
  });

  return (
    <section className="card calendar" id="kalender">
      <SectionTitle icon={CalendarRange}>{t('Rejsekalender')}</SectionTitle>
      {years.length > 1 && (
        <div className="calendar__years" role="group" aria-label={t('Vælg år')}>
          {years.map((y) => (
            <button key={y} className={`chip chip--small${y === year ? ' chip--on' : ''}`} aria-pressed={y === year} onClick={() => setChosen(y)}>
              {y}
            </button>
          ))}
        </div>
      )}

      <ul className="calendar__facts">
        <li>
          <strong>{summary.daysAway}</strong> {summary.daysAway === 1 ? t('dag af sted') : t('dage af sted')}
        </li>
        {summary.longestStreak > 1 && (
          <li>
            <strong>{summary.longestStreak}</strong> {t('dage i træk – din længste tur')}
          </li>
        )}
        {summary.busiestMonth !== null && (
          <li>
            {t('Mest på farten i')} <strong>{monthName(summary.busiestMonth, 'long')}</strong>
          </li>
        )}
      </ul>

      <div className="calendar__scroll">
        <p className="sr-only">{t('{0}: {1} af årets dage var du af sted.', { 0: year, 1: plural(summary.daysAway, 'dag', 'dage') })}</p>
        <div
          className="calendar__grid"
          aria-hidden="true"
          style={{ gridTemplateColumns: `auto repeat(${weeks.length}, 1fr)` }}
        >
          <span />
          {monthStarts.map((m, i) => (
            <span key={`m${i}`} className="calendar__month" aria-hidden="true">
              {m !== null ? monthName(m, 'short') : ''}
            </span>
          ))}
          {Array.from({ length: 7 }, (_, row) => (
            <Row key={row} row={row} weeks={weeks} days={days} />
          ))}
        </div>
      </div>

      <h3 className="calendar__subtitle">{t('Hvornår på året rejser du?')}</h3>
      <ol className="calendar__months">
        {totals.map((n, m) => (
          <li key={m} title={`${monthName(m, 'long')}: ${plural(n, 'rejsedag', 'rejsedage')}`}>
            <span className="calendar__bar" style={{ height: `${(n / maxTotal) * 100}%` }} />
            <span className="calendar__label" aria-hidden="true">
              {monthName(m, 'short').slice(0, 3)}
            </span>
            <span className="sr-only">
              {monthName(m, 'long')}: {plural(n, 'rejsedag', 'rejsedage')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Row({ row, weeks, days }: { row: number; weeks: (string | null)[][]; days: Map<string, PlaceSummary[]> }) {
  return (
    <>
      <span className="calendar__weekday" aria-hidden="true">
        {row % 2 === 0 ? weekday(row) : ''}
      </span>
      {weeks.map((w, i) => {
        const d = w[row];
        if (!d) return <span key={i} className="calendar__cell calendar__cell--out" />;
        const here = days.get(d);
        if (!here) return <span key={i} className="calendar__cell" />;
        const label = `${formatDay(d)}: ${here.map((p) => `${flagEmoji(p.country_code)} ${p.name}`).join(', ')}`;
        return <span key={i} className={`calendar__cell calendar__cell--on${here.length > 1 ? ' calendar__cell--more' : ''}`} title={label} />;
      })}
    </>
  );
}
