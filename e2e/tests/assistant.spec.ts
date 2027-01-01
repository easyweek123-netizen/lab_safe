/**
 * The S07.1 assistant journey in the browser (AC13), on the stand-in model with no key and no
 * network: the header link opens `/assistant` from the search page and from a safety page (AC1);
 * the seeded "Hot plate stirrer Rhine" question gets an answer with its source link, which opens
 * the public page (AC2); a question about words on no page gets "I don't know" (AC3); no cookie
 * and the question never in the address (AC11); the keyboard-only journey with a visible focus and
 * the reply in the live region while the focus stays (AC12). Nothing scrolls sideways. Runs in the
 * `desktop` (1280 × 800) and `mobile` (375 × 812) projects; three questions per project.
 */
import { expect, test, type Page } from '@playwright/test';
import { hasNoHorizontalScroll } from '../helpers/accounts';
import {
  ASSISTANT_HEADING,
  CHECK_THE_PAGE_NOTE,
  PRIVACY_LINE,
  QUESTION_LABEL,
  RHINE_NAME,
  RHINE_QUESTION,
  UNKNOWN_REPLY,
  askButton,
  askQuestion,
  openAssistantFromHeader,
  publishedSlug,
  questionBox,
  questionOnNoPage,
  replyRegion,
  sourceLink,
  waitForReply,
} from '../helpers/assistant';
import { expectFocusVisible, openSearch, tabTo } from '../helpers/search';

/** Asserts the AC1 screen: h1, the labelled box with the privacy line as its description, "Ask". */
async function expectAssistantScreen(page: Page) {
  await expect(page.getByRole('heading', { name: ASSISTANT_HEADING, level: 1 })).toBeVisible();
  const box = questionBox(page);
  await expect(box).toBeVisible();
  await expect(box).toHaveAccessibleName(QUESTION_LABEL);
  await expect(box).toHaveAccessibleDescription(PRIVACY_LINE);
  await expect(page.getByText(PRIVACY_LINE, { exact: true })).toBeVisible();
  await expect(askButton(page)).toBeVisible();
}

test('S07.1 AC1 the header link opens the assistant from the search page and a safety page, with no login and no cookie', async ({
  page,
  context,
  request,
}) => {
  await openSearch(page);
  await openAssistantFromHeader(page);
  await expectAssistantScreen(page);
  expect(await hasNoHorizontalScroll(page), '/assistant').toBe(true);

  const slug = await publishedSlug(request, RHINE_NAME);
  await page.goto(`/instruments/${slug}`);
  await expect(
    page.getByRole('heading', { name: RHINE_NAME, level: 1, exact: true }),
  ).toBeVisible();
  await openAssistantFromHeader(page);
  await expectAssistantScreen(page);

  expect(await context.cookies()).toEqual([]);
});

test('S07.1 AC2 the Rhine question is answered with its source link, which opens the public page; AC11 no cookie and the question is not in the address', async ({
  page,
  context,
  request,
}) => {
  const slug = await publishedSlug(request, RHINE_NAME);
  await openSearch(page);
  await openAssistantFromHeader(page);

  await askQuestion(page, RHINE_QUESTION);

  const region = replyRegion(page);
  await expect(region.getByText(`You asked: ${RHINE_QUESTION}`, { exact: true })).toBeVisible();
  await expect(region.getByRole('heading', { name: 'Answer', level: 2 })).toBeVisible();
  await expect(region).toContainText('Heat-resistant gloves');
  await expect(region.getByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
  await expect(region.getByText(CHECK_THE_PAGE_NOTE, { exact: true })).toBeVisible();
  // The only link of the reply is the source.
  await expect(region.getByRole('link')).toHaveCount(1);
  const link = sourceLink(page, RHINE_NAME);
  await expect(link).toHaveAttribute('href', `/instruments/${slug}`);
  expect(await hasNoHorizontalScroll(page), '/assistant with an answer').toBe(true);

  // AC11: the question never reaches the address, and no cookie is set.
  expect(new URL(page.url()).pathname).toBe('/assistant');
  expect(new URL(page.url()).search).toBe('');
  expect(page.url()).not.toContain('gloves');
  expect(await context.cookies()).toEqual([]);

  await link.click();
  await expect(page).toHaveURL(`/instruments/${slug}`);
  await expect(
    page.getByRole('heading', { name: RHINE_NAME, level: 1, exact: true }),
  ).toBeVisible();
  expect(await context.cookies()).toEqual([]);
});

test('S07.1 AC3 a question about words on no page is answered "I don\'t know" with the note and no link', async ({
  page,
  context,
}) => {
  const question = questionOnNoPage();
  await page.goto('/assistant');
  await expectAssistantScreen(page);

  await askQuestion(page, question);

  const region = replyRegion(page);
  await expect(region.getByText(UNKNOWN_REPLY, { exact: true })).toBeVisible();
  await expect(region.getByText(CHECK_THE_PAGE_NOTE, { exact: true })).toBeVisible();
  await expect(region.getByRole('link')).toHaveCount(0);
  await expect(region.getByRole('heading', { name: 'Sources' })).toHaveCount(0);
  expect(await hasNoHorizontalScroll(page), '/assistant with "I don\'t know"').toBe(true);
  expect(new URL(page.url()).pathname).toBe('/assistant');
  expect(new URL(page.url()).search).toBe('');
  expect(await context.cookies()).toEqual([]);
});

test('S07.1 AC12 the keyboard alone asks, hears the reply in the live region with the focus kept, and opens the source', async ({
  page,
  request,
}) => {
  const slug = await publishedSlug(request, RHINE_NAME);
  await openSearch(page);

  // Tab from the top of the page to the header link and open it with Enter.
  const headerLink = page
    .getByRole('banner')
    .getByRole('link', { name: 'Ask the assistant', exact: true });
  await tabTo(page, headerLink);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/assistant');
  await expect(page.getByRole('heading', { name: ASSISTANT_HEADING, level: 1 })).toBeVisible();

  const box = questionBox(page);
  await tabTo(page, box);
  await page.keyboard.type(RHINE_QUESTION);
  await expect(box).toHaveValue(RHINE_QUESTION);

  // "Ask" by keyboard: focus it and press Enter.
  const ask = askButton(page);
  await tabTo(page, ask);
  await page.keyboard.press('Enter');
  await waitForReply(page, RHINE_QUESTION);

  // The reply is inside the polite live region, and the focus has not moved.
  const region = replyRegion(page);
  await expect(region).toHaveAttribute('aria-live', 'polite');
  await expect(region.getByRole('heading', { name: 'Answer', level: 2 })).toBeVisible();
  await expect(region).toContainText('Heat-resistant gloves');
  await expectFocusVisible(ask);

  const link = sourceLink(page, RHINE_NAME);
  await tabTo(page, link);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/instruments/${slug}`);
  await expect(
    page.getByRole('heading', { name: RHINE_NAME, level: 1, exact: true }),
  ).toBeVisible();
});
