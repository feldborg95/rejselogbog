// Udbakken på enheden (IndexedDB): ændringer lavet uden net – også billederne – ligger her,
// til de er sendt. Uden IndexedDB (fx i tests) holdes de bare i hukommelsen.
import { useSyncExternalStore } from 'react';
import type { NewOp, Op } from './outboxModel';

const DB_NAME = 'rejselogbog-udbakke';
const OPS = 'ops';
const BLOBS = 'blobs';

let ops: Op[] = [];
let loading: Promise<void> | null = null;
let syncing = false;
const memoryBlobs = new Map<string, Blob>();
const listeners = new Set<() => void>();
let snapshot = { ops, syncing };
const emit = () => {
  snapshot = { ops, syncing };
  listeners.forEach((fn) => fn());
};

const hasIdb = () => typeof indexedDB !== 'undefined';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(OPS, { keyPath: 'seq' });
      req.result.createObjectStore(BLOBS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/** Indlæs udbakken (kun første gang) */
export function loadOutbox(): Promise<void> {
  loading ??= (async () => {
    if (!hasIdb()) return;
    try {
      const all = (await tx<Op[]>(OPS, 'readonly', (s) => s.getAll() as IDBRequest<Op[]>)) ?? [];
      ops = all.sort((a, b) => a.seq - b.seq);
      emit();
    } catch {
      // IndexedDB kan være slået fra (fx privat browsing i ældre Safari) – så kun i hukommelsen
    }
  })();
  return loading;
}

export function outboxOps(userId?: string | null): Op[] {
  return userId ? ops.filter((o) => o.userId === userId) : ops;
}

export async function enqueue(op: NewOp, userId: string): Promise<Op> {
  await loadOutbox();
  const full = { ...op, userId, seq: (ops[ops.length - 1]?.seq ?? 0) + 1, createdAt: new Date().toISOString() } as Op;
  ops = [...ops, full];
  emit();
  if (hasIdb()) await tx(OPS, 'readwrite', (s) => s.put(full)).catch(() => undefined);
  return full;
}

/** Erstat hele udbakken (efter oprydning eller når id'er er skiftet) */
export async function saveOps(next: Op[]): Promise<void> {
  ops = [...next].sort((a, b) => a.seq - b.seq);
  emit();
  if (!hasIdb()) return;
  await tx(OPS, 'readwrite', (s) => {
    s.clear();
    for (const o of ops) s.put(o);
  }).catch(() => undefined);
}

export async function removeOp(seq: number): Promise<void> {
  ops = ops.filter((o) => o.seq !== seq);
  emit();
  if (hasIdb()) await tx(OPS, 'readwrite', (s) => s.delete(seq)).catch(() => undefined);
}

export async function putBlob(key: string, blob: Blob): Promise<void> {
  memoryBlobs.set(key, blob);
  if (hasIdb()) await tx(BLOBS, 'readwrite', (s) => s.put(blob, key)).catch(() => undefined);
}

export async function getBlob(key: string): Promise<Blob | null> {
  const mem = memoryBlobs.get(key);
  if (mem) return mem;
  if (!hasIdb()) return null;
  const blob = (await tx<Blob>(BLOBS, 'readonly', (s) => s.get(key) as IDBRequest<Blob>).catch(() => undefined)) ?? null;
  if (blob) memoryBlobs.set(key, blob);
  return blob;
}

export async function deleteBlob(key: string): Promise<void> {
  memoryBlobs.delete(key);
  if (hasIdb()) await tx(BLOBS, 'readwrite', (s) => s.delete(key)).catch(() => undefined);
}

/** Tøm udbakken helt – ved log ud og sletning af konto, så intet bliver liggende på enheden */
export async function clearOutbox(): Promise<void> {
  ops = [];
  memoryBlobs.clear();
  emit();
  if (!hasIdb()) return;
  await tx(OPS, 'readwrite', (s) => s.clear()).catch(() => undefined);
  await tx(BLOBS, 'readwrite', (s) => s.clear()).catch(() => undefined);
}

export function setSyncing(value: boolean) {
  syncing = value;
  emit();
}

export const isSyncing = () => syncing;

/** Antal ventende ændringer og om de er ved at blive sendt – til statuslinjen */
export function useOutbox(): { pending: number; syncing: boolean } {
  const s = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => snapshot,
    () => snapshot,
  );
  return { pending: s.ops.length, syncing: s.syncing };
}

export function subscribeOutbox(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
