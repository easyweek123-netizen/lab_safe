/**
 * The S06.2 filter journey in the browser (AC8): "Filters" starts closed; at 375 px the box and
 * first result fit before opening; ticking categories and a hazard level updates results and the
 * "Filters (n)" count; Back restores the ticked boxes; "Clear all" keeps the text; a pending
 * update's new category finds nothing. Also AC2 (OR within a filter, AND across, address keys)
 * and AC5 (pending update). Runs in `desktop` (1280 × 800) and `mobile` (375 × 812).
 */
import { expect, test, type Page } from '@playwright/test';
import { hasNoHorizontalScroll } from '../helpers/accounts';
import { apiContributor, approveThroughApi, expectedSlug } from '../helpers/review';
import {
  filtersButton,
  openFilters,
  openSearch,
  resultRow,
  searchBox,
  searchFor,
  setFilterCheckbox,
  uniqueSearchToken,
} from '../helpers/search';

/** True when `locator` is fully inside the window (AC8 first screen at 375 px). */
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

/** The address's repeated filter values for `key`, sorted for stable asserts. */
function filterValues(page: Page, key: string): string[] {
  return new URL(page.url()).searchParams.getAll(key).slice().sort();
}

test('S06.2 AC2 ticking two categories then a hazard level updates results at once; Filters (n) counts filters; the address holds repeated keys; Clear all keeps the text', async ({
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const heatingMedium = `Heating medium ${token}`;
  const vacuumMedium = `Vacuum medium ${token}`;
  const heatingHigh = `Heating high ${token}`;

  const contributor = await apiContributor(testInfo);
  try {
    const first = await contributor.submit(heatingMedium, {
      category: 'HEATING_THERMAL',
      hazardLevel: 'MEDIUM',
    });
    await approveThroughApi(first.id);
    const second = await contributor.submit(vacuumMedium, {
      category: 'PRESSURE_VACUUM',
      hazardLevel: 'MEDIUM',
    });
    await approveThroughApi(second.id);
    const third = await contributor.submit(heatingHigh, {
      category: 'HEATING_THERMAL',
      hazardLevel: 'HIGH',
    });
    await approveThroughApi(third.id);
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');

  await openFilters(page);
  await setFilterCheckbox(page, 'Category', 'Heating & thermal', true);
  await expect(page.getByRole('status')).toHaveText('2 safety pages');
  await expect(resultRow(page, heatingMedium)).toBeVisible();
  await expect(resultRow(page, heatingHigh)).toBeVisible();
  await expect(resultRow(page, vacuumMedium)).toHaveCount(0);
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  expect(filterValues(page, 'category')).toEqual(['HEATING_THERMAL']);

  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', true);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(resultRow(page, vacuumMedium)).toBeVisible();
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  expect(filterValues(page, 'category')).toEqual(['HEATING_THERMAL', 'PRESSURE_VACUUM']);

  await setFilterCheckbox(page, 'Hazard level', 'Medium', true);
  await expect(page.getByRole('status')).toHaveText('2 safety pages');
  await expect(resultRow(page, heatingMedium)).toBeVisible();
  await expect(resultRow(page, vacuumMedium)).toBeVisible();
  await expect(resultRow(page, heatingHigh)).toHaveCount(0);
  await expect(filtersButton(page)).toHaveText('Filters (2)');
  expect(filterValues(page, 'hazardLevel')).toEqual(['MEDIUM']);
  expect(filterValues(page, 'category')).toEqual(['HEATING_THERMAL', 'PRESSURE_VACUUM']);
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === token);

  await setFilterCheckbox(page, 'Hazard level', 'Medium', false);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(filtersButton(page)).toHaveText('Filters (1)');

  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await expect(filtersButton(page)).toBeFocused();
  await expect(filtersButton(page)).toHaveText('Filters');
  await expect(searchBox(page)).toHaveValue(token);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  expect(filterValues(page, 'category')).toEqual([]);
  expect(filterValues(page, 'hazardLevel')).toEqual([]);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get('q') === token && !url.search.includes('category='),
  );
});

test("S06.2 AC5 a pending update's new category does not list the page; the live category lists the live row", async ({
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const liveName = `Live category ${token}`;

  const contributor = await apiContributor(testInfo);
  try {
    const live = await contributor.submit(liveName, {
      category: 'HEATING_THERMAL',
      hazardLevel: 'MEDIUM',
    });
    const slug = await approveThroughApi(live.id);
    await contributor.suggestUpdate(slug, liveName, {
      category: 'PRESSURE_VACUUM',
      hazardLevel: 'MEDIUM',
    });
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await searchFor(page, token);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, liveName)).toBeVisible();

  await openFilters(page);
  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', true);
  await expect(page.getByRole('status')).toHaveText('No safety pages match your search.');
  await expect(resultRow(page, liveName)).toHaveCount(0);

  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', false);
  await setFilterCheckbox(page, 'Category', 'Heating & thermal', true);
  await expect(page.getByRole('status')).toHaveText('1 safety page');
  await expect(resultRow(page, liveName)).toBeVisible();
});

test('S06.2 AC8 filter journey: Filters closed on load; tick categories and level; Back restores; Clear all; no sideways scroll', async ({
  page,
}, testInfo) => {
  const token = uniqueSearchToken(testInfo);
  const heatingMedium = `Oven ${token}`;
  const vacuumMedium = `Pump ${token}`;
  const heatingHigh = `Furnace ${token}`;
  const pendingLive = `Pending live ${token}`;

  const contributor = await apiContributor(testInfo);
  try {
    for (const [name, category, hazardLevel] of [
      [heatingMedium, 'HEATING_THERMAL', 'MEDIUM'],
      [vacuumMedium, 'PRESSURE_VACUUM', 'MEDIUM'],
      [heatingHigh, 'HEATING_THERMAL', 'HIGH'],
    ] as const) {
      const submitted = await contributor.submit(name, { category, hazardLevel });
      await approveThroughApi(submitted.id);
    }
    const live = await contributor.submit(pendingLive, {
      category: 'HEATING_THERMAL',
      hazardLevel: 'MEDIUM',
    });
    const slug = await approveThroughApi(live.id);
    await contributor.suggestUpdate(slug, pendingLive, {
      category: 'PRESSURE_VACUUM',
      hazardLevel: 'MEDIUM',
    });
  } finally {
    await contributor.dispose();
  }

  await openSearch(page);
  await expect(filtersButton(page)).toHaveText('Filters');
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'false');

  await searchFor(page, token);
  // Three published pages plus the pending-update live row share the token.
  await expect(page.getByRole('status')).toHaveText('4 safety pages');

  if (testInfo.project.name === 'mobile') {
    expect(await isFullyInViewport(page, searchBox(page))).toBe(true);
    expect(
      await isFullyInViewport(
        page,
        page.getByRole('list', { name: 'Search results' }).getByRole('listitem').first(),
      ),
    ).toBe(true);
  }

  await openFilters(page);
  await setFilterCheckbox(page, 'Category', 'Heating & thermal', true);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(resultRow(page, vacuumMedium)).toHaveCount(0);

  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', true);
  await expect(page.getByRole('status')).toHaveText('4 safety pages');

  await setFilterCheckbox(page, 'Hazard level', 'Medium', true);
  await expect(filtersButton(page)).toHaveText('Filters (2)');
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(resultRow(page, heatingHigh)).toHaveCount(0);

  await setFilterCheckbox(page, 'Hazard level', 'Medium', false);
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await expect(page.getByRole('status')).toHaveText('4 safety pages');

  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', false);
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(resultRow(page, heatingMedium)).toBeVisible();
  await expect(resultRow(page, heatingHigh)).toBeVisible();
  await expect(resultRow(page, pendingLive)).toBeVisible();
  await expect(resultRow(page, vacuumMedium)).toHaveCount(0);

  await resultRow(page, heatingMedium)
    .getByRole('link', { name: heatingMedium, exact: true })
    .click();
  await expect(page).toHaveURL(`/instruments/${expectedSlug(heatingMedium)}`);
  await page.goBack();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === '/' &&
      url.searchParams.get('q') === token &&
      url.searchParams.getAll('category').includes('HEATING_THERMAL') &&
      !url.searchParams.getAll('category').includes('PRESSURE_VACUUM'),
  );
  await expect(searchBox(page)).toHaveValue(token);
  await expect(filtersButton(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(filtersButton(page)).toHaveText('Filters (1)');
  await expect(
    page
      .getByRole('group', { name: 'Category' })
      .getByRole('checkbox', { name: 'Heating & thermal' }),
  ).toBeChecked();
  await expect(page.getByRole('status')).toHaveText('3 safety pages');
  await expect(resultRow(page, heatingMedium)).toBeVisible();

  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await expect(filtersButton(page)).toBeFocused();
  await expect(filtersButton(page)).toHaveText('Filters');
  await expect(searchBox(page)).toHaveValue(token);
  await expect(page.getByRole('status')).toHaveText('4 safety pages');
  // Clear all leaves the panel open; tick the update's new category without closing it.
  await setFilterCheckbox(page, 'Category', 'Pressure & vacuum', true);
  await expect(resultRow(page, pendingLive)).toHaveCount(0);
  await expect(resultRow(page, vacuumMedium)).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('1 safety page');

  expect(await hasNoHorizontalScroll(page)).toBe(true);
});
