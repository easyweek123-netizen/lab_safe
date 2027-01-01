import { describe, expect, it } from 'vitest';
import { hourBucket } from '../../../../src/modules/assistant/hour-bucket';

describe('hourBucket', () => {
  it('S07.3 AC2 gives the UTC start of the hour for the hour’s last millisecond', () => {
    expect(hourBucket(new Date('2026-12-24T13:59:59.999Z')).toISOString()).toBe(
      '2026-12-24T13:00:00.000Z',
    );
  });

  it('S07.3 AC2 starts the next hour at its first millisecond', () => {
    expect(hourBucket(new Date('2026-12-24T14:00:00.000Z')).toISOString()).toBe(
      '2026-12-24T14:00:00.000Z',
    );
  });

  it('S07.3 AC2 uses UTC whatever the offset the time was written with', () => {
    expect(hourBucket(new Date('2026-12-24T15:30:00.000+01:00')).toISOString()).toBe(
      '2026-12-24T14:00:00.000Z',
    );
  });

  it('S07.3 AC2 leaves the time it is given unchanged', () => {
    const now = new Date('2026-12-24T13:45:12.345Z');

    hourBucket(now);

    expect(now.toISOString()).toBe('2026-12-24T13:45:12.345Z');
  });
});
