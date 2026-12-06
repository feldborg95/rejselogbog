// "Hvor nu?": inspiration til næste rejse – ud fra dine egne data, beregnet på din enhed.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Compass } from 'lucide-react';
import { SectionTitle } from './Title';
import { whereNext, type Suggestion } from '../lib/whereNext';
import type { Badge } from '../lib/badges';
import type { PlaceSummary } from '../lib/types';
import { t } from '../i18n';

function Item({ s }: { s: Suggestion }) {
  const body = (
    <>
      <span className="where-next__icon" aria-hidden="true">
        {s.icon}
      </span>
      <span className="where-next__text">
        <span>{s.text}</span>
        {s.sub && <span className="muted small">{s.sub}</span>}
      </span>
      {s.to && <ChevronRight size={18} aria-hidden="true" className="where-next__go" />}
    </>
  );
  return <li>{s.to ? <Link to={s.to}>{body}</Link> : <div>{body}</div>}</li>;
}

interface Props {
  places: PlaceSummary[];
  badges: Badge[];
  skipHome: string | null;
  /** Kompakt kort til kortsiden: kun de første forslag */
  compact?: boolean;
}

export default function WhereNext({ places, badges, skipHome, compact }: Props) {
  const suggestions = useMemo(() => whereNext(places, badges, skipHome), [places, badges, skipHome]);
  if (!suggestions.length) return null;

  if (compact) {
    return (
      <section className="card where-next where-next--compact" aria-labelledby="where-next-title">
        <h2 id="where-next-title" className="where-next__title">
          <Compass size={18} aria-hidden="true" /> {t('Hvor nu?')}
        </h2>
        <ul>
          {suggestions.slice(0, 2).map((s) => (
            <Item key={s.id} s={s} />
          ))}
        </ul>
        {suggestions.length > 2 && (
          <Link to="/statistik#hvor-nu" className="small">
            {t('Flere forslag')}
          </Link>
        )}
      </section>
    );
  }

  return (
    <section className="card where-next" id="hvor-nu">
      <SectionTitle icon={Compass}>{t('Hvor nu?')}</SectionTitle>
      <p className="muted small">{t('Forslag ud fra dine rejser og din ønskeliste – beregnet på din enhed.')}</p>
      <ul>
        {suggestions.map((s) => (
          <Item key={s.id} s={s} />
        ))}
      </ul>
    </section>
  );
}
