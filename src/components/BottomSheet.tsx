import { useRef, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import { t } from '../i18n';

export type SheetSnap = 'peek' | 'half' | 'full';
const ORDER: SheetSnap[] = ['peek', 'half', 'full'];

interface Props {
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  label: string;
  children: ReactNode;
}

/** Højden for hvert stop, i pixel – samme værdier som i styles.css (.sheet--peek/half/full) */
function snapHeights(container: HTMLElement): Record<SheetSnap, number> {
  const total = container.clientHeight;
  const peek = parseFloat(getComputedStyle(container).getPropertyValue('--sheet-peek')) || 150;
  return { peek, half: total * 0.55, full: total - 56 };
}

/** Nærmeste stop – et hurtigt svirp tæller som et skridt i den retning */
export function nearestSnap(height: number, velocity: number, heights: Record<SheetSnap, number>): SheetSnap {
  const projected = height + velocity * 180;
  return ORDER.reduce((best, s) => (Math.abs(heights[s] - projected) < Math.abs(heights[best] - projected) ? s : best), 'peek');
}

/**
 * Sidepanelet på computer, og på mobil et panel, man trækker op og ned over kortet (som i Google Maps).
 * Kun håndtaget kan trækkes, så listen inde i panelet kan rulle som normalt.
 */
export default function BottomSheet({ snap, onSnap, label, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ startY: number; startH: number; lastY: number; lastT: number; v: number; moved: boolean } | null>(null);

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    const el = ref.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startH: el.offsetHeight, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: false };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el?.parentElement) return;
    if (!d.moved && Math.abs(e.clientY - d.startY) < 4) return;
    d.moved = true;
    const { peek, full } = snapHeights(el.parentElement);
    const h = Math.min(full, Math.max(peek * 0.6, d.startH + d.startY - e.clientY));
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = (d.lastY - e.clientY) / dt; // px pr. ms, positiv = opad
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    el.classList.add('sheet--dragging');
    el.style.height = `${h}px`;
  }

  const dragged = useRef(false);

  function onPointerUp() {
    const d = drag.current;
    const el = ref.current;
    drag.current = null;
    if (!d?.moved || !el?.parentElement) return;
    dragged.current = true; // klikket, der følger efter et træk, skal ikke også skifte stop
    const height = el.offsetHeight;
    el.classList.remove('sheet--dragging');
    el.style.height = '';
    onSnap(nearestSnap(height, d.v, snapHeights(el.parentElement)));
  }

  /** Tryk eller Enter på håndtaget: næste stop, og fra helt åben tilbage til bunden */
  function onClick() {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    onSnap(ORDER[(ORDER.indexOf(snap) + 1) % ORDER.length]);
  }

  return (
    <aside ref={ref} className={`sidebar sheet sheet--${snap}`} aria-label={label}>
      <button
        type="button"
        className="sheet__handle"
        aria-expanded={snap !== 'peek'}
        aria-label={snap === 'full' ? t('Fold listen sammen') : t('Vis mere af listen')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
      >
        <span className="sheet__grip" aria-hidden="true" />
      </button>
      {children}
    </aside>
  );
}
