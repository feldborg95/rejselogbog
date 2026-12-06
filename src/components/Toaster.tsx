import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { dismissToast, useToasts } from '../lib/toast';
import { t } from '../i18n';

const ICON = { success: CheckCircle2, error: CircleAlert, info: Info };

export default function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((item) => {
        const Icon = ICON[item.kind];
        return (
          <div key={item.id} className={`toast toast--${item.kind}`}>
            <Icon size={18} aria-hidden="true" />
            <span>{item.text}</span>
            <button className="toast__close" onClick={() => dismissToast(item.id)} aria-label={t("Luk")}>
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
