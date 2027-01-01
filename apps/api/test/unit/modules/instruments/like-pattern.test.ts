import { describe, expect, it } from 'vitest';
import { likePattern } from '../../../../src/modules/instruments/like-pattern';

describe('likePattern', () => {
  it('S06.1 AC3 wraps plain text in % so it matches anywhere', () => {
    expect(likePattern('rotary')).toBe('%rotary%');
    expect(likePattern('R-300')).toBe('%R-300%');
  });

  it('S06.1 AC3 escapes % and _ so they match only themselves', () => {
    expect(likePattern('100%')).toBe('%100\\%%');
    expect(likePattern('Heat_block')).toBe('%Heat\\_block%');
    expect(likePattern('%_%')).toBe('%\\%\\_\\%%');
  });

  it('S06.1 AC3 escapes the backslash, the escape character itself', () => {
    expect(likePattern('\\')).toBe('%\\\\%');
    expect(likePattern('a\\%b')).toBe('%a\\\\\\%b%');
  });

  it('S06.1 AC3 leaves other characters as typed', () => {
    expect(likePattern("Büchi's [x] (y) *.?")).toBe("%Büchi's [x] (y) *.?%");
  });
});
