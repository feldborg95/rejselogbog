// Påmindelse om backup: Supabases gratis plan har ingen backup, du selv kan hente – så appen minder dig om det.

const DAY = 86_400_000;
export const BACKUP_INTERVAL_DAYS = 30;

/**
 * Antal dage siden sidste backup, hvis det er tid til en ny – ellers null.
 * Uden en backup regnes der fra, da kontoen blev oprettet. Med under 3 steder er der ikke meget at miste.
 */
export function backupDue(lastBackupAt: string | null | undefined, accountCreatedAt: string | null | undefined, placeCount: number, now = new Date()): number | null {
  if (placeCount < 3) return null;
  const since = lastBackupAt ?? accountCreatedAt;
  if (!since) return null;
  const days = Math.floor((now.getTime() - Date.parse(since)) / DAY);
  return days >= BACKUP_INTERVAL_DAYS ? days : null;
}

const SNOOZE_KEY = 'rejselogbog:backup-snooze';

export function isSnoozed(now = new Date()): boolean {
  try {
    const until = localStorage.getItem(SNOOZE_KEY);
    return Boolean(until && Date.parse(until) > now.getTime());
  } catch {
    return false;
  }
}

/** Skjul påmindelsen i 14 dage */
export function snooze(now = new Date()) {
  try {
    localStorage.setItem(SNOOZE_KEY, new Date(now.getTime() + 14 * DAY).toISOString());
  } catch {
    // ignorer
  }
}
