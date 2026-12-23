/**
 * Nearest-rank percentile for the S06.4 timed search measurements (AC4): for 20 samples the
 * 95th percentile is the 19th of the sorted list.
 */
export function percentileNearestRank(samples: readonly number[], p: number): number {
  if (samples.length === 0) {
    throw new Error('percentileNearestRank needs at least one sample.');
  }
  if (p <= 0 || p > 100) {
    throw new Error(`percentileNearestRank p must be in (0, 100], got ${p}.`);
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[rank - 1]!;
}
