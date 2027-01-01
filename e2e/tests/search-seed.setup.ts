/**
 * Playwright setup project for S06.4: seeds ≥ 50 published pages through the test app's API
 * before desktop and mobile specs run (AC1), and checks coverage plus idempotency (AC1, AC2).
 * Then the assistant seed (S07.4 AC5): the unapproved and deleted pages the M6 check asks about.
 */
import { test, expect } from '@playwright/test';
import {
  ASSISTANT_SEED_PAGES,
  assertAssistantSeed,
  assertTestCopy,
  assistantSeedRows,
  seedAssistantPages,
} from '../helpers/assistant-seed';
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

test('S07.4 AC5 seeds a pending and a rejected new page, a pending and a rejected update, and a deleted page, none of whose words is public', async () => {
  await seedAssistantPages();
  await assertAssistantSeed();

  const rows = await assistantSeedRows();
  const statusOf = (name: string) =>
    rows.filter((row) => row.name === name).map((row) => row.status);
  const pages = ASSISTANT_SEED_PAGES;
  expect(statusOf(pages.pendingNew.name)).toEqual(['PENDING']);
  expect(statusOf(pages.rejectedNew.name)).toEqual(['REJECTED']);
  expect(statusOf(pages.pendingUpdate.live.name)).toEqual(['APPROVED']);
  expect(statusOf(pages.pendingUpdate.update.name)).toEqual(['PENDING']);
  expect(statusOf(pages.rejectedUpdate.live.name)).toEqual(['APPROVED']);
  expect(statusOf(pages.rejectedUpdate.update.name)).toEqual(['REJECTED']);
  expect(statusOf(pages.deleted.name)).toEqual([]);
});

test('S07.4 AC5 the assistant seed is idempotent and refuses any address but the test copy', async () => {
  const before = await assistantSeedRows();
  await seedAssistantPages();
  expect(await assistantSeedRows()).toEqual(before);
  await assertAssistantSeed();

  expect(() => assertTestCopy('http://localhost:3000')).toThrow(
    'Assistant seed refuses to run against http://localhost:3000; only the test copy.',
  );
  expect(() => assertTestCopy('http://localhost:4100')).not.toThrow();
});
