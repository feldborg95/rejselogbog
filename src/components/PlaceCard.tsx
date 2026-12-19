import { Link, useViewTransitionState } from 'react-router-dom';
import type { PlaceSummary } from '../lib/types';
import { flagEmoji } from '../lib/geocode';
import { formatPeriod, plural } from '../lib/format';
import { tagLabel } from '../lib/travel';
import StarRating from './StarRating';
import { t } from '../i18n';

interface Props {
  place: PlaceSummary;
  onHover?: () => void;
  /** Lille tekst foran, fx et nummer i en rute */
  prefix?: string;
}

export default function PlaceCard({ place: p, onHover, prefix }: Props) {
  const wish = p.status === 'wishlist';
  const to = `/sted/${p.id}`;
  // Under sideskiftet glider navnet over i overskriften på stedets side
  const morphing = useViewTransitionState(to);
  return (
    <Link to={to} viewTransition className={`place-card${wish ? ' place-card--wish' : ''}`} onMouseEnter={onHover}>
      <div className="place-card__thumb">
        {p.cover_url ? <img crossOrigin="anonymous" src={p.cover_url} alt="" loading="lazy" /> : <span>{wish ? '⭐' : flagEmoji(p.country_code)}</span>}
        {prefix && <span className="place-card__num">{prefix}</span>}
      </div>
      <div className="place-card__body">
        <strong style={morphing ? { viewTransitionName: 'place-title' } : undefined}>
          {flagEmoji(p.country_code)} {p.name}
        </strong>
        <span className="muted small">
          {[p.country, formatPeriod(p.visited_from, p.visited_to)].filter(Boolean).join(' · ')}
        </span>
        <span className="place-card__meta">
          {wish && <span className="tag tag--wish">{t("Ønskeliste")}</span>}
          <StarRating value={p.rating} size="small" />
          {p.photo_count > 0 && <span className="muted small">📷 {plural(p.photo_count, 'billede', 'billeder')}</span>}
        </span>
        {p.tags.length > 0 && (
          <span className="place-card__tags small muted">{p.tags.map(tagLabel).join('  ')}</span>
        )}
      </div>
    </Link>
  );
}
