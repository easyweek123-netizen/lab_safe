/**
 * S06.5 accessibility journeys: the student's keyboard-only search with filters (AC2 / C12–C13)
 * and that only the page's author sees "Suggest an update" on a published page (AC6 / C17).
 * Runs in the `desktop` (1280 × 800) and `mobile` (375 × 812) projects.
 */
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { logIn, logInAsAdmin, type Account } from '../helpers/accounts';
import { apiContributor, approveThroughApi, uniquePageName } from '../helpers/review';
import {
  expectFocusVisible,
  filtersButton,
  openSearch,
  resultRow,
  resultsStatus,
  searchBox,
  searchForByKeyboard,
  tabTo,
} from '../helpers/search';
import { FIRST_SEED_NAME } from '../helpers/search-seed';

/** Seeded page used for the keyboard journey: unique name, Analytical & spectroscopy, Low. */
const KEYBOARD_SEED_NAME = FIRST_SEED_NAME;

/** A fresh browser context (no cookies) at the width of `page`. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/** Checkbox in a named filter group. */
function filterCheckbox(page: Page, group: string, label: string) {
  return page.getByRole('group', { name: group }).getByRole('checkbox', { name: label });
}

/**
 * Tabs to `box`, toggles it with Space, waits for results to settle, and asserts the focus and
 * visible outline stayed on that box (S06.5 AC2).
 */
async function toggleFilterWithSpace(
  page: Page,
  box: Locator,
  options: { shift?: boolean; maxTabs?: number } = {},
) {
  await tabTo(page, box, { maxTabs: options.maxTabs ?? 80, shift: options.shift });
  await page.keyboard.press('Space');
  await expect(resultsStatus(page)).not.toHaveText('Searching…');
  await expect(box).toBeFocused();
  await expectFocusVisible(box);
}

test('S06.5 AC2 keyboard-only search: Enter, Filters, Space on checkboxes, Clear all and open a result with visible focus and Filters (n)', async ({
  page,
}) => {
  await openSearch(page);

  // Tab to the box, type a unique seeded name, Enter — count announced, focus stays.
  await searchForByKeyboard(page, KEYBOARD_SEED_NAME);
  await expect(resultsStatus(page)).toHaveText('1 safety page');
  await expect(searchBox(page)).toBeFocused();
  await expectFocusVisible(searchBox(page));
  await expect(resultRow(page, KEYBOARD_SEED_NAME)).toBeVisible();

  // Open Filters with Enter.
  await tabTo(page, filtersButton(page));
  await page.keyboard.press('Enter');
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true');
  await expectFocusVisible(filtersButton(page));

  // Two values in Category (OR), one in Hazard level — seed has Analytical & Low, so results stay.
  const analytical = filterCheckbox(page, 'Category', 'Analytical & spectroscopy');
  const heating = filterCheckbox(page, 'Category', 'Heating & thermal');
  const low = filterCheckbox(page, 'Hazard level', 'Low');

  // Analytical first (the seed's category), then a second category, then Low.
  await toggleFilterWithSpace(page, analytical);
  await expect(analytical).toBeChecked();
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await expect(resultsStatus(page)).toHaveText('1 safety page');

  await toggleFilterWithSpace(page, heating, { shift: true, maxTabs: 20 });
  await expect(heating).toBeChecked();
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await expect(resultsStatus(page)).toHaveText('1 safety page');

  await toggleFilterWithSpace(page, low);
  await expect(low).toBeChecked();
  await expect(filtersButton(page)).toHaveText('Filters (2)');
  await expect(resultsStatus(page)).toHaveText('1 safety page');

  // Untick one of the two Category values — still Filters (2).
  await toggleFilterWithSpace(page, heating, { shift: true });
  await expect(heating).not.toBeChecked();
  await expect(filtersButton(page)).toHaveText('Filters (2)');
  await expect(resultsStatus(page)).toHaveText('1 safety page');

  // Clear all → focus on Filters, label back to "Filters".
  const clearAll = page.getByRole('button', { name: 'Clear all', exact: true });
  await tabTo(page, clearAll, { shift: true, maxTabs: 20 });
  await page.keyboard.press('Enter');
  await expect(filtersButton(page)).toBeFocused();
  await expectFocusVisible(filtersButton(page));
  await expect(filtersButton(page)).toHaveText('Filters');
  await expect(resultsStatus(page)).toHaveText('1 safety page');
  await expect(analytical).not.toBeChecked();
  await expect(low).not.toBeChecked();

  // Open the result with Enter.
  const resultLink = resultRow(page, KEYBOARD_SEED_NAME).getByRole('link', {
    name: KEYBOARD_SEED_NAME,
    exact: true,
  });
  await tabTo(page, resultLink, { maxTabs: 80 });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: KEYBOARD_SEED_NAME, level: 1 })).toBeVisible();
});

test('S06.5 AC6 anonymous visitor, another contributor and an admin never see "Suggest an update" on a published page', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const author = await apiContributor(testInfo);
  const other = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const submitted = await author.submit(name);
    const slug = await approveThroughApi(submitted.id);
    const publicPath = `/instruments/${slug}`;

    async function expectNoSuggestUpdate(visitor: Page) {
      await visitor.goto(publicPath);
      await expect(visitor.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
      await expect(
        visitor.getByRole('link', { name: 'Suggest an update', exact: true }),
      ).toHaveCount(0);
      await expect(
        visitor.getByRole('button', { name: 'Suggest an update', exact: true }),
      ).toHaveCount(0);
    }

    const visitor = await anonymous.newPage();
    await expectNoSuggestUpdate(visitor);

    await logInAs(page, other.account);
    await expectNoSuggestUpdate(page);

    await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
    await logInAsAdmin(page);
    await expectNoSuggestUpdate(page);
  } finally {
    await author.dispose();
    await other.dispose();
    await anonymous.close();
  }
});
