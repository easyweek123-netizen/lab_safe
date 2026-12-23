/**
 * S06.4 AC3 / AC4: timed M2 (top search result) and M1 (public page h1 + photo) over 20 searches
 * at each Playwright width, after one warm-up. Times from Enter; waits use animation-frame polling.
 */
import { expect, test, type Page } from '@playwright/test';
import { percentileNearestRank } from '../helpers/percentile';
import { openSearch, searchBox } from '../helpers/search';
import { TIMED_SEARCHES, type TimedSearch } from '../helpers/search-seed';

const M2_LIMIT_MS = 1000;
const M1_LIMIT_MS = 3000;

/** Waits until `/` has finished its first (or current) results load. */
async function waitForResultsSettled(page: Page) {
  await expect(page.getByRole('status').or(page.getByRole('alert'))).not.toHaveText('Searching…');
}

/**
 * Types `text` into the search box without submitting, so the timed Enter can start the clock
 * (same clear + pressSequentially approach as `searchFor`).
 */
async function typeSearchText(page: Page, text: string) {
  const box = searchBox(page);
  await box.click();
  await box.fill('');
  await expect(box).toHaveValue('');
  await box.pressSequentially(text);
  await expect(box).toHaveValue(text);
}

/** True when the first result row's name link is exactly `expectedName`. */
async function waitForTopResult(page: Page, expectedName: string) {
  await page.waitForFunction(
    (name) => {
      const list = document.querySelector('[aria-label="Search results"]');
      if (!list) return false;
      const firstItem = list.querySelector(':scope > li');
      if (!firstItem) return false;
      const link = firstItem.querySelector('h2 a');
      return link?.textContent === name;
    },
    expectedName,
    { polling: 'raf' },
  );
}

/** True when the public page's h1 is `expectedName` and its photo has loaded. */
async function waitForPageReady(page: Page, expectedName: string) {
  await page.waitForFunction(
    (name) => {
      const heading = document.querySelector('h1');
      if (!heading || heading.textContent !== name) return false;
      const photo = document.querySelector(`img[alt="Photo of ${name}"]`);
      return photo instanceof HTMLImageElement && photo.complete && photo.naturalWidth > 0;
    },
    expectedName,
    { polling: 'raf' },
  );
}

/**
 * One timed search from Enter: M2 until the expected name is the top result, then open it; M1
 * until the h1 and photo are ready. Both durations are from the same Enter.
 */
async function measureSearch(page: Page, search: TimedSearch): Promise<{ m2: number; m1: number }> {
  await openSearch(page);
  await waitForResultsSettled(page);
  await typeSearchText(page, search.text);

  const started = Date.now();
  await searchBox(page).press('Enter');

  try {
    await waitForTopResult(page, search.expectedName);
  } catch (error) {
    const top = await page
      .locator('[aria-label="Search results"] > li h2 a')
      .first()
      .textContent()
      .catch(() => null);
    throw new Error(
      `Top result was not "${search.expectedName}" for search "${search.text}" (saw ${JSON.stringify(top)}).`,
      { cause: error },
    );
  }
  const m2 = Date.now() - started;

  await page
    .getByRole('list', { name: 'Search results' })
    .getByRole('listitem')
    .first()
    .getByRole('link', { name: search.expectedName, exact: true })
    .click();
  await waitForPageReady(page, search.expectedName);
  const m1 = Date.now() - started;

  return { m2, m1 };
}

test('S06.4 AC3 AC4 measures M2 and M1 over 20 searches, prints p95, and fails over the limits', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  expect(TIMED_SEARCHES).toHaveLength(20);

  // Warm-up: same journey as a measured search, not counted (AC3).
  await measureSearch(page, TIMED_SEARCHES[0]!);

  const m2Samples: number[] = [];
  const m1Samples: number[] = [];
  for (const search of TIMED_SEARCHES) {
    const { m2, m1 } = await measureSearch(page, search);
    m2Samples.push(m2);
    m1Samples.push(m1);
  }

  const m2P95 = percentileNearestRank(m2Samples, 95);
  const m1P95 = percentileNearestRank(m1Samples, 95);
  console.log(`M2 p95 ${m2P95} ms · M1 p95 ${m1P95} ms (20 searches, ${testInfo.project.name})`);

  expect(
    m2P95,
    `M2 p95 ${m2P95} ms exceeds ${M2_LIMIT_MS} ms (${testInfo.project.name})`,
  ).toBeLessThanOrEqual(M2_LIMIT_MS);
  expect(
    m1P95,
    `M1 p95 ${m1P95} ms exceeds ${M1_LIMIT_MS} ms (${testInfo.project.name})`,
  ).toBeLessThanOrEqual(M1_LIMIT_MS);
});
