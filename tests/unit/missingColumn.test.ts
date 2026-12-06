import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/supabase', () => ({ supabase: {} }));
const { isMissingColumn } = await import('../../src/lib/api');

describe('isMissingColumn', () => {
  it('genkender PostgREST- og Postgres-fejl for en manglende kolonne', () => {
    expect(isMissingColumn({ code: '42703', message: 'column photos.sort_order does not exist' }, 'sort_order')).toBe(true);
    expect(isMissingColumn({ code: 'PGRST204', message: "Could not find the 'cover_photo_id' column of 'places' in the schema cache" }, 'cover_photo_id')).toBe(true);
  });
  it('reagerer ikke på andre fejl eller andre kolonner', () => {
    expect(isMissingColumn({ code: '42501', message: 'permission denied for table places' }, 'sort_order')).toBe(false);
    expect(isMissingColumn({ code: '42703', message: 'column photos.sort_order does not exist' }, 'cover_photo_id')).toBe(false);
    expect(isMissingColumn(null, 'sort_order')).toBe(false);
  });
});
