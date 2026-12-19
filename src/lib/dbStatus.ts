// Er databasen ved at vågne (fx efter en pause hos Supabase)? Bruges til en statuslinje.
import { useSyncExternalStore } from 'react';

let waking = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Tæl en forespørgsel, der venter på, at databasen svarer igen */
export function startWaking(): () => void {
  waking++;
  emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    waking--;
    emit();
  };
}

export function useDbWaking(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => waking > 0,
    () => false,
  );
}
