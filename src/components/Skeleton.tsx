import { t } from '../i18n';
// Grå pladsholdere, der viser sidens form, mens indholdet hentes.

export function Skeleton({ width, height = '1em', radius, className = '' }: { width?: string; height?: string; radius?: string; className?: string }) {
  return <span className={`skeleton ${className}`} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

/** Liste af kort (fx steder) */
export function CardListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="skeleton-list" role="status" aria-busy="true" aria-label={t("Indlæser")}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-card">
          <Skeleton width="64px" height="64px" radius="8px" />
          <div className="skeleton-card__lines">
            <Skeleton width={`${55 + ((i * 17) % 30)}%`} height="1rem" />
            <Skeleton width="40%" height="0.8rem" />
            <Skeleton width="30%" height="0.8rem" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Generisk side: overskrift, undertekst og et par kort */
export function PageSkeleton() {
  return (
    <div className="page page--medium" role="status" aria-busy="true" aria-label={t("Indlæser")}>
      <Skeleton width="40%" height="2rem" />
      <div style={{ height: '0.6rem' }} />
      <Skeleton width="65%" height="1rem" />
      <div style={{ height: '1.5rem' }} />
      <div className="skeleton-grid">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height="72px" radius="12px" />
        ))}
      </div>
      <div style={{ height: '1rem' }} />
      <Skeleton height="180px" radius="12px" />
      <div style={{ height: '1rem' }} />
      <Skeleton height="120px" radius="12px" />
    </div>
  );
}

/** Galleri med firkanter */
export function GallerySkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="gallery" role="status" aria-busy="true" aria-label={t("Indlæser billeder")}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height="auto" className="skeleton--square" radius="8px" />
      ))}
    </div>
  );
}
