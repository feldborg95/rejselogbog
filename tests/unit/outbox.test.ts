import { describe, expect, it } from 'vitest';
import { applyPatches, compact, isLocalId, mergeJournal, pendingPhotoCount, pendingPlaces, remap, type Op } from '../../src/lib/outboxModel';
import type { JournalEntry, PlaceInput } from '../../src/lib/types';

let seq = 0;
const op = (o: Record<string, unknown>) => ({ seq: ++seq, userId: 'u1', createdAt: `2025-01-01T00:00:0${seq % 10}Z`, ...o }) as Op;
const input: PlaceInput = { name: 'Lissabon', country: 'Portugal', country_code: 'PT', lat: 38.7, lng: -9.1, visited_from: null, visited_to: null, notes: null, trip_id: null, status: 'visited', rating: null, tags: [] };
const entry = (id: string, date: string, body = 'x'): JournalEntry => ({ id, user_id: 'u1', place_id: 'p1', entry_date: date, body, created_at: '2025-01-01', updated_at: '2025-01-01' });

describe('udbakken', () => {
  it('genkender midlertidige id', () => {
    expect(isLocalId('local-abc')).toBe(true);
    expect(isLocalId('6a2f…')).toBe(false);
    expect(isLocalId(null)).toBe(false);
  });

  it('nye steder med rettelser lagt ovenpå', () => {
    const ops = [op({ kind: 'createPlace', tempId: 'local-1', input }), op({ kind: 'patchPlace', placeId: 'local-1', patch: { rating: 5 } })];
    const [p] = pendingPlaces(ops);
    expect(p).toMatchObject({ id: 'local-1', name: 'Lissabon', rating: 5, user_id: 'u1' });
  });

  it('rettelser til eksisterende steder', () => {
    const ops = [op({ kind: 'patchPlace', placeId: 'p1', patch: { notes: 'Ny' } })];
    expect(applyPatches({ ...input, id: 'p1' } as never, ops)).toMatchObject({ notes: 'Ny' });
  });

  it('dagbog: nye, rettede og slettede indlæg', () => {
    const ops = [
      op({ kind: 'createJournal', tempId: 'local-j', placeId: 'p1', entryDate: '2025-01-02', body: 'Ny' }),
      op({ kind: 'updateJournal', entryId: 'e1', patch: { body: 'Rettet' } }),
      op({ kind: 'deleteJournal', entryId: 'e2' }),
      op({ kind: 'createJournal', tempId: 'local-k', placeId: 'p2', entryDate: '2025-01-01', body: 'Andet sted' }),
    ];
    const list = mergeJournal([entry('e1', '2025-01-01'), entry('e2', '2025-01-03')], ops, ['p1']);
    expect(list.map((e) => [e.id, e.body])).toEqual([
      ['e1', 'Rettet'],
      ['local-j', 'Ny'],
    ]);
  });

  it('remap peger senere ændringer på det rigtige id', () => {
    const ops = remap(
      [op({ kind: 'uploadPhoto', tempId: 'local-ph', placeId: 'local-1', blobKey: 'b', thumbKey: 't', width: 1, height: 1, takenAt: null }), op({ kind: 'updateJournal', entryId: 'local-1', patch: {} })],
      'local-1',
      'rigtig',
    );
    expect(ops.map((o) => ('placeId' in o ? o.placeId : (o as { entryId: string }).entryId))).toEqual(['rigtig', 'rigtig']);
    expect(pendingPhotoCount(ops, 'rigtig')).toBe(1);
  });

  it('compact lægger rettelser ind i nye ting og fjerner det, der er oprettet og slettet', () => {
    const ops = compact([
      op({ kind: 'createPlace', tempId: 'local-1', input }),
      op({ kind: 'patchPlace', placeId: 'local-1', patch: { name: 'Lisboa' } }),
      op({ kind: 'createJournal', tempId: 'local-j', placeId: 'local-1', entryDate: '2025-01-02', body: 'Første' }),
      op({ kind: 'updateJournal', entryId: 'local-j', patch: { body: 'Rettet' } }),
      op({ kind: 'createJournal', tempId: 'local-x', placeId: 'local-1', entryDate: '2025-01-02', body: 'Fortrudt' }),
      op({ kind: 'deleteJournal', entryId: 'local-x' }),
      op({ kind: 'patchPlace', placeId: 'p9', patch: { rating: 3 } }),
    ]);
    expect(ops.map((o) => o.kind)).toEqual(['createPlace', 'createJournal', 'patchPlace']);
    expect(ops[0]).toMatchObject({ input: { name: 'Lisboa' } });
    expect(ops[1]).toMatchObject({ body: 'Rettet' });
  });
});
