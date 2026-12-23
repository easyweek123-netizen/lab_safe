/**
 * The S06.1 search journey in the browser (AC13): a unique published page is found by a word of its
 * name, its manufacturer and its model; a pending update's new name finds nothing and the row shows
 * the live name and a loaded photo (anonymous visitor and author); a deleted page is not found;
 * Back restores the search; offline shows the alert and "Retry" back online shows the results;
 * nothing scrolls sideways. Also AC1 (three published pages and unpublished ones, 375 px first
 * screen), AC6 (Back and the header link), AC7 and AC10 (R1). Runs in the `desktop` (1280 × 800)
 * and `mobile` (375 × 812) projects with unique page names per test.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { hasNoHorizontalScroll, logIn, type Account } from '../helpers/accounts';
import {
  apiContributor,
  approveThroughApi,
  expectedSlug,
  expectPhotoLoaded,
} from '../helpers/review';
import {
  deletePublishedPage,
  openSearch,
  rejectThroughApi,
  resultRow,
  searchBox,
  searchFor,
  uniqueSearchToken,
} from '../helpers/search';

/** A fresh browser context (no cookies) at the width of `page`. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/** True when `locator` is fully inside the window (AC1 first screen at 375 px). */
async function isFullyInViewport(page: Page, locator: ReturnType<Page['getByRole']>) {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= window.innerHeight &&
      rect.right <= window.innerWidth
    );
  });
}

test('S06.1 AC1 three published pages list with name link, photo, lab room and hazard level; pending and rejected are absent; at 375 px the box and first row fit', async ({
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const published = [`Alpha ${token}`, `Beta ${token}`, `Gamma ${token}`];
  const pendingName = `Pending ${token}`;
  const rejectedName = `Rejected ${token}`;

  const contributor = await apiContributor(testInfo);
  try {
    for (const name of published) {
      const submitted = await contributor.submit(name);
      await approveThroughApi(submitted.id);
    }
    await contributor.submit(pendingName);
    const rejected = await contributor.submit(rejectedName);
    await rejectThroughApi(rejected.id, 'Please add the model.');
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await expect(searchBox(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();

  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');

  const list = page.getByRole('list', { name: 'Search results' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  const names = await list.getByRole('heading', { level: 2 }).allTextContents();
  expect(names).toEqual(published);

  for (const name of published) {
    const row = resultRow(page, name);
    await expect(row.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      `/instruments/${expectedSlug(name)}`,
    );
    await expectPhotoLoaded(row.getByRole('img', { name: `Photo of ${name}` }));
    await expect(row.getByText(/^Lab room: /)).toBeVisible();
    await expect(row.getByText('Hazard level: Medium')).toBeVisible();
  }

  await expect(resultRow(page, pendingName)).toHaveCount(0);
  await expect(resultRow(page, rejectedName)).toHaveCount(0);

  await searchFor(page, pendingName);
  await expect(page.getByRole('status')).toHaveText('No safety pages match your search.');
  await searchFor(page, rejectedName);
  await expect(page.getByRole('status')).toHaveText('No safety pages match your search.');

  if (testInfo.project.name === 'mobile') {
    await searchFor(page, token);
    await expect(page.getByRole('status')).toHaveText('3 safety pages');
    expect(await isFullyInViewport(page, searchBox(page))).toBe(true);
    expect(await isFullyInViewport(page, list.getByRole('listitem').first())).toBe(true);
  }
  expect(await hasNoHorizontalScroll(page)).toBe(true);
});

test('S06.1 AC6 Back restores the search text and results; the LabSafe header link clears the box', async ({
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const name = `Back ${token}`;
  const contributor = await apiContributor(testInfo);
  try {
    const submitted = await contributor.submit(name);
    await approveThroughApi(submitted.id);
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();
  await expect(searchBox(page)).toHaveValue(token);

  await resultRow(page, name).getByRole('link', { name, exact: true }).click();
  await expect(page).toHaveURL(`/instruments/${expectedSlug(name)}`);
  await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(
    (url) => url.pathname === '/' && url.searchParams.get('q') === token,
  );
  await expect(searchBox(page)).toHaveValue(token);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();
  await expect(page.getByRole('status')).not.toHaveText('Searching…');

  await page.getByRole('banner').getByRole('link', { name: 'LabSafe' }).click();
  await expect(page).toHaveURL('/');
  await expect(searchBox(page)).toHaveValue('');
  await expect(page.getByRole('status')).not.toHaveText('No safety pages match your search.');
  expect(await hasNoHorizontalScroll(page)).toBe(true);
});

test('S06.1 AC7 a pending update is not searchable; the row shows the live name and photo for an anonymous visitor and the author', async ({
  browser,
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const liveName = `Live ${token}`;
  const updateName = `Vacuum concentrator ${token}`;
  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const live = await contributor.submit(liveName, {
      manufacturer: 'Büchi',
      model: 'R-300',
    });
    const slug = await approveThroughApi(live.id);
    const updateManufacturer = `Heidolph-${token}`;
    const update = await contributor.suggestUpdate(slug, updateName, {
      manufacturer: updateManufacturer,
      model: null,
    });

    async function expectLiveOnly(visitor: Page) {
      await openSearch(visitor);
      await searchFor(visitor, updateName);
      await expect(visitor.getByRole('status')).toHaveText('No safety pages match your search.');
      await expect(resultRow(visitor, updateName)).toHaveCount(0);

      await searchFor(visitor, updateManufacturer);
      await expect(visitor.getByRole('status')).toHaveText('No safety pages match your search.');

      await searchFor(visitor, token);
      await expect(visitor.getByRole('status')).toHaveText('1 safety page');
      const row = resultRow(visitor, liveName);
      await expect(row).toBeVisible();
      await expect(resultRow(visitor, updateName)).toHaveCount(0);
      const photo = row.getByRole('img', { name: `Photo of ${liveName}` });
      await expectPhotoLoaded(photo);
      await expect(photo).toHaveAttribute('src', `/api/photos/${live.photoId}`);
      expect(live.photoId).not.toBe(update.photoId);
      expect(await hasNoHorizontalScroll(visitor)).toBe(true);
    }

    const visitor = await anonymous.newPage();
    await expectLiveOnly(visitor);

    await logInAs(page, contributor.account);
    await expectLiveOnly(page);
  } finally {
    await contributor.dispose();
    await anonymous.close();
  }
});

test('S06.1 AC10 a deleted page is not found', async ({ page }, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const name = `Delete ${token}`;
  const contributor = await apiContributor(testInfo);
  let slug: string;
  try {
    const submitted = await contributor.submit(name);
    slug = await approveThroughApi(submitted.id);
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await searchFor(page, token);
  await expect(resultRow(page, name)).toBeVisible();

  await deletePublishedPage(slug);

  // Reload so the previous search's cache is gone (E03-D7 would keep the deleted row otherwise).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('No safety pages match your search.');
  await expect(resultRow(page, name)).toHaveCount(0);

  await searchFor(page, '');
  await expect(resultRow(page, name)).toHaveCount(0);
  expect(await hasNoHorizontalScroll(page)).toBe(true);
});

test('S06.1 AC13 finds a page by name, manufacturer and model; offline shows the alert and Retry restores results', async ({
  context,
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const name = `Journey ${token}`;
  const manufacturer = `Mfr-${token}`;
  const model = `Model-${token}`;
  const contributor = await apiContributor(testInfo);
  try {
    const submitted = await contributor.submit(name, { manufacturer, model });
    await approveThroughApi(submitted.id);
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);

  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();

  await searchFor(page, manufacturer);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();

  await searchFor(page, model);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();
  expect(await hasNoHorizontalScroll(page)).toBe(true);

  await resultRow(page, name).getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
  await page.goBack();
  await expect(searchBox(page)).toHaveValue(model);
  await expect(resultRow(page, name)).toBeVisible();

  // The full name was not searched yet, so offline fails with no cache (E03-D7 would keep a
  // prior hit for `token` / manufacturer / model).
  await context.setOffline(true);
  await searchFor(page, name);
  await expect(page.getByRole('alert')).toHaveText("Couldn't load, try again.");
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
  await expect(searchBox(page)).toHaveValue(name);
  await expect(page.getByRole('list', { name: 'Search results' })).toHaveCount(0);

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, name)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await hasNoHorizontalScroll(page)).toBe(true);
});
