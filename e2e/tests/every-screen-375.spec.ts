/**
 * S06.5 AC7: every screen of the app at 375 px has no sideways scroll. Builds a pending page, a
 * rejected page, a published page with a pending update, and a deletion request through the API,
 * then visits each screen listed in the story, and `/assistant` with an answer shown (S07.1 AC13).
 * Runs only in the `mobile` project.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  hasNoHorizontalScroll,
  logIn,
  logInAsAdmin,
  openAccounts,
  openSignUps,
  signUpPending,
  type Account,
} from '../helpers/accounts';
import {
  RHINE_NAME,
  RHINE_QUESTION,
  askQuestion,
  openAssistantFromHeader,
  sourceLink,
} from '../helpers/assistant';
import {
  apiContributor,
  approveThroughApi,
  expectOk,
  openReviewQueue,
  uniquePageName,
} from '../helpers/review';
import {
  filtersButton,
  openFilters,
  openSearch,
  rejectThroughApi,
  resultRow,
  searchFor,
  setFilterCheckbox,
} from '../helpers/search';

/** Asserts no sideways scroll, naming the screen on failure. */
async function assertNoSidewaysScroll(page: Page, screen: string) {
  expect(await hasNoHorizontalScroll(page), screen).toBe(true);
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

async function logOut(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Log in' })).toBeVisible();
}

test('S06.5 AC7 every screen at 375 px has no sideways scroll', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'AC7 runs only in the mobile project (375 px)');

  const pendingName = uniquePageName(testInfo);
  const rejectedName = uniquePageName(testInfo);
  const liveName = uniquePageName(testInfo);
  const updateName = uniquePageName(testInfo);
  const deletionName = uniquePageName(testInfo);

  const contributor = await apiContributor(testInfo);
  let pendingId: string;
  let rejectedId: string;
  let liveSlug: string;
  let updateId: string;
  let deletionRequestId: string;

  try {
    const pending = await contributor.submit(pendingName);
    pendingId = pending.id;

    const rejected = await contributor.submit(rejectedName);
    rejectedId = rejected.id;
    await rejectThroughApi(rejectedId, 'Please add the model number.');

    const live = await contributor.submit(liveName);
    liveSlug = await approveThroughApi(live.id);

    const updateLive = await contributor.submit(updateName);
    const updateSlug = await approveThroughApi(updateLive.id);
    const update = await contributor.suggestUpdate(updateSlug, updateName, {
      category: 'PRESSURE_VACUUM',
    });
    updateId = update.id;

    const deletion = await contributor.submit(deletionName);
    const deletionSlug = await approveThroughApi(deletion.id);
    const requested = await contributor.api.post(
      `/api/instruments/${deletionSlug}/deletion-request`,
      { data: {} },
    );
    await expectOk(requested, 'Requesting deletion');
    const body = (await requested.json()) as { id: string };
    deletionRequestId = body.id;
    // —— Signed out ——
    await openSearch(page);
    await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out / filters closed');

    await openFilters(page);
    await setFilterCheckbox(page, 'Category', 'Heating & thermal', true);
    await expect(
      page.getByRole('group', { name: 'Lab room' }).getByRole('checkbox').first(),
    ).toBeVisible();
    await page.getByRole('group', { name: 'Lab room' }).getByRole('checkbox').first().click();
    await expect(page.getByRole('status').or(page.getByRole('alert'))).not.toHaveText('Searching…');
    await setFilterCheckbox(page, 'Hazard type', 'Electrical', true);
    await setFilterCheckbox(page, 'Protective equipment', 'Safety glasses', true);
    await setFilterCheckbox(page, 'Hazard level', 'Low', true);
    await expect(filtersButton(page)).toHaveText('Filters (5)');
    await assertNoSidewaysScroll(page, 'signed out / filters open with every group ticked');

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: 'Sign up', level: 1 })).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out /signup');

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Log in', level: 1 })).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out /login');

    await page.goto(`/instruments/${liveSlug}`);
    await expect(
      page.getByRole('heading', { name: liveName, level: 1, exact: true }),
    ).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out safety page');

    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out Page not found');

    // S07.1 AC13: the assistant with an answer shown.
    await openAssistantFromHeader(page);
    await assertNoSidewaysScroll(page, 'signed out /assistant');
    await askQuestion(page, RHINE_QUESTION);
    await expect(sourceLink(page, RHINE_NAME)).toBeVisible();
    await assertNoSidewaysScroll(page, 'signed out /assistant with an answer');

    // —— Pending account notice ——
    await signUpPending(page, testInfo);
    await assertNoSidewaysScroll(page, 'pending account /contribute notice');
    await logOut(page);

    // —— Approved contributor ——
    await logInAs(page, contributor.account);

    await expect(page.getByRole('heading', { name: 'Contributor area', level: 1 })).toBeVisible();
    await assertNoSidewaysScroll(page, 'contributor /contribute');

    await page.goto('/contribute/new');
    await expect(page.getByRole('heading', { name: 'New safety page', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeVisible();
    await assertNoSidewaysScroll(page, 'contributor new-page form');

    await page.goto(`/contribute/submissions/${pendingId}`);
    await expect(page.getByRole('heading', { name: 'Edit safety page', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await assertNoSidewaysScroll(page, 'contributor edit form');

    await page.goto(`/contribute/submissions/${rejectedId}`);
    await expect(page.getByRole('heading', { name: 'Fix safety page', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resubmit for review' })).toBeVisible();
    await assertNoSidewaysScroll(page, 'contributor fix form');

    await page.goto(`/contribute/suggest-update/${liveSlug}`);
    await expect(page.getByRole('heading', { name: 'Suggest an update', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeVisible();
    await assertNoSidewaysScroll(page, 'contributor suggest-update form');

    await logOut(page);

    // —— Admin ——
    await logInAsAdmin(page);

    await openSignUps(page);
    await assertNoSidewaysScroll(page, 'admin sign-ups');

    await openAccounts(page);
    await assertNoSidewaysScroll(page, 'admin accounts');

    await openReviewQueue(page);
    await assertNoSidewaysScroll(page, 'admin pages to review');

    await page.goto(`/admin/review/${pendingId}`);
    await expect(page.getByRole('heading', { name: 'Review a new page', level: 1 })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: pendingName, level: 2, exact: true }),
    ).toBeVisible();
    await assertNoSidewaysScroll(page, 'admin preview of a new page');

    await page.goto(`/admin/review/${updateId}`);
    await expect(page.getByRole('heading', { name: 'Review an update', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Show the live version' }).click();
    await expect(page.getByRole('region', { name: 'Live version' })).toBeVisible();
    await assertNoSidewaysScroll(page, 'admin update preview with live version shown');

    await page.goto(`/admin/deletion-requests/${deletionRequestId}`);
    await expect(
      page.getByRole('heading', { name: 'Review a deletion request', level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: deletionName, level: 2, exact: true }),
    ).toBeVisible();
    await assertNoSidewaysScroll(page, 'admin deletion request');

    await openSearch(page);
    await searchFor(page, deletionName);
    await expect(resultRow(page, deletionName)).toBeVisible();
    await resultRow(page, deletionName)
      .getByRole('button', { name: 'Delete page', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: `Delete ${deletionName}?`, level: 3 }),
    ).toBeVisible();
    await assertNoSidewaysScroll(page, 'admin / with Delete page open');
  } finally {
    await contributor.dispose();
  }
});
