/**
 * The S07.3 "try again later" journey in the browser (AC7), on the stand-in model: a question with
 * `[[fake:provider-error]]` makes the model fail, the screen shows the busy `alert` with no answer
 * and no note, and afterwards a search on `/` lists the seeded "Hot plate stirrer Rhine" page and
 * that safety page opens. The real hourly limit is not driven here, because the count is shared
 * by every spec of the run (AC1 in the browser is checked by hand). Nothing scrolls sideways. Runs
 * in the `desktop` (1280 × 800) and `mobile` (375 × 812) projects; one question per project.
 */
import { expect, test } from '@playwright/test';
import { hasNoHorizontalScroll } from '../helpers/accounts';
import {
  CHECK_THE_PAGE_NOTE,
  LOADING_TEXT,
  RHINE_NAME,
  askButton,
  openAssistantFromHeader,
  questionBox,
  replyRegion,
} from '../helpers/assistant';
import { expectPhotoLoaded } from '../helpers/review';
import { openSearch, resultRow, searchFor } from '../helpers/search';

const BUSY = 'The assistant is busy. Try again later.';
const FAILING_QUESTION =
  'Which gloves do I need for the Hot plate stirrer? [[fake:provider-error]]';

test('S07.3 AC7 a model failure shows "try again later", then search lists pages and a safety page opens', async ({
  page,
}) => {
  await openSearch(page);
  await openAssistantFromHeader(page);

  const box = questionBox(page);
  await box.click();
  await box.pressSequentially(FAILING_QUESTION);
  await expect(box).toHaveValue(FAILING_QUESTION);
  await askButton(page).click();

  await expect(page.getByRole('alert')).toHaveText(BUSY);
  await expect(replyRegion(page)).not.toContainText(LOADING_TEXT);
  await expect(replyRegion(page)).toHaveText('');
  await expect(page.getByRole('heading', { name: 'Answer' })).toHaveCount(0);
  await expect(page.getByText(CHECK_THE_PAGE_NOTE)).toHaveCount(0);
  await expect(box).toHaveValue(FAILING_QUESTION);
  expect(await hasNoHorizontalScroll(page), '/assistant with the busy alert').toBe(true);

  await page.getByRole('banner').getByRole('link', { name: 'LabSafe', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'LabSafe', level: 1 })).toBeVisible();
  await searchFor(page, RHINE_NAME);
  const row = resultRow(page, RHINE_NAME);
  await expect(row).toBeVisible();

  await row.getByRole('link', { name: RHINE_NAME, exact: true }).click();
  await expect(page).toHaveURL(/\/instruments\/[^/]+$/);
  await expect(
    page.getByRole('heading', { name: RHINE_NAME, level: 1, exact: true }),
  ).toBeVisible();
  await expectPhotoLoaded(page.getByRole('img', { name: `Photo of ${RHINE_NAME}` }));
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await hasNoHorizontalScroll(page), '/instruments/<slug>').toBe(true);
});
