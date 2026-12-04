import { useSyncExternalStore } from 'react';

// Små beskeder ("Gemt ✓"), der glider ind nederst og forsvinder af sig selv.

export interface Toast {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(text: string, kind: Toast['kind'] = 'success') {
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, text, kind }]; // højst 3 ad gangen
  emit();
  setTimeout(() => dismissToast(id), kind === 'error' ? 6000 : 3200);
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => toasts,
  );
}
