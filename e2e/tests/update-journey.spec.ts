/**
 * The S05.2 journeys in the browser (AC11): a contributor's published page gets an update through
 * the API (S05.1 helper); the setup admin finds it marked "Update" in "Pages to review" next to a
 * new page marked "New", opens the preview with the live version next to it, refuses an empty
 * note and rejects with a note; the author sees "Rejected" with the note, opens the fix form from
 * the live row's "Suggest an update" and resubmits; the admin approves it and the public page
 * shows the new text, the new photo and today's "Last approved" line, while the old photo is "not
 * found" to the public. Also the rename of AC8, the save after a rejection of AC5 (for an update
 * and for a new page) and the failed reload of AC10. Runs in the `desktop` (1280 × 800) and
 * `mobile` (375 × 812) projects with fresh accounts and page names per test.
 */
import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from '@playwright/test';
import {
  banner,
  hasNoHorizontalScroll,
  logIn,
  logInAsAdmin,
  type Account,
} from '../helpers/accounts';
import {
  apiContributor,
  approveFromPreview,
  approveThroughApi,
  expectedSlug,
  expectPhotoLoaded,
  openReviewQueue,
  rejectFromPreview,
  reviewRow,
  todayInBrowser,
  uniquePageName,
  type ApiContributor,
} from '../helpers/review';
import { TEST_ADMIN, TEST_BASE_URL } from '../test-env';

const LIVE_SAFE_OPERATION = 'Start the rotation before the vacuum.';
const UPDATE_SAFE_OPERATION =
  'Start the rotation before the vacuum. Lower the flask into the bath only after that.';
const FIXED_SAFE_OPERATION =
  'Start the rotation before the vacuum. Lower the flask into the bath only after that, and vent before stopping.';
const NOTE = 'Say when to vent the system.\nKeep the rest as it is.';
const NOTE_MISSING = 'Enter a note for the contributor';
const CHANGED_MESSAGE = 'This page changed since you opened it. Review it again.';
const RELOAD_FAILED_MESSAGE =
  "Couldn't load the current version of this page. Check your connection and try again.";

/** A fresh browser context (no cookies) at the width of `page`, so its checks run at it too. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logOut(page: Page) {
  await banner(page).getByRole('button', { name: 'Log out' }).click();
  await expect(banner(page).getByRole('link', { name: 'Log in' })).toBeVisible();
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

/** The `dateTime` of the "Submitted <date>" line of a row in "Pages to review". */
async function queueSubmittedAt(page: Page, name: string): Promise<string> {
  const dateTime = await reviewRow(page, name).locator('time').getAttribute('datetime');
  if (!dateTime) {
    throw new Error(`The row of ${name} has no submission date.`);
  }
  return dateTime;
}

/** The position of the row called `name` in "Pages to review" (oldest first). */
async function queuePosition(page: Page, name: string): Promise<number> {
  const names = await page
    .getByRole('list', { name: 'Pages to review' })
    .getByRole('listitem')
    .getByRole('link')
    .allInnerTexts();
  const position = names.indexOf(name);
  if (position < 0) {
    throw new Error(`${name} is not in "Pages to review".`);
  }
  return position;
}

/** Follows the name of a pending update in "Pages to review" and waits for its loaded preview. */
async function openUpdatePreview(page: Page, name: string): Promise<string> {
  await reviewRow(page, name).getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/review\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Review an update', level: 1 })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Update' }).getByRole('heading', { name, level: 2 }),
  ).toBeVisible();
  const id = new URL(page.url()).pathname.split('/').pop();
  if (!id) {
    throw new Error(`The preview has no id in its address: ${page.url()}`);
  }
  return id;
}

/** Presses "Show the live version" and waits for the loaded live page. */
async function showLiveVersion(page: Page, name: string) {
  await page.getByRole('button', { name: 'Show the live version' }).click();
  const live = page.getByRole('region', { name: 'Live version' });
  await expect(live.getByRole('heading', { name, level: 2, exact: true })).toBeVisible();
  return live;
}

/** The id of the photo an `img` shows, from the end of its address. */
function photoIdOf(src: string | null): string {
  const id = src?.split('/').pop();
  if (!id) {
    throw new Error(`The photo has no id in its address: ${String(src)}`);
  }
  return id;
}

/** A request context logged in as the setup admin. */
async function adminApi(): Promise<APIRequestContext> {
  const admin = await request.newContext({ baseURL: TEST_BASE_URL });
  const login = await admin.post('/api/auth/login', {
    data: { email: TEST_ADMIN.email, password: TEST_ADMIN.password },
  });
  expect(login.ok()).toBe(true);
  return admin;
}

/** Rejects a pending submission as the setup admin through the API (S04.3 API contract). */
async function rejectThroughApi(submissionId: string, note: string) {
  const admin = await adminApi();
  try {
    const rejected = await admin.post(`/api/admin/submissions/${submissionId}/reject`, {
      data: { note },
    });
    expect(rejected.ok(), await rejected.text()).toBe(true);
  } finally {
    await admin.dispose();
  }
}

/** The author's `PUT` of their submission with a new Safe operation text; returns the status. */
async function putSafeOperation(
  contributor: ApiContributor,
  submissionId: string,
  safeOperation: string,
): Promise<{ status: number; body: string }> {
  const read = await contributor.api.get(`/api/submissions/${submissionId}`);
  expect(read.ok()).toBe(true);
  const { content } = (await read.json()) as { content: Record<string, unknown> };
  const put = await contributor.api.put(`/api/submissions/${submissionId}`, {
    data: { ...content, safeOperation },
  });
  return { status: put.status(), body: await put.text() };
}

/** A published page of a new API contributor, called `name`: its slug and live photo id. */
async function publishedPage(contributor: ApiContributor, name: string) {
  const submission = await contributor.submit(name);
  const slug = await approveThroughApi(submission.id);
  return { slug, livePhotoId: submission.photoId };
}

test('S05.2 AC11 AC1 AC2 AC3 AC4 AC7 an update → "Update" in the queue next to "New" → preview with the live version → reject with a note → "Rejected" with the note → "Suggest an update" opens the fix form → resubmit → approve → the anonymous visitor sees the new text, the new photo and today\'s "Last approved" line, and the old photo is "not found"', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const newPageName = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const { slug, livePhotoId } = await publishedPage(contributor, name);
    const publicPath = `/instruments/${slug}`;
    // AC1: a pending new page submitted before the update.
    await contributor.submit(newPageName);
    const update = await contributor.suggestUpdate(slug, name, {
      safeOperation: UPDATE_SAFE_OPERATION,
    });
    expect(update.photoId).not.toBe(livePhotoId);

    const publicBefore = await anonymous.request.get(`/api/instruments/${slug}`);
    expect(publicBefore.status()).toBe(200);
    const publicBodyBefore = await publicBefore.text();
    const expectPublicUnchanged = async () => {
      const now = await anonymous.request.get(`/api/instruments/${slug}`);
      expect(now.status()).toBe(200);
      expect(await now.text()).toBe(publicBodyBefore);
    };

    // AC1: the update is marked "Update" with the contributor and today, after the older new page.
    await logInAsAdmin(page);
    await openReviewQueue(page);
    const today = await todayInBrowser(page);
    const updateRow = reviewRow(page, name);
    await expect(updateRow).toHaveCount(1);
    await expect(updateRow.getByText('Update', { exact: true })).toBeVisible();
    await expect(updateRow.getByText('New', { exact: true })).toHaveCount(0);
    await expect(
      updateRow.getByText(`Submitted by ${contributor.account.name}`, { exact: true }),
    ).toBeVisible();
    await expect(updateRow).toContainText(`Submitted ${today}`);
    await expect(reviewRow(page, newPageName).getByText('New', { exact: true })).toBeVisible();
    expect(await queuePosition(page, newPageName)).toBeLessThan(await queuePosition(page, name));
    const firstSubmittedAt = await queueSubmittedAt(page, name);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC2: the preview of the update, then the live version next to it.
    const updateId = await openUpdatePreview(page, name);
    expect(updateId).toBe(update.id);
    await expect(
      page.getByText(`Submitted by ${contributor.account.name} on ${today}`),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    const updateSection = page.getByRole('region', { name: 'Update' });
    await expect(updateSection.getByText(UPDATE_SAFE_OPERATION, { exact: true })).toBeVisible();
    const updatePhoto = updateSection.getByRole('img', { name: `Photo of ${name}`, exact: true });
    await expectPhotoLoaded(updatePhoto);
    expect(photoIdOf(await updatePhoto.getAttribute('src'))).toBe(update.photoId);
    await expect(page.getByRole('region', { name: 'Live version' })).toHaveCount(0);

    const live = await showLiveVersion(page, name);
    await expect(live.getByText(LIVE_SAFE_OPERATION, { exact: true })).toBeVisible();
    await expect(live.getByText(UPDATE_SAFE_OPERATION)).toHaveCount(0);
    const livePhoto = live.getByRole('img', { name: `Photo of ${name}`, exact: true });
    await expectPhotoLoaded(livePhoto);
    expect(photoIdOf(await livePhoto.getAttribute('src'))).toBe(livePhotoId);
    await expect(live.getByText(/^Last approved /)).toBeVisible();
    // AC11: side by side from 1024 px, one under the other below; nothing scrolls sideways.
    const updateBox = await updateSection.boundingBox();
    const liveBox = await live.boundingBox();
    if (!updateBox || !liveBox) {
      throw new Error('The two versions have no position on the page.');
    }
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      expect(liveBox.x).toBeGreaterThanOrEqual(updateBox.x + updateBox.width);
      expect(Math.abs(liveBox.y - updateBox.y)).toBeLessThan(5);
    } else {
      expect(liveBox.y).toBeGreaterThanOrEqual(updateBox.y + updateBox.height);
    }
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    await page.getByRole('button', { name: 'Hide the live version' }).click();
    await expect(page.getByRole('region', { name: 'Live version' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show the live version' })).toBeVisible();

    // AC3: an empty note is refused as in S04.3 AC2; then the reject with a note.
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    await expect(page.getByText(NOTE_MISSING)).toBeVisible();
    await expect(page.getByLabel('Note for the contributor', { exact: true })).toBeFocused();
    await expect(page).toHaveURL(`/admin/review/${updateId}`);
    await rejectFromPreview(page, name, NOTE);
    await expectPublicUnchanged();

    // AC3: the author sees the update "Update", "Rejected" with the note word for word.
    await logOut(page);
    await logInAs(page, contributor.account);
    const rows = mySubmissionRows(page, name);
    await expect(rows).toHaveCount(2);
    const rejectedRow = rows.filter({ hasText: 'Status: Rejected' });
    await expect(rejectedRow).toHaveCount(1);
    await expect(rejectedRow.getByText('Update', { exact: true })).toBeVisible();
    await expect(rejectedRow.getByText(`Admin's note: ${NOTE}`, { exact: true })).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC4: the live row's "Suggest an update" opens the fix form with the note above it.
    const liveRow = rows.filter({ hasText: 'Status: Approved' });
    const suggest = liveRow.getByRole('link', { name: 'Suggest an update', exact: true });
    await expect(suggest).toHaveAttribute('href', `/contribute/submissions/${updateId}`);
    await suggest.click();
    await expect(page).toHaveURL(`/contribute/submissions/${updateId}`);
    await expect(page.getByRole('heading', { name: 'Fix safety page', level: 1 })).toBeVisible();
    const noteSection = page.getByRole('region', { name: "Admin's note" });
    await expect(noteSection.getByText(NOTE, { exact: true })).toBeVisible();
    await expect(page.getByLabel('Safe operation', { exact: true })).toHaveValue(
      UPDATE_SAFE_OPERATION,
    );
    expect(await hasNoHorizontalScroll(page)).toBe(true);
    await page.getByLabel('Safe operation', { exact: true }).fill(FIXED_SAFE_OPERATION);
    await page.getByRole('button', { name: 'Resubmit for review' }).click();
    await expect(page).toHaveURL('/contribute');
    await expect(page.getByRole('status').filter({ hasText: 'was resubmitted' })).toHaveText(
      `${name} was resubmitted and is waiting for review.`,
    );
    const pendingRow = rows.filter({ hasText: 'Status: Pending' });
    await expect(pendingRow).toHaveCount(1);
    await expect(pendingRow.getByText('Update', { exact: true })).toBeVisible();
    await expect(rows.getByText(/Admin's note/)).toHaveCount(0);
    await expectPublicUnchanged();

    // AC4: back in "Pages to review" with the new date; AC7: approve with the live version shown,
    // so the admin's browser has the old public page cached.
    await logOut(page);
    await logInAsAdmin(page);
    await openReviewQueue(page);
    await expect(reviewRow(page, name)).toHaveCount(1);
    expect(Date.parse(await queueSubmittedAt(page, name))).toBeGreaterThan(
      Date.parse(firstSubmittedAt),
    );
    await openUpdatePreview(page, name);
    await expect(
      page.getByRole('region', { name: 'Update' }).getByText(FIXED_SAFE_OPERATION, { exact: true }),
    ).toBeVisible();
    await showLiveVersion(page, name);
    const approvedPath = await approveFromPreview(page, name);
    expect(approvedPath).toBe(publicPath);
    await expect(reviewRow(page, name)).toHaveCount(0);

    // AC7: the admin's browser follows the link to the new version, not a cached old page.
    await page
      .getByRole('status')
      .filter({ hasText: 'was approved' })
      .getByRole('link', { name: 'Open the public page' })
      .click();
    await expect(page).toHaveURL(publicPath);
    await expect(page.getByText(FIXED_SAFE_OPERATION, { exact: true })).toBeVisible();
    await expect(page.getByText(LIVE_SAFE_OPERATION, { exact: true })).toHaveCount(0);
    // The old photo still opens for an admin.
    expect((await page.request.get(`/api/photos/${livePhotoId}`)).status()).toBe(200);

    // AC7: the anonymous visitor sees the new text, the new photo and today's line by the admin.
    const visitor = await anonymous.newPage();
    await visitor.goto(publicPath);
    await expect(visitor.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
    await expect(visitor.getByText(FIXED_SAFE_OPERATION, { exact: true })).toBeVisible();
    await expect(visitor.getByText(NOTE)).toHaveCount(0);
    const publicPhoto = visitor.getByRole('img', { name: `Photo of ${name}`, exact: true });
    await expectPhotoLoaded(publicPhoto);
    expect(photoIdOf(await publicPhoto.getAttribute('src'))).toBe(update.photoId);
    await expect(visitor.getByText(/^Last approved /)).toHaveText(
      `Last approved ${await todayInBrowser(visitor)} by ${TEST_ADMIN.name}`,
    );
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);
    const oldPhoto = await anonymous.request.get(`/api/photos/${livePhotoId}`);
    expect(oldPhoto.status()).toBe(404);
    // The old photo still opens for its owner.
    expect((await contributor.api.get(`/api/photos/${livePhotoId}`)).status()).toBe(200);

    // AC7: the author's update is "Approved", links to the public page and is now the live row;
    // its `PUT` is refused.
    await logOut(page);
    await logInAs(page, contributor.account);
    const approvedUpdate = rows.filter({ has: page.getByText('Update', { exact: true }) });
    await expect(approvedUpdate.getByText('Status: Approved', { exact: true })).toBeVisible();
    await expect(approvedUpdate.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      publicPath,
    );
    await expect(
      approvedUpdate.getByRole('link', { name: 'Suggest an update', exact: true }),
    ).toHaveAttribute('href', `/contribute/suggest-update/${slug}`);
    await expect(page.getByRole('link', { name: 'Suggest an update' })).toHaveCount(1);
    const refused = await putSafeOperation(contributor, updateId, LIVE_SAFE_OPERATION);
    expect(refused.status).toBe(409);
    expect(JSON.parse(refused.body)).toMatchObject({ code: 'ALREADY_REVIEWED' });
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  } finally {
    await anonymous.close();
    await contributor.dispose();
  }
});

test('S05.2 AC8 an approved update that renames the page keeps its address; the new name\'s address is "Page not found"', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const renamed = `${name} R-300`;
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const { slug } = await publishedPage(contributor, name);
    const update = await contributor.suggestUpdate(slug, renamed);
    expect(await approveThroughApi(update.id)).toBe(slug);

    const visitor = await anonymous.newPage();
    await visitor.goto(`/instruments/${slug}`);
    await expect(
      visitor.getByRole('heading', { name: renamed, level: 1, exact: true }),
    ).toBeVisible();
    await visitor.goto(`/instruments/${expectedSlug(renamed)}`);
    await expect(visitor.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();

    await logInAs(page, contributor.account);
    const liveRow = mySubmissionRows(page, renamed);
    await expect(liveRow).toHaveCount(1);
    await expect(liveRow.getByRole('link', { name: renamed, exact: true })).toHaveAttribute(
      'href',
      `/instruments/${slug}`,
    );
    await expect(
      liveRow.getByRole('link', { name: 'Suggest an update', exact: true }),
    ).toHaveAttribute('href', `/contribute/suggest-update/${slug}`);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  } finally {
    await anonymous.close();
    await contributor.dispose();
  }
});

/**
 * AC5: the author has the edit form of the pending submission open, the admin rejects it through
 * the API, the author saves without reloading; it is pending again with the change, and the
 * admin's preview shows it.
 */
async function saveAfterRejection(
  browser: Browser,
  page: Page,
  contributor: ApiContributor,
  submissionId: string,
  name: string,
  previewHeading: string,
) {
  await logInAs(page, contributor.account);
  await page.goto(`/contribute/submissions/${submissionId}`);
  await expect(page.getByRole('heading', { name: 'Edit safety page', level: 1 })).toBeVisible();
  const safeOperation = page.getByLabel('Safe operation', { exact: true });
  await expect(safeOperation).toHaveValue(LIVE_SAFE_OPERATION);

  await rejectThroughApi(submissionId, NOTE);

  await safeOperation.fill(FIXED_SAFE_OPERATION);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL('/contribute');
  await expect(page.getByRole('status').filter({ hasText: 'were saved' })).toHaveText(
    `Your changes to ${name} were saved. It is still waiting for review.`,
  );
  const rows = mySubmissionRows(page, name);
  const pendingRow = rows.filter({ hasText: 'Status: Pending' });
  await expect(pendingRow).toHaveCount(1);
  await expect(pendingRow.getByRole('link', { name, exact: true })).toHaveAttribute(
    'href',
    `/contribute/submissions/${submissionId}`,
  );
  await expect(rows.filter({ hasText: 'Status: Rejected' })).toHaveCount(0);
  await expect(rows.getByText(/Admin's note/)).toHaveCount(0);

  const adminContext = await freshContext(browser, page);
  try {
    const admin = await adminContext.newPage();
    await logInAsAdmin(admin);
    await openReviewQueue(admin);
    await expect(reviewRow(admin, name)).toHaveCount(1);
    await reviewRow(admin, name).getByRole('link', { name, exact: true }).click();
    await expect(admin).toHaveURL(`/admin/review/${submissionId}`);
    await expect(admin.getByRole('heading', { name: previewHeading, level: 1 })).toBeVisible();
    await expect(admin.getByText(FIXED_SAFE_OPERATION, { exact: true })).toBeVisible();
    await expect(admin.getByText(LIVE_SAFE_OPERATION, { exact: true })).toHaveCount(0);
    await expect(admin.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    expect(await hasNoHorizontalScroll(admin)).toBe(true);
  } finally {
    await adminContext.close();
  }
}

test('S05.2 AC5 the author saves the open edit form of their update after an admin rejected it → pending again with the change, no note, and the admin sees the change', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  try {
    const { slug } = await publishedPage(contributor, name);
    const update = await contributor.suggestUpdate(slug, name);
    await saveAfterRejection(browser, page, contributor, update.id, name, 'Review an update');
  } finally {
    await contributor.dispose();
  }
});

test('S05.2 AC5 the author saves the open edit form of their new page after an admin rejected it → pending again with the change, no note, and the admin sees the change', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  try {
    const submission = await contributor.submit(name);
    await saveAfterRejection(browser, page, contributor, submission.id, name, 'Review a new page');
  } finally {
    await contributor.dispose();
  }
});

test('S05.2 AC10 after "This page changed since you opened it", an offline "Reload the page" hides the old preview and the decision → "Try again" online shows the changed page → "Approve" publishes it', async ({
  browser,
  context,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const { slug } = await publishedPage(contributor, name);
    const update = await contributor.suggestUpdate(slug, name, {
      safeOperation: UPDATE_SAFE_OPERATION,
    });

    await logInAsAdmin(page);
    await openReviewQueue(page);
    const updateId = await openUpdatePreview(page, name);
    const updateSection = page.getByRole('region', { name: 'Update' });
    await expect(updateSection.getByText(UPDATE_SAFE_OPERATION, { exact: true })).toBeVisible();

    // The author changes the update while the admin has the preview open.
    const changed = await putSafeOperation(contributor, update.id, FIXED_SAFE_OPERATION);
    expect(changed.status, changed.body).toBe(200);

    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    const refusal = page.getByRole('alert').filter({ hasText: CHANGED_MESSAGE });
    await expect(refusal).toBeVisible();
    const reload = refusal.getByRole('button', { name: 'Reload the page' });
    await expect(reload).toBeVisible();

    // Offline: the reload fails, and the old preview and the decision buttons are gone.
    await context.setOffline(true);
    await reload.click();
    const failed = page.getByRole('alert').filter({ hasText: RELOAD_FAILED_MESSAGE });
    await expect(failed).toBeVisible();
    const tryAgain = failed.getByRole('button', { name: 'Try again' });
    await expect(tryAgain).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Reject', exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Update' })).toHaveCount(0);
    await expect(page.getByText(UPDATE_SAFE_OPERATION)).toHaveCount(0);
    await expect(page.getByText(/^Submitted by /)).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // Online again: "Try again" shows "Loading…", then the changed page with its new version.
    await context.setOffline(false);
    let releaseReload: () => void = () => undefined;
    const reloadHeld = new Promise<void>((resolve) => {
      releaseReload = resolve;
    });
    await page.route(`**/api/admin/submissions/${updateId}`, async (route) => {
      await reloadHeld;
      await route.continue();
    });
    await tryAgain.click();
    await expect(page.getByRole('status').filter({ hasText: 'Loading…' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
    releaseReload();
    await expect(updateSection.getByText(FIXED_SAFE_OPERATION, { exact: true })).toBeVisible();
    await page.unroute(`**/api/admin/submissions/${updateId}`);
    await expect(page.getByRole('alert')).toHaveCount(0);

    const publicPath = await approveFromPreview(page, name);
    expect(publicPath).toBe(`/instruments/${slug}`);
    const visitor = await anonymous.newPage();
    await visitor.goto(publicPath);
    await expect(visitor.getByText(FIXED_SAFE_OPERATION, { exact: true })).toBeVisible();
  } finally {
    await anonymous.close();
    await contributor.dispose();
  }
});
