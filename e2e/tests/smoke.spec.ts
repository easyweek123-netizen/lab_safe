/**
 * Smoke tests of the one-origin test server (S01.3 AC6–AC9). Every test runs in the `desktop`
 * (1280 × 800) and `mobile` (375 × 812) projects against a freshly prepared `labsafe_test`.
 */
import { expect, test } from '@playwright/test';
import { hasNoHorizontalScroll } from '../helpers/accounts';
import { openSearch, searchBox } from '../helpers/search';

test('TC-6.1 home shows the header, the heading and the labelled search box', async ({ page }) => {
  await openSearch(page);

  await expect(page.getByRole('banner').getByRole('link', { name: 'LabSafe' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
  await expect(searchBox(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
});

test('TC-7.1 home has no horizontal scroll', async ({ page }) => {
  await openSearch(page);
  await expect(searchBox(page)).toBeVisible();
  await expect(page.getByRole('status')).toBeVisible();

  expect(await hasNoHorizontalScroll(page)).toBe(true);
});

test('TC-7.2 not-found page has no horizontal scroll', async ({ page }) => {
  await page.goto('/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();

  expect(await hasNoHorizontalScroll(page)).toBe(true);
});

test('TC-8.1 an unknown address shows "Page not found" and its link leads home', async ({
  page,
}) => {
  // Entered directly: the server must answer with the web app, and the client router shows the page.
  await page.goto('/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Go to the home page' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
  await expect(searchBox(page)).toBeVisible();
});

test('TC-9.1 the document language is English and the title is "LabSafe"', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('LabSafe');
});
