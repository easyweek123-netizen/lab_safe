/**
 * Shared steps of the search journey (S06.1): open `/`, submit a search, and find a result row by
 * name. Also rejects a pending submission and deletes a published page as the setup admin through
 * the API, for the R1 cases that the browser then checks. S06.3 adds a focus-visible check for
 * keyboard journeys.
 */
import { expect, request, type Locator, type Page, type TestInfo } from '@playwright/test';
import { TEST_ADMIN, TEST_BASE_URL } from '../test-env';

const SEARCH_LABEL = 'Search by name, manufacturer or model';

/** A unique token shared by several page names in one test, so a search finds only those pages. */
export function uniqueSearchToken(testInfo: TestInfo): string {
  return `${testInfo.project.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Opens `/` and waits for the search page heading. */
export async function openSearch(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
}

/** The labelled search box on `/`. */
export function searchBox(page: Page) {
  return page.getByRole('searchbox', { name: SEARCH_LABEL });
}

/** The address's `q`, or `null` when it is absent. */
function queryText(page: Page): string | null {
  return new URL(page.url()).searchParams.get('q');
}

/**
 * Types `text` into the search box and presses Enter; waits for the address's `q` (or its absence
 * when the text is only spaces) and for the status to leave "Searching…". Uses clear +
 * `pressSequentially` so React's controlled state matches before submit (a fast `fill` can lose to
 * a re-render that still holds the previous `typed` value).
 */
export async function searchFor(page: Page, text: string) {
  const trimmed = text.trim();
  const box = searchBox(page);
  await box.click();
  await box.fill('');
  await expect(box).toHaveValue('');
  if (text !== '') {
    await box.pressSequentially(text);
  }
  await expect(box).toHaveValue(text);
  await box.press('Enter');
  if (trimmed === '') {
    await expect.poll(() => queryText(page)).toBeNull();
  } else {
    await expect.poll(() => queryText(page)).toBe(trimmed);
  }
  await expect(page.getByRole('status').or(page.getByRole('alert'))).not.toHaveText('Searching…');
}

/** The result row whose name link is exactly `name`. */
export function resultRow(page: Page, name: string) {
  return page
    .getByRole('list', { name: 'Search results' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name, exact: true }) });
}

/** A request context logged in as the setup admin (`TEST_ADMIN`). */
async function setupAdminApi() {
  const admin = await request.newContext({ baseURL: TEST_BASE_URL });
  const login = await admin.post('/api/auth/login', {
    data: { email: TEST_ADMIN.email, password: TEST_ADMIN.password },
  });
  if (!login.ok()) {
    await admin.dispose();
    throw new Error(
      `Logging in as the setup admin answered ${login.status()}: ${await login.text()}`,
    );
  }
  return admin;
}

/**
 * Rejects a pending submission as the setup admin through the API (S04.3), with a note; used so
 * AC1 can leave a rejected new page that must not appear in search.
 */
export async function rejectThroughApi(submissionId: string, note: string): Promise<void> {
  const admin = await setupAdminApi();
  try {
    const rejected = await admin.post(`/api/admin/submissions/${submissionId}/reject`, {
      data: { note },
    });
    if (!rejected.ok()) {
      throw new Error(`Rejecting answered ${rejected.status()}: ${await rejected.text()}`);
    }
  } finally {
    await admin.dispose();
  }
}

/** Deletes a published page as the setup admin through the API (S05.3 AC10). */
export async function deletePublishedPage(slug: string): Promise<void> {
  const admin = await setupAdminApi();
  try {
    const deleted = await admin.delete(`/api/admin/instruments/${slug}`, {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    if (!deleted.ok()) {
      throw new Error(`Deleting answered ${deleted.status()}: ${await deleted.text()}`);
    }
  } finally {
    await admin.dispose();
  }
}

/** The "Filters" / "Filters (n)" disclosure on `/`. */
export function filtersButton(page: Page) {
  return page.getByRole('button', { name: /^Filters/ });
}

/** Opens the filter panel when it is closed (`aria-expanded` false). */
export async function openFilters(page: Page) {
  const button = filtersButton(page);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}

/**
 * Asserts `locator` is focused and shows a visible focus outline (computed `outline-style` is not
 * `none`), as required for the keyboard journeys (S06.3 AC7, S06.5).
 */
export async function expectFocusVisible(locator: Locator) {
  await expect(locator).toBeFocused();
  await expect
    .poll(() =>
      locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return style.outlineStyle;
      }),
    )
    .not.toBe('none');
}

/**
 * Presses Tab (or Shift+Tab) until `locator` is the focused element, then checks a visible focus
 * outline. Used by keyboard-only journeys after the page is open.
 */
export async function tabTo(
  page: Page,
  locator: Locator,
  options: { shift?: boolean; maxTabs?: number } = {},
) {
  const maxTabs = options.maxTabs ?? 40;
  const key = options.shift === true ? 'Shift+Tab' : 'Tab';
  for (let i = 0; i < maxTabs; i++) {
    const focused = await locator
      .evaluate((element) => element === document.activeElement)
      .catch(() => false);
    if (focused) {
      await expectFocusVisible(locator);
      return;
    }
    await page.keyboard.press(key);
  }
  throw new Error(`Tabbed ${maxTabs} times without reaching the target control.`);
}

/**
 * Keyboard-only search (S06.5 AC2, S06.3): Tab to the box, type `text`, press Enter, wait for the
 * address and for "Searching…" to leave. Clears any previous value with ControlOrMeta+A and
 * Backspace. Callers must already be on `/` and must use only the keyboard afterwards.
 */
export async function searchForByKeyboard(page: Page, text: string) {
  const trimmed = text.trim();
  const box = searchBox(page);
  await tabTo(page, box);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  if (text !== '') {
    await page.keyboard.type(text);
  }
  await expect(box).toHaveValue(text);
  await page.keyboard.press('Enter');
  if (trimmed === '') {
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBeNull();
  } else {
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(trimmed);
  }
  await expect(page.getByRole('status').or(page.getByRole('alert'))).not.toHaveText('Searching…');
}

/** The results `status` that holds the safety-page count (not "Loading filters…"). */
export function resultsStatus(page: Page) {
  return page.getByRole('status').filter({ hasText: /safety page/ });
}

/**
 * Ticks or unticks one value in a named filter group (Category, Hazard level, …) and waits for
 * the results status to leave "Searching…". Uses click (not check/uncheck) because the boxes are
 * React-controlled from the address: Playwright's check() expects the native state to flip
 * before the URL rewrite re-renders.
 */
export async function setFilterCheckbox(
  page: Page,
  group: string,
  label: string,
  checked: boolean,
) {
  const box = page.getByRole('group', { name: group }).getByRole('checkbox', { name: label });
  if ((await box.isChecked()) !== checked) {
    await box.click();
  }
  await expect(box).toBeChecked({ checked });
  await expect(page.getByRole('status').or(page.getByRole('alert'))).not.toHaveText('Searching…');
}
