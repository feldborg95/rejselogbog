// Udbakken: ændringer, der er lavet uden net og venter på at blive sendt.
// Her er de rene funktioner (ingen IndexedDB, intet netværk), så de kan testes.
import type { JournalEntry, Place, PlaceInput } from './types';

export const LOCAL_PREFIX = 'local-';
export const isLocalId = (id: string | null | undefined): id is string => Boolean(id && id.startsWith(LOCAL_PREFIX));
export const newLocalId = () => `${LOCAL_PREFIX}${crypto.randomUUID()}`;

interface Base {
  seq: number;
  userId: string;
  createdAt: string;
}

export type Op = Base &
  (
    | { kind: 'createPlace'; tempId: string; input: PlaceInput }
    | { kind: 'patchPlace'; placeId: string; patch: Partial<PlaceInput> }
    | { kind: 'uploadPhoto'; tempId: string; placeId: string; blobKey: string; thumbKey: string; width: number; height: number; takenAt: string | null }
    | { kind: 'createJournal'; tempId: string; placeId: string; entryDate: string; body: string }
    | { kind: 'updateJournal'; entryId: string; patch: Partial<Pick<JournalEntry, 'body' | 'entry_date'>> }
    | { kind: 'deleteJournal'; entryId: string }
  );

export type NewOp = Op extends infer T ? (T extends Op ? Omit<T, 'seq' | 'createdAt' | 'userId'> : never) : never;

/** Et sted, der kun findes i udbakken endnu – med eventuelle senere rettelser */
export function pendingPlaces(ops: Op[]): Place[] {
  const places: Place[] = [];
  for (const op of ops) {
    if (op.kind !== 'createPlace') continue;
    places.push(
      applyPatches(
        {
          ...op.input,
          id: op.tempId,
          user_id: op.userId,
          cover_photo_id: null,
          created_at: op.createdAt,
          updated_at: op.createdAt,
        },
        ops,
      ),
    );
  }
  return places;
}

/** Læg rettelser fra udbakken oven på et sted */
export function applyPatches<T extends Place>(place: T, ops: Op[]): T {
  let out = place;
  for (const op of ops) if (op.kind === 'patchPlace' && op.placeId === place.id) out = { ...out, ...op.patch };
  return out;
}

export function pendingPhotoCount(ops: Op[], placeId: string): number {
  return ops.filter((op) => op.kind === 'uploadPhoto' && op.placeId === placeId).length;
}

/** Dagbogen med ændringer fra udbakken: nye indlæg, rettelser og sletninger */
export function mergeJournal(entries: JournalEntry[], ops: Op[], placeIds?: string[]): JournalEntry[] {
  const deleted = new Set(ops.filter((op) => op.kind === 'deleteJournal').map((op) => (op as { entryId: string }).entryId));
  let list = entries.filter((e) => !deleted.has(e.id));
  for (const op of ops) {
    if (op.kind === 'createJournal' && (!placeIds || placeIds.includes(op.placeId)) && !deleted.has(op.tempId)) {
      list.push({ id: op.tempId, user_id: op.userId, place_id: op.placeId, entry_date: op.entryDate, body: op.body, created_at: op.createdAt, updated_at: op.createdAt });
    }
  }
  list = list.map((e) => {
    let out = e;
    for (const op of ops) if (op.kind === 'updateJournal' && op.entryId === e.id) out = { ...out, ...op.patch };
    return out;
  });
  return list.sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.created_at.localeCompare(b.created_at));
}

/**
 * Når et midlertidigt id har fået sit rigtige id fra databasen, skal senere ændringer pege på det rigtige.
 */
export function remap(ops: Op[], from: string, to: string): Op[] {
  const r = (id: string) => (id === from ? to : id);
  return ops.map((op) => {
    switch (op.kind) {
      case 'patchPlace':
        return { ...op, placeId: r(op.placeId) };
      case 'uploadPhoto':
      case 'createJournal':
        return { ...op, placeId: r(op.placeId) };
      case 'updateJournal':
      case 'deleteJournal':
        return { ...op, entryId: r(op.entryId) };
      default:
        return op;
    }
  });
}

/**
 * Ryd op i udbakken, før noget sendes: ændringer til noget, der endnu ikke er sendt,
 * lægges direkte ind i det (fx en rettelse af et nyt dagbogsindlæg), og noget, der både
 * er oprettet og slettet uden net, forsvinder helt.
 */
export function compact(ops: Op[]): Op[] {
  let out = [...ops];
  for (const op of ops) {
    if (op.kind === 'updateJournal' && isLocalId(op.entryId)) {
      out = out
        .map((o) => (o.kind === 'createJournal' && o.tempId === op.entryId ? { ...o, body: op.patch.body ?? o.body, entryDate: op.patch.entry_date ?? o.entryDate } : o))
        .filter((o) => o !== op);
    }
    if (op.kind === 'deleteJournal' && isLocalId(op.entryId)) {
      out = out.filter((o) => o !== op && !(o.kind === 'createJournal' && o.tempId === op.entryId) && !(o.kind === 'updateJournal' && o.entryId === op.entryId));
    }
    if (op.kind === 'patchPlace' && isLocalId(op.placeId)) {
      out = out
        .map((o) => (o.kind === 'createPlace' && o.tempId === op.placeId ? { ...o, input: { ...o.input, ...op.patch } } : o))
        .filter((o) => o !== op);
    }
  }
  return out;
}
