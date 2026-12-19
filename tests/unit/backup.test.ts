import { describe, expect, it } from 'vitest';
import { backupDue } from '../../src/lib/backup';

const now = new Date('2025-06-30T12:00:00Z');

describe('backupDue', () => {
  it('minder om backup efter 30 dage', () => {
    expect(backupDue('2025-05-01T12:00:00Z', '2024-01-01T00:00:00Z', 10, now)).toBe(60);
    expect(backupDue('2025-06-15T12:00:00Z', '2024-01-01T00:00:00Z', 10, now)).toBeNull();
  });
  it('uden backup regnes fra kontoens oprettelse', () => {
    expect(backupDue(null, '2025-06-20T00:00:00Z', 10, now)).toBeNull();
    expect(backupDue(null, '2025-04-01T00:00:00Z', 10, now)).toBe(90);
  });
  it('ingen påmindelse med meget få steder', () => {
    expect(backupDue(null, '2020-01-01T00:00:00Z', 2, now)).toBeNull();
  });
});
