import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Sideoverskrift med ikon i en farvet firkant */
export function PageTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h1 className="page-title">
      <span className="page-title__icon" aria-hidden="true">
        <Icon size={22} strokeWidth={2.2} />
      </span>
      <span>{children}</span>
    </h1>
  );
}

/** Afsnitsoverskrift med lille ikon */
export function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h2 className="section-heading">
      <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
      <span>{children}</span>
    </h2>
  );
}
