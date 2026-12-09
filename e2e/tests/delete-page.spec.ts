/**
 * The S05.3 journeys in the browser (AC9): a contributor's published page with a pending update
 * (S05.1 helpers); the author's edit form of the update and an admin's preview of it are open; the
 * setup admin deletes the page from its public address (Cancel first, then confirm) and lands on
 * "Pages to review" with the confirmation; the open preview's "Approve" and the author's "Save
 * changes" then say the page no longer exists (AC5); an anonymous visitor gets "Page not found"
 * and 404 for the page, the live photo and the update's photo (AC4); the update is gone from
 * "Pages to review" and from its author's "My submissions". Also an admin deletes their own page
 * from its row in "My submissions" (AC1, AC3). Runs in the `desktop` (1280 × 800) and `mobile`
 * (375 × 812) projects with fresh accounts and page names per test.
 */
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import {
  changeRoleAsSetupAdmin,
  hasNoHorizontalScroll,
  logIn,
  logInAsAdmin,
  type Account,
} from '../helpers/accounts';
import {
  apiContributor,
  approveThroughApi,
  expectPhotoLoaded,
  reviewRow,
  uniquePageName,
} from '../helpers/review';

const CONFIRMATION_TEXT =
  "Students will no longer find this page. Its photos and any update or deletion request waiting for review are removed too. This can't be undone.";
const PAGE_DELETED_MESSAGE = 'This page no longer exists. It may have been deleted.';
const TYPED_SAFE_OPERATION = 'Start the rotation before the vacuum, then lower the flask.';

/** A fresh browser context (no cookies) at the width of `page`, so its checks run at it too. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/** The rows of the page called `name` in "My submissions" (the live version and any update). */
function mySubmissionRows(page: Page, name: string) {
  return page
    .getByRole('list', { name: 'My submissions' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name, exact: true }) });
}

/** The confirmation in place, found by its heading "Delete <name>?". */
function confirmation(page: Page, name: string) {
  return page.getByRole('region', { name: `Delete ${name}?` });
}

/** Presses "Delete page" in `scope` and checks the confirmation and the focus on its heading. */
async function openConfirmation(page: Page, scope: Page | Locator, name: string) {
  await scope.getByRole('button', { name: 'Delete page', exact: true }).click();
  const dialog = confirmation(page, name);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: `Delete ${name}?` })).toBeFocused();
  await expect(dialog.getByText(CONFIRMATION_TEXT, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Delete page', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  return dialog;
}

/** Confirms the delete and waits for "Pages to review" with "<name> was deleted.". */
async function confirmDelete(page: Page, name: string) {
  await confirmation(page, name).getByRole('button', { name: 'Delete page', exact: true }).click();
  await expect(page).toHaveURL('/admin/review');
  await expect(page.getByRole('heading', { name: 'Pages to review', level: 1 })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'was deleted' })).toHaveText(
    `${name} was deleted.`,
  );
}

test('S05.3 AC9 AC2 AC3 AC4 AC5 a published page with a pending update → the admin deletes it from the public page (Cancel first, then confirm) → "Pages to review" with the confirmation → the open preview and the author\'s open form say the page no longer exists → an anonymous visitor gets "Page not found" and 404 for the photos → the update is gone from the queue and from "My submissions"', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  const authorContext = await freshContext(browser, page);
  const anonymous = await freshContext(browser, page);
  try {
    const live = await contributor.submit(name);
    const slug = await approveThroughApi(live.id);
    const publicPath = `/instruments/${slug}`;
    const update = await contributor.suggestUpdate(slug, name);

    // AC5: the author has the edit form of the update open, with a change typed.
    const author = await authorContext.newPage();
    await logInAs(author, contributor.account);
    // AC1: the page's contributor author sees no "Delete page" on the public page.
    await author.goto(publicPath);
    await expect(author.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
    await expect(author.getByRole('button', { name: 'Delete page' })).toHaveCount(0);
    await author.goto(`/contribute/submissions/${update.id}`);
    await expect(author.getByRole('heading', { name: 'Edit safety page', level: 1 })).toBeVisible();
    const authorSafeOperation = author.getByLabel('Safe operation', { exact: true });
    await expect(authorSafeOperation).not.toHaveValue('');
    await authorSafeOperation.fill(TYPED_SAFE_OPERATION);

    // AC5: an admin has the update's preview open before the deletion (a second tab).
    await logInAsAdmin(page);
    const preview = await page.context().newPage();
    await preview.goto(`/admin/review/${update.id}`);
    await expect(
      preview.getByRole('heading', { name: 'Review an update', level: 1 }),
    ).toBeVisible();
    await expect(preview.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();

    // The anonymous visitor sees the page and its photo before the deletion.
    const visitor = await anonymous.newPage();
    await visitor.goto(publicPath);
    await expect(visitor.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
    await expectPhotoLoaded(visitor.getByRole('img', { name: `Photo of ${name}`, exact: true }));
    await expect(visitor.getByRole('button', { name: 'Delete page' })).toHaveCount(0);

    // AC1, AC9: "Delete page" at the end of the public page; nothing scrolls sideways.
    await page.goto(publicPath);
    await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
    const deleteButton = page.getByRole('button', { name: 'Delete page', exact: true });
    await expect(deleteButton).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC2: Cancel closes the confirmation, sends nothing and returns the focus.
    let deletes = 0;
    page.on('request', (sent) => {
      if (sent.method() === 'DELETE' && sent.url().includes('/api/admin/instruments/')) {
        deletes += 1;
      }
    });
    const dialog = await openConfirmation(page, page, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirmation(page, name)).toHaveCount(0);
    await expect(deleteButton).toBeFocused();
    expect(deletes).toBe(0);

    // AC2: Escape does the same as Cancel.
    await openConfirmation(page, page, name);
    await page.keyboard.press('Escape');
    await expect(confirmation(page, name)).toHaveCount(0);
    await expect(deleteButton).toBeFocused();
    expect(deletes).toBe(0);

    // AC3: confirm → "Pages to review" with the confirmation; the update is gone from the list.
    await openConfirmation(page, page, name);
    await confirmDelete(page, name);
    expect(deletes).toBe(1);
    await expect(reviewRow(page, name)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC5: the preview opened before the deletion refuses the approval.
    await preview.getByRole('button', { name: 'Approve', exact: true }).click();
    const refused = preview.getByRole('alert').filter({ hasText: PAGE_DELETED_MESSAGE });
    await expect(refused).toBeVisible();
    await expect(refused.getByRole('link', { name: 'Back to pages to review' })).toHaveAttribute(
      'href',
      '/admin/review',
    );
    await expect(preview).toHaveURL(`/admin/review/${update.id}`);
    await preview.close();

    // AC5: the author's open form says so on saving and keeps what was typed.
    await author.getByRole('button', { name: 'Save changes' }).click();
    await expect(author.getByRole('alert').filter({ hasText: PAGE_DELETED_MESSAGE })).toBeVisible();
    await expect(author).toHaveURL(`/contribute/submissions/${update.id}`);
    await expect(authorSafeOperation).toHaveValue(TYPED_SAFE_OPERATION);

    // AC4: the anonymous visitor gets "Page not found" and 404 for the API and both photos.
    await visitor.goto(publicPath);
    await expect(visitor.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);
    expect((await anonymous.request.get(`/api/instruments/${slug}`)).status()).toBe(404);
    expect((await anonymous.request.get(`/api/photos/${live.photoId}`)).status()).toBe(404);
    expect((await anonymous.request.get(`/api/photos/${update.photoId}`)).status()).toBe(404);
    // Also for the author and the admin.
    expect((await contributor.api.get(`/api/photos/${update.photoId}`)).status()).toBe(404);
    expect((await page.request.get(`/api/photos/${live.photoId}`)).status()).toBe(404);

    // AC4: the update and the live page are gone from the author's "My submissions".
    // Their only page is gone, so the list is empty.
    await author.goto('/contribute');
    await expect(author.getByText("You haven't submitted any pages yet.")).toBeVisible();
    await expect(author.getByRole('link', { name, exact: true })).toHaveCount(0);
    expect(await hasNoHorizontalScroll(author)).toBe(true);

    // AC4: and from "Pages to review" after a fresh load (the list may be empty by now).
    await page.goto('/admin/review');
    await expect(page.getByRole('heading', { name: 'Pages to review', level: 1 })).toBeVisible();
    await expect(
      page
        .getByRole('list', { name: 'Pages to review' })
        .or(page.getByText('No pages waiting for review.', { exact: true })),
    ).toBeVisible();
    await expect(reviewRow(page, name)).toHaveCount(0);
  } finally {
    await anonymous.close();
    await authorContext.close();
    await contributor.dispose();
  }
});

test('S05.3 AC9 AC1 AC3 an admin deletes their own page from its row in "My submissions"', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  let isAdmin = false;
  try {
    const live = await contributor.submit(name);
    const slug = await approveThroughApi(live.id);

    // AC1: a contributor's live row never has "Delete page".
    await logInAs(page, contributor.account);
    const contributorRow = mySubmissionRows(page, name);
    await expect(contributorRow).toHaveCount(1);
    await expect(
      contributorRow.getByRole('link', { name: 'Suggest an update', exact: true }),
    ).toBeVisible();
    await expect(contributorRow.getByRole('button', { name: 'Delete page' })).toHaveCount(0);

    await changeRoleAsSetupAdmin(browser, contributor.account, 'Make admin');
    isAdmin = true;

    // AC1: as an admin, their own live row has "Delete page".
    await page.reload();
    const row = mySubmissionRows(page, name);
    await expect(row.getByRole('button', { name: 'Delete page', exact: true })).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC2: Cancel returns the focus; then AC3: confirm.
    const dialog = await openConfirmation(page, row, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(row.getByRole('button', { name: 'Delete page', exact: true })).toBeFocused();
    await openConfirmation(page, row, name);
    await confirmDelete(page, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // The page is gone for everyone, and from "My submissions".
    const visitor = await anonymous.newPage();
    await visitor.goto(`/instruments/${slug}`);
    await expect(visitor.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
    expect((await anonymous.request.get(`/api/photos/${live.photoId}`)).status()).toBe(404);
    await page.goto('/contribute');
    await expect(page.getByText("You haven't submitted any pages yet.")).toBeVisible();
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
  } finally {
    await anonymous.close();
    await contributor.dispose();
    // Leave the setup admin as the only admin, even when a step above failed.
    if (isAdmin) {
      await changeRoleAsSetupAdmin(browser, contributor.account, 'Remove admin');
    }
  }
});
