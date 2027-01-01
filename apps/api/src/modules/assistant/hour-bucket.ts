const HOUR_MS = 60 * 60 * 1000;

/**
 * The UTC start of the hour `now` falls in (S07.3 AC2): 13:59:59.999 → 13:00, 14:00 → 14:00.
 * Pure: `now` is left unchanged.
 */
export function hourBucket(now: Date): Date {
  return new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
}
