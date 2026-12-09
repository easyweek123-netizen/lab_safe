/**
 * The S05.1 journey in the browser (AC11): a contributor's page is published through the API; the
 * author opens "Suggest an update" from "My submissions", the form holds the live text and photo,
 * they change the Safe operation text and the photo and submit; "My submissions" shows the update
 * as "Update", "Pending"; an anonymous visitor in a fresh browser still sees the old text, the old
 * photo and the old "Last approved" line, and the new photo's address is "not found" (AC8); "Suggest
 * an update" again opens the pending update. Runs in the `desktop` (1280 × 800) and `mobile`
 * (375 × 812) projects with fresh accounts and page names per test.
 */
import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { hasNoHorizontalScroll, logIn, type Account } from '../helpers/accounts';
import {
  apiContributor,
  approveThroughApi,
  expectPhotoLoaded,
  uniquePageName,
} from '../helpers/review';
import { INSTRUMENT_JPEG } from '../helpers/safety-page';

const LIVE_SAFE_OPERATION = 'Start the rotation before the vacuum.';
const NEW_SAFE_OPERATION =
  'Start the rotation before the vacuum. Lower the flask into the bath only after that.';

/** A fresh browser context (no cookies) at the width of `page`, so its checks run at it too. */
function anonymousContext(browser: Browser, page: Page) {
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

/** The id of the photo an `img` shows, from the end of its address. */
async function shownPhotoId(page: Page, alt: string): Promise<string> {
  const src = await page.getByRole('img', { name: alt, exact: true }).getAttribute('src');
  const id = src?.split('/').pop();
  if (!id) {
    throw new Error(`The photo "${alt}" has no id in its address: ${String(src)}`);
  }
  return id;
}

/** The public page of `name` as an anonymous visitor sees it: its "Last approved" line. */
async function lastApprovedLine(visitor: Page, name: string): Promise<string> {
  await expect(visitor.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
  const line = visitor.getByText(/^Last approved /);
  await expect(line).toBeVisible();
  return line.innerText();
}

test('S05.1 AC11 AC8 the author opens "Suggest an update" → the form holds the live text and photo → changes the Safe operation text and photo → "Update", "Pending" → an anonymous visitor sees the old text and old photo, and the new photo is "not found" → "Suggest an update" again opens the pending update', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);

  // A contributor's page, published through the API.
  const contributor = await apiContributor(testInfo);
  let submission;
  try {
    submission = await contributor.submit(name);
  } finally {
    await contributor.dispose();
  }
  const slug = await approveThroughApi(submission.id);
  const publicPath = `/instruments/${slug}`;
  const livePhotoId = submission.photoId;

  // What an anonymous visitor sees before the update.
  const anonymous = await anonymousContext(browser, page);
  try {
    const before = await anonymous.request.get(`/api/instruments/${slug}`);
    expect(before.status()).toBe(200);
    const bodyBefore = await before.text();
    const visitor = await anonymous.newPage();
    await visitor.goto(publicPath);
    const lastApprovedBefore = await lastApprovedLine(visitor, name);

    // AC1: the author's live row has "Suggest an update" to the suggest page.
    await logInAs(page, contributor.account);
    const rows = mySubmissionRows(page, name);
    await expect(rows).toHaveCount(1);
    const liveRow = rows.filter({ hasText: 'Status: Approved' });
    const suggest = liveRow.getByRole('link', { name: 'Suggest an update', exact: true });
    await expect(suggest).toHaveAttribute('href', `/contribute/suggest-update/${slug}`);
    await expect(liveRow.getByText('Update', { exact: true })).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC2: the form filled in with the live version and its photo.
    await suggest.click();
    await expect(page).toHaveURL(`/contribute/suggest-update/${slug}`);
    await expect(page.getByRole('heading', { name: 'Suggest an update', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name);
    await expect(page.getByLabel('Safe operation', { exact: true })).toHaveValue(
      LIVE_SAFE_OPERATION,
    );
    await expectPhotoLoaded(page.getByRole('img', { name: 'Photo of the instrument' }));
    expect(await shownPhotoId(page, 'Photo of the instrument')).toBe(livePhotoId);
    const submit = page.getByRole('button', { name: 'Submit for review' });
    await expect(submit).toBeVisible();
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC3: a new photo through "Change photo" and a new Safe operation text, then submit.
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Change photo' }).click();
    await (
      await chooser
    ).setFiles({
      name: 'instrument-new.jpg',
      mimeType: 'image/jpeg',
      buffer: await readFile(INSTRUMENT_JPEG),
    });
    await expect(page.getByRole('img', { name: 'Photo of the instrument' })).not.toHaveAttribute(
      'src',
      new RegExp(`/api/photos/${livePhotoId}$`),
    );
    const newPhotoId = await shownPhotoId(page, 'Photo of the instrument');
    expect(newPhotoId).not.toBe(livePhotoId);
    await page.getByLabel('Safe operation', { exact: true }).fill(NEW_SAFE_OPERATION);
    await submit.click();
    await expect(page).toHaveURL('/contribute');
    await expect(page.getByRole('status').filter({ hasText: 'Your update of' })).toHaveText(
      `Your update of ${name} was submitted and is waiting for review.`,
    );

    // "My submissions": the update row is marked "Update", "Pending" and links to its edit form;
    // the live row's "Suggest an update" now leads there too (AC5).
    await expect(rows).toHaveCount(2);
    const updateRow = rows.filter({ hasText: 'Status: Pending' });
    await expect(updateRow).toHaveCount(1);
    await expect(updateRow.getByText('Update', { exact: true })).toBeVisible();
    const updateHref = await updateRow
      .getByRole('link', { name, exact: true })
      .getAttribute('href');
    expect(updateHref).toMatch(/^\/contribute\/submissions\/[0-9a-f-]{36}$/);
    await expect(updateRow.getByRole('link', { name: 'Suggest an update' })).toHaveCount(0);
    await expect(liveRow.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      publicPath,
    );
    await expect(
      liveRow.getByRole('link', { name: 'Suggest an update', exact: true }),
    ).toHaveAttribute('href', updateHref ?? '');
    expect(await hasNoHorizontalScroll(page)).toBe(true);

    // AC8: the anonymous visitor still sees the old text, the old photo and the old "Last
    // approved" line; the API body is the same; the new photo is "not found".
    await visitor.goto(publicPath);
    expect(await lastApprovedLine(visitor, name)).toBe(lastApprovedBefore);
    await expect(visitor.getByText(LIVE_SAFE_OPERATION, { exact: true })).toBeVisible();
    await expect(visitor.getByText(NEW_SAFE_OPERATION)).toHaveCount(0);
    const publicPhoto = visitor.getByRole('img', { name: `Photo of ${name}`, exact: true });
    await expectPhotoLoaded(publicPhoto);
    expect(await shownPhotoId(visitor, `Photo of ${name}`)).toBe(livePhotoId);
    expect(await hasNoHorizontalScroll(visitor)).toBe(true);
    const after = await anonymous.request.get(`/api/instruments/${slug}`);
    expect(after.status()).toBe(200);
    expect(await after.text()).toBe(bodyBefore);
    expect((await anonymous.request.get(`/api/photos/${newPhotoId}`)).status()).toBe(404);

    // AC5: "Suggest an update" again opens the pending update's edit form with the new text.
    await liveRow.getByRole('link', { name: 'Suggest an update', exact: true }).click();
    await expect(page).toHaveURL(updateHref ?? '');
    await expect(page.getByRole('heading', { name: 'Edit safety page', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Safe operation', { exact: true })).toHaveValue(
      NEW_SAFE_OPERATION,
    );
    expect(await shownPhotoId(page, 'Photo of the instrument')).toBe(newPhotoId);
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();

    // AC5: the suggest page opened directly shows the open update instead of a new form.
    await page.goto(`/contribute/suggest-update/${slug}`);
    await expect(page.getByText('This page already has an update in progress.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open your update' })).toHaveAttribute(
      'href',
      updateHref ?? '',
    );
    await expect(page.getByRole('button', { name: 'Submit for review' })).toHaveCount(0);
    expect(await hasNoHorizontalScroll(page)).toBe(true);
  } finally {
    await anonymous.close();
  }
});

test('S05.1 AC8 an update suggested through the API leaves the public page, its API body and its photo as they were; the new photo is "not found" to an anonymous visitor and opens for its author', async ({
  browser,
  page,
}, testInfo) => {
  const name = uniquePageName(testInfo);
  const contributor = await apiContributor(testInfo);
  try {
    const submission = await contributor.submit(name);
    const slug = await approveThroughApi(submission.id);

    const anonymous = await anonymousContext(browser, page);
    try {
      const bodyBefore = await (await anonymous.request.get(`/api/instruments/${slug}`)).text();
      const visitor = await anonymous.newPage();
      await visitor.goto(`/instruments/${slug}`);
      const lastApprovedBefore = await lastApprovedLine(visitor, name);

      const update = await contributor.suggestUpdate(slug, name, {
        safeOperation: NEW_SAFE_OPERATION,
      });

      await visitor.reload();
      expect(await lastApprovedLine(visitor, name)).toBe(lastApprovedBefore);
      await expect(visitor.getByText(LIVE_SAFE_OPERATION, { exact: true })).toBeVisible();
      await expect(visitor.getByText(NEW_SAFE_OPERATION)).toHaveCount(0);
      await expectPhotoLoaded(visitor.getByRole('img', { name: `Photo of ${name}`, exact: true }));
      expect(await shownPhotoId(visitor, `Photo of ${name}`)).toBe(submission.photoId);

      const after = await anonymous.request.get(`/api/instruments/${slug}`);
      expect(await after.text()).toBe(bodyBefore);
      expect((await anonymous.request.get(`/api/photos/${update.photoId}`)).status()).toBe(404);
      expect((await contributor.api.get(`/api/photos/${update.photoId}`)).status()).toBe(200);
    } finally {
      await anonymous.close();
    }
  } finally {
    await contributor.dispose();
  }
});
