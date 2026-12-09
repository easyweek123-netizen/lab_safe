import { QueryFailedError } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { isOpenUpdateTaken } from '../../../../src/modules/submissions/submissions.service';

/** A driver error as `pg` reports it, wrapped the way TypeORM throws it. */
function failure(code: string, constraint: string): QueryFailedError {
  return new QueryFailedError(
    'INSERT …',
    [],
    Object.assign(new Error('failed'), { code, constraint }),
  );
}

describe('isOpenUpdateTaken', () => {
  it('S05.1 AC6 recognises the one-open-update index refusing a second open update', () => {
    expect(isOpenUpdateTaken(failure('23505', 'instrument_revisions_one_open_update_idx'))).toBe(
      true,
    );
  });

  it('S05.1 AC6 leaves every other failure alone', () => {
    expect(isOpenUpdateTaken(failure('23505', 'users_email_key'))).toBe(false);
    expect(isOpenUpdateTaken(failure('23503', 'instrument_revisions_one_open_update_idx'))).toBe(
      false,
    );
    expect(isOpenUpdateTaken(new Error('boom'))).toBe(false);
  });
});
