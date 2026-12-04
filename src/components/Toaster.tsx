import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { dismissToast, useToasts } from '../lib/toast';

const ICON = { success: CheckCircle2, error: CircleAlert, info: Info };

export default function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICON[t.kind];
        return (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <Icon size={18} aria-hidden="true" />
            <span>{t.text}</span>
            <button className="toast__close" onClick={() => dismissToast(t.id)} aria-label="Luk">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
