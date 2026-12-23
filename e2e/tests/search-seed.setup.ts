/**
 * Playwright setup project for S06.4: seeds ≥ 50 published pages through the test app's API
 * before desktop and mobile specs run (AC1), and checks coverage plus idempotency (AC1, AC2).
 */
import { test, expect } from '@playwright/test';
import {
  assertSeedCoverage,
  seedAlreadyPresent,
  seedSearchPages,
  SEED_PAGES,
} from '../helpers/search-seed';

test.describe.configure({ mode: 'serial' });

test('S06.4 AC1 seeds at least 50 published pages once per run', async () => {
  expect(SEED_PAGES.length).toBeGreaterThanOrEqual(50);
  await seedSearchPages();
  await assertSeedCoverage();
});

test('S06.4 AC2 seed is idempotent and keeps coverage through the API', async () => {
  expect(await seedAlreadyPresent()).toBe(true);
  await seedSearchPages();
  await assertSeedCoverage();
});
