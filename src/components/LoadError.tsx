// Fejl ved hentning af en side – med en knap til at prøve igen.
import { RotateCcw } from 'lucide-react';
import { t } from '../i18n';

export default function LoadError({ message }: { message: string }) {
  return (
    <div className="alert alert--error load-error" role="alert">
      <span>{message}</span>
      <button className="btn btn--small" onClick={() => window.location.reload()}>
        <RotateCcw size={15} aria-hidden="true" /> {t('Prøv igen')}
      </button>
    </div>
  );
}
