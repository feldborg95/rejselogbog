// Nedtælling til den næste planlagte rejse – øverst på kortsiden.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listChecklist } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod } from '../lib/format';
import type { Countdown as CountdownData } from '../lib/planned';
import { t } from '../i18n';

export default function Countdown({ data }: { data: CountdownData }) {
  const [list, setList] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    let alive = true;
    listChecklist(data.place.id)
      .then((items) => alive && setList({ done: items.filter((i) => i.done).length, total: items.length }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [data.place.id]);

  const flags = [...new Set(data.stops.map((p) => flagEmoji(p.country_code)))].join(' ');
  const headline =
    data.daysLeft === null
      ? t('God tur! Dag {0} af {1}', { 0: data.dayOfTrip ?? 1, 1: data.totalDays })
      : data.daysLeft === 0
        ? t('I dag! God tur 🎉')
        : data.daysLeft === 1
          ? t('I morgen!')
          : t('Om {0} dage', { 0: data.daysLeft });

  return (
    <Link to={data.tripId ? `/rejser/${data.tripId}` : `/sted/${data.place.id}`} className="countdown">
      <span className="countdown__plane" aria-hidden="true">
        ✈️
      </span>
      <span className="countdown__body">
        <span className="countdown__headline">{headline}</span>
        <strong>
          {flags} {data.title}
        </strong>
        <span className="small">{formatPeriod(data.from, data.to)}</span>
        {list && list.total > 0 && (
          <span className="countdown__list small">
            {list.done === list.total ? t('✅ Tjeklisten er klar') : t('☑️ {0} af {1} på tjeklisten', { 0: list.done, 1: list.total })}
          </span>
        )}
      </span>
      {data.daysLeft !== null && data.daysLeft > 0 && (
        <span className="countdown__days" aria-hidden="true">
          <strong>{data.daysLeft}</strong>
          <span>{data.daysLeft === 1 ? t('dag') : t('dage')}</span>
        </span>
      )}
    </Link>
  );
}
