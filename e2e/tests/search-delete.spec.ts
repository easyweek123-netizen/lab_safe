/**
 * The S06.3 delete-from-search journey (AC7): the setup admin searches a unique published page and
 * deletes it from its row with the keyboard alone (visible focus, Escape after the focus left the
 * confirmation, then confirm); the page is then gone for an anonymous visitor by name, by its
 * category with that name, and from a search of the unique token; an anonymous visitor and an
 * approved contributor see no "Delete page" in any row; nothing scrolls sideways with the
 * confirmation open. Also AC1 (who sees "Delete page") and AC6 (Escape from outside). Runs in the
 * `desktop` (1280 × 800) and `mobile` (375 × 812) projects.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { hasNoHorizontalScroll, logIn, logInAsAdmin, type Account } from '../helpers/accounts';
import { apiContributor, approveThroughApi } from '../helpers/review';
import {
  expectFocusVisible,
  filtersButton,
  openFilters,
  openSearch,
  resultRow,
  searchFor,
  searchForByKeyboard,
  setFilterCheckbox,
  tabTo,
  uniqueSearchToken,
} from '../helpers/search';

const CATEGORY_LABEL = 'Separation & evaporation';
const CONFIRMATION_TEXT =
  "Students will no longer find this page. Its photos and any update or deletion request waiting for review are removed too. This can't be undone.";

/** A fresh browser context (no cookies) at the width of `page`. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/** The confirmation in place, found by its heading "Delete <name>?". */
function confirmation(page: Page, name: string) {
  return page.getByRole('region', { name: `Delete ${name}?` });
}

/** True when any result row on `/` has a "Delete page" control. */
function deletePageButtons(page: Page) {
  return page
    .getByRole('list', { name: 'Search results' })
    .getByRole('button', { name: 'Delete page', exact: true });
}

test('S06.3 AC7 AC1 AC6 admin deletes a published page from its search row with the keyboard; Escape from outside closes first; the page is then gone for everyone and non-admins never see "Delete page"', async ({
  browser,
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const name = `Delete from search ${token}`;
  const keepName = `Keep for roles ${token}`;
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const target = await contributor.submit(name);
    await approveThroughApi(target.id);
    const keep = await contributor.submit(keepName);
    await approveThroughApi(keep.id);

    // AC1: an anonymous visitor sees the row with no "Delete page".
    const visitor = await anonymous.newPage();
    await openSearch(visitor);
    await searchFor(visitor, token);
    await expect(visitor.getByRole('status')).toHaveText('2 safety pages');
    await expect(resultRow(visitor, name)).toBeVisible();
    await expect(resultRow(visitor, keepName)).toBeVisible();
    await expect(deletePageButtons(visitor)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);

    // AC1: an approved contributor (the page's author) also sees no "Delete page".
    await logInAs(page, contributor.account);
    await openSearch(page);
    await searchFor(page, token);
    await expect(page.getByRole('status')).toHaveText('2 safety pages');
    await expect(resultRow(page, name)).toBeVisible();
    await expect(deletePageButtons(page)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC1 / AC7: the setup admin's keyboard journey from an open search page.
    await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
    await logInAsAdmin(page);
    await openSearch(page);

    let deletes = 0;
    page.on('request', (sent) => {
      if (sent.method() === 'DELETE' && sent.url().includes('/api/admin/instruments/')) {
        deletes += 1;
      }
    });

    await searchForByKeyboard(page, token);
    await expect(page.getByRole('status')).toHaveText('2 safety pages');
    const row = resultRow(page, name);
    await expect(row).toBeVisible();
    const openDelete = row.getByRole('button', { name: 'Delete page', exact: true });
    await expect(openDelete).toBeVisible();

    await tabTo(page, openDelete);
    await page.keyboard.press('Enter');
    const dialog = confirmation(page, name);
    await expect(dialog).toBeVisible();
    const heading = dialog.getByRole('heading', { name: `Delete ${name}?`, level: 3 });
    await expect(heading).toBeFocused();
    await expectFocusVisible(heading);
    await expect(dialog.getByText(CONFIRMATION_TEXT, { exact: true })).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC6 / AC7: move the focus out (header LabSafe link), then Escape — closed, nothing sent.
    const labSafe = page.getByRole('banner').getByRole('link', { name: 'LabSafe' });
    await tabTo(page, labSafe, { shift: true });
    await page.keyboard.press('Escape');
    await expect(confirmation(page, name)).toHaveCount(0);
    await expect(openDelete).toBeFocused();
    await expectFocusVisible(openDelete);
    expect(deletes).toBe(0);
    await expect(resultRow(page, name)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'safety page' })).toHaveText(
      '2 safety pages',
    );

    // Confirm the delete with the keyboard alone.
    await page.keyboard.press('Enter');
    await expect(confirmation(page, name)).toBeVisible();
    await expect(
      confirmation(page, name).getByRole('heading', { name: `Delete ${name}?`, level: 3 }),
    ).toBeFocused();
    const confirmDelete = confirmation(page, name).getByRole('button', {
      name: 'Delete page',
      exact: true,
    });
    await tabTo(page, confirmDelete);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'was deleted' })).toHaveText(
      `${name} was deleted.`,
    );
    await expect(page.getByRole('status').filter({ hasText: 'was deleted' })).toBeFocused();
    await expect(resultRow(page, name)).toHaveCount(0);
    await expect(resultRow(page, keepName)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'safety page' })).toHaveText(
      '1 safety page',
    );
    expect(deletes).toBe(1);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // After delete: anonymous visitor cannot find the page by name, category+name, or token.
    await openSearch(visitor);
    await searchFor(visitor, name);
    await expect(visitor.getByRole('status')).toHaveText('No safety pages match your search.');
    await expect(resultRow(visitor, name)).toHaveCount(0);

    await openFilters(visitor);
    await setFilterCheckbox(visitor, 'Category', CATEGORY_LABEL, true);
    await expect(visitor.getByRole('status')).toHaveText('No safety pages match your search.');
    await expect(resultRow(visitor, name)).toHaveCount(0);
    await expect(filtersButton(visitor)).toHaveText('Filters (1)');

    await searchFor(visitor, token);
    await expect(resultRow(visitor, name)).toHaveCount(0);
    await expect(resultRow(visitor, keepName)).toBeVisible();
    await expect(visitor.getByRole('status')).toHaveText('1 safety page');

    // AC1 / AC7: still no "Delete page" for anonymous or the contributor on remaining rows.
    await expect(deletePageButtons(visitor)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);

    await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
    await logInAs(page, contributor.account);
    await openSearch(page);
    await searchFor(page, token);
    await expect(resultRow(page, keepName)).toBeVisible();
    await expect(deletePageButtons(page)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  } finally {
    await anonymous.close();
    await contributor.dispose();
  }
});
