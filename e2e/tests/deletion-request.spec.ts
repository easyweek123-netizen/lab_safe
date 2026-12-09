/**
 * The S05.4 journey in the browser (AC11): a contributor's page published through the API; its
 * author requests deletion from the live row in "My submissions" (Cancel first, then confirm) →
 * "Deletion requested" → an anonymous visitor still sees the page, byte for byte the same, with its
 * photo (AC2) → the setup admin finds "Deletion request" in "Pages to review", opens the request's
 * page and rejects it with a note → the author's row shows "Deletion request rejected" with the
 * note and its line breaks → the author requests again → the admin deletes the page from the
 * request's page → "Page not found" for the anonymous visitor and the page gone from the author's
 * "My submissions". Every screen is checked for sideways scrolling. Runs in the `desktop`
 * (1280 × 800) and `mobile` (375 × 812) projects with fresh accounts and page names per test.
 */
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { hasNoHorizontalScroll, logIn, logInAsAdmin, type Account } from '../helpers/accounts';
import {
  apiContributor,
  approveThroughApi,
  expectPhotoLoaded,
  openReviewQueue,
  reviewRow,
  todayInBrowser,
  uniquePageName,
} from '../helpers/review';

const CONFIRMATION_TEXT =
  'An admin will review your request. The page stays public until an admin deletes it.';
const REJECT_NOTE = 'The instrument is still in room 2.07.\nWe use it every week.';

/** A fresh browser context (no cookies) at the width of `page`, so its checks run at it too. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/** The rows of the page called `name` in "My submissions". */
function mySubmissionRows(page: Page, name: string) {
  return page
    .getByRole('list', { name: 'My submissions' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name, exact: true }) });
}

/** The request's confirmation in place, found by its heading. */
function requestConfirmation(page: Page, name: string) {
  return page.getByRole('region', { name: `Request deletion of ${name}?` });
}

/** Presses "Request deletion" in `row` and checks the confirmation and the focus on its heading. */
async function openRequestConfirmation(page: Page, row: Locator, name: string) {
  await row.getByRole('button', { name: 'Request deletion', exact: true }).click();
  const dialog = requestConfirmation(page, name);
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('heading', { name: `Request deletion of ${name}?`, level: 3 }),
  ).toBeFocused();
  await expect(dialog.getByText(CONFIRMATION_TEXT, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Request deletion', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  return dialog;
}

/** Confirms the request and waits for "Deletion requested" and the `status` in the row. */
async function confirmRequest(page: Page, row: Locator, name: string) {
  await requestConfirmation(page, name)
    .getByRole('button', { name: 'Request deletion', exact: true })
    .click();
  await expect(requestConfirmation(page, name)).toHaveCount(0);
  await expect(row.getByText('Deletion requested', { exact: true })).toBeVisible();
  await expect(row.getByRole('status')).toHaveText(`Deletion of ${name} was requested.`);
  await expect(row.getByRole('button', { name: 'Request deletion' })).toHaveCount(0);
}

/**
 * Opens the deletion request of `name` from "Pages to review" and waits for the loaded page;
 * checks the row's kind, requester and date first.
 */
async function openDeletionRequest(page: Page, name: string, requester: string) {
  await openReviewQueue(page);
  const row = reviewRow(page, name);
  await expect(row).toHaveCount(1);
  await expect(row.getByText('Deletion request', { exact: true })).toBeVisible();
  await expect(row.getByText(`Requested by ${requester}`, { exact: true })).toBeVisible();
  const today = await todayInBrowser(page);
  await expect(row.getByText(`Requested ${today}`, { exact: true })).toBeVisible();
  expect(await hasNoHorizontalScroll(page)).toBe(true);

  await row.getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/deletion-requests\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole('heading', { name: 'Review a deletion request', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(`Requested by ${requester} on ${today}`)).toBeVisible();
  await expect(page.getByRole('heading', { name, level: 2, exact: true })).toBeVisible();
  await expectPhotoLoaded(page.getByRole('img', { name: `Photo of ${name}`, exact: true }));
  await expect(page.getByText(/^Last approved /)).toBeVisible();
  const decision = page.getByRole('region', { name: 'Decision' });
  await expect(decision.getByRole('button', { name: 'Delete page', exact: true })).toBeVisible();
  await expect(decision.getByLabel('Note for the contributor', { exact: true })).toBeVisible();
  await expect(decision.getByRole('button', { name: 'Reject request', exact: true })).toBeVisible();
  expect(await hasNoHorizontalScroll(page)).toBe(true);
  return decision;
}

test('S05.4 AC11 AC2 the author requests deletion → "Deletion requested" → an anonymous visitor still sees the page → "Deletion request" in the queue → the admin rejects with a note → "Deletion request rejected" with the note → the author requests again → the admin deletes from the request → "Page not found" and the page gone from "My submissions"', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  const adminContext = await freshContext(browser, page);
  const anonymous = await freshContext(browser, page);
  try {
    const live = await contributor.submit(name);
    const slug = await approveThroughApi(live.id);
    const publicPath = `/instruments/${slug}`;
    const before = await anonymous.request.get(`/api/instruments/${slug}`);
    expect(before.status()).toBe(200);
    const bodyBefore = await before.text();

    // AC1: the author's live row offers "Request deletion"; nothing scrolls sideways.
    await logInAs(page, contributor.account);
    const row = mySubmissionRows(page, name);
    await expect(row).toHaveCount(1);
    const openButton = row.getByRole('button', { name: 'Request deletion', exact: true });
    await expect(openButton).toBeVisible();
    await expect(row.getByRole('button', { name: 'Delete page' })).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // Cancel and Escape close the confirmation, send nothing and return the focus.
    let requests = 0;
    page.on('request', (sent) => {
      if (
        sent.method() === 'POST' &&
        sent.url().endsWith(`/api/instruments/${slug}/deletion-request`)
      ) {
        requests += 1;
      }
    });
    const dialog = await openRequestConfirmation(page, row, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(requestConfirmation(page, name)).toHaveCount(0);
    await expect(openButton).toBeFocused();
    await openRequestConfirmation(page, row, name);
    await page.keyboard.press('Escape');
    await expect(requestConfirmation(page, name)).toHaveCount(0);
    await expect(openButton).toBeFocused();
    expect(requests).toBe(0);

    // Confirm → "Deletion requested".
    await openRequestConfirmation(page, row, name);
    await confirmRequest(page, row, name);
    expect(requests).toBe(1);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC2: the anonymous visitor sees the page unchanged, byte for byte, with its photo.
    const after = await anonymous.request.get(`/api/instruments/${slug}`);
    expect(after.status()).toBe(200);
    expect(await after.text()).toBe(bodyBefore);
    const visitor = await anonymous.newPage();
    await visitor.goto(publicPath);
    await expect(visitor.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
    await expectPhotoLoaded(visitor.getByRole('img', { name: `Photo of ${name}`, exact: true }));
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);

    // AC3, AC4: the admin finds the request in "Pages to review" and opens it.
    const admin = await adminContext.newPage();
    await logInAsAdmin(admin);
    let decision = await openDeletionRequest(admin, name, contributor.account.name);

    // AC5: an empty note is refused next to the field; then reject with a note.
    await decision.getByRole('button', { name: 'Reject request', exact: true }).click();
    const note = decision.getByLabel('Note for the contributor', { exact: true });
    await expect(decision.getByText('Enter a note for the contributor')).toBeVisible();
    await expect(note).toBeFocused();
    await note.fill(REJECT_NOTE);
    await decision.getByRole('button', { name: 'Reject request', exact: true }).click();
    await expect(admin).toHaveURL('/admin/review');
    await expect(admin.getByRole('status').filter({ hasText: 'was rejected' })).toHaveText(
      `The deletion request for ${name} was rejected.`,
    );
    await expect(reviewRow(admin, name)).toHaveCount(0);

    // AC5: the page stays public.
    expect((await anonymous.request.get(`/api/instruments/${slug}`)).status()).toBe(200);

    // AC5: the author's row shows the rejection, the note with its line breaks, and the button again.
    await page.reload();
    await expect(row.getByText('Deletion request rejected', { exact: true })).toBeVisible();
    const shownNote = row.getByText(/^Admin's note: /);
    await expect(shownNote).toBeVisible();
    expect(await shownNote.textContent()).toBe(`Admin's note: ${REJECT_NOTE}`);
    expect(await shownNote.evaluate((element) => getComputedStyle(element).whiteSpace)).toBe(
      'pre-wrap',
    );
    await expect(openButton).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC6: the author requests again → pending with no note.
    await openRequestConfirmation(page, row, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await confirmRequest(page, row, name);
    await expect(row.getByText('Deletion request rejected')).toHaveCount(0);
    await expect(row.getByText(/^Admin's note: /)).toHaveCount(0);
    expect(requests).toBe(2);

    // AC6: back in "Pages to review" (opened afresh from another page, since a list already
    // shown is not polled); the admin deletes the page from the request's page.
    await admin.goto('/contribute');
    decision = await openDeletionRequest(admin, name, contributor.account.name);
    const requestPath = new URL(admin.url()).pathname;
    await decision.getByRole('button', { name: 'Delete page', exact: true }).click();
    const deleteDialog = admin.getByRole('region', { name: `Delete ${name}?` });
    await expect(
      deleteDialog.getByRole('heading', { name: `Delete ${name}?`, level: 2 }),
    ).toBeFocused();
    expect(await hasNoHorizontalScroll(admin)).toBe(true);
    await deleteDialog.getByRole('button', { name: 'Delete page', exact: true }).click();
    await expect(admin).toHaveURL('/admin/review');
    await expect(admin.getByRole('status').filter({ hasText: 'was deleted' })).toHaveText(
      `${name} was deleted.`,
    );
    await expect(reviewRow(admin, name)).toHaveCount(0);
    expect((await admin.request.get(`/api${requestPath}`)).status()).toBe(404);

    // The anonymous visitor gets "Page not found".
    await visitor.goto(publicPath);
    await expect(visitor.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);
    expect((await anonymous.request.get(`/api/instruments/${slug}`)).status()).toBe(404);

    // The page with all its rows is gone from the author's "My submissions".
    await page.goto('/contribute');
    await expect(page.getByText("You haven't submitted any pages yet.")).toBeVisible();
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  } finally {
    await anonymous.close();
    await adminContext.close();
    await contributor.dispose();
  }
});
