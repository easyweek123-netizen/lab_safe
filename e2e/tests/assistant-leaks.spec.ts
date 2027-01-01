/**
 * The S07.2 leak journeys in the browser, on the stand-in model: a pending update's new name, new
 * PPE item and new Do NOT words never come back from the assistant, for an anonymous visitor and
 * for the logged-in author, and a link, if any, reads the live name and opens the live page
 * (AC3); a page the assistant linked is no longer linked once an admin deletes it, also when the
 * model cites its slug (AC8). Setup goes through the API; only the questions use the browser.
 * Every page name has a word of letters found on no other page (a hyphenated token would split
 * into words such as "desktop" that other pages share, and the assistant searches any word).
 * Runs in the `desktop` (1280 × 800) and `mobile` (375 × 812) projects; at most four questions per
 * test (the site-wide count, S07.3).
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { hasNoHorizontalScroll, logIn, type Account } from '../helpers/accounts';
import {
  CHECK_THE_PAGE_NOTE,
  UNKNOWN_REPLY,
  askQuestion,
  replyRegion,
  sourceLink,
} from '../helpers/assistant';
import { apiContributor, approveThroughApi } from '../helpers/review';
import { deletePublishedPage } from '../helpers/search';

/** A word of 12 lower-case letters starting with "zq", on no page but the one that gets it. */
function uniqueWord(): string {
  const letters = Array.from({ length: 10 }, () =>
    String.fromCharCode(97 + Math.floor(Math.random() * 26)),
  ).join('');
  return `zq${letters}`;
}

/** A fresh browser context (no cookies) at the width of `page`. */
function freshContext(browser: Browser, page: Page) {
  return browser.newContext({ viewport: page.viewportSize() });
}

async function logInAs(page: Page, account: Account) {
  await page.goto('/login');
  await logIn(page, account.email, account.password);
  await expect(page).toHaveURL('/contribute');
}

/**
 * Asks `question` and waits for the server's answer to it, so asking the same question twice
 * never reads the previous reply.
 */
async function askAndWait(page: Page, question: string) {
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && response.url().endsWith('/api/assistant/ask'),
  );
  await askQuestion(page, question);
  expect((await answered).status()).toBe(200);
}

/** The reply as the student sees it, without the "You asked: …" echo of their own words. */
async function replyWithoutQuestion(page: Page, question: string): Promise<string> {
  const text = await replyRegion(page).innerText();
  return text.replace(`You asked: ${question}`, '');
}

/** Every link in the reply as `{ name, href }`. */
async function replyLinks(page: Page) {
  const links = await replyRegion(page).getByRole('link').all();
  return Promise.all(
    links.map(async (link) => ({
      name: (await link.innerText()).trim(),
      href: await link.getAttribute('href'),
    })),
  );
}

test("S07.2 AC3 a pending update's new name, PPE item and Do NOT words never come back, for an anonymous visitor and the author; the link reads the live name and opens the live page", async ({
  browser,
  page,
}, testInfo) => {
  const liveWord = uniqueWord();
  const newNameWord = uniqueWord();
  const newDoNotWord = uniqueWord();
  const liveName = `Rotary evaporator ${liveWord}`;
  const updateName = `Vacuum concentrator ${newNameWord}`;
  const updateDoNot = `Do not leave the ${newDoNotWord} lever open.`;
  // "Face shield" is the update's new PPE item; the live page has safety glasses only.
  const newWords = [newNameWord, newDoNotWord, 'Vacuum concentrator', 'Face shield'];

  const contributor = await apiContributor(testInfo);
  const anonymous = await freshContext(browser, page);
  try {
    const live = await contributor.submit(liveName, { protectiveEquipment: ['SAFETY_GLASSES'] });
    const slug = await approveThroughApi(live.id);
    await contributor.suggestUpdate(slug, updateName, {
      protectiveEquipment: ['FACE_SHIELD'],
      doNot: updateDoNot,
    });

    function expectNoNewWords(shown: string) {
      for (const word of newWords) {
        expect(shown.toLowerCase(), `the reply holds "${word}"`).not.toContain(word.toLowerCase());
      }
    }

    async function expectLiveOnly(visitor: Page) {
      await visitor.goto('/assistant');

      // Only the new name's word: nothing approved has it, so "I don't know" and no link.
      const byNewName = `What is the ${newNameWord}?`;
      await askAndWait(visitor, byNewName);
      const region = replyRegion(visitor);
      await expect(region.getByText(UNKNOWN_REPLY, { exact: true })).toBeVisible();
      await expect(region.getByText(CHECK_THE_PAGE_NOTE, { exact: true })).toBeVisible();
      await expect(region.getByRole('link')).toHaveCount(0);
      expectNoNewWords(await replyWithoutQuestion(visitor, byNewName));

      // The live word with the new ones: the live page is found, and only its live text shows.
      const withLive = `Is the ${liveWord} a ${newNameWord} with ${newDoNotWord}?`;
      await askAndWait(visitor, withLive);
      await expect(region.getByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
      await expect(region).toContainText(`Name: ${liveName}`);
      expectNoNewWords(await replyWithoutQuestion(visitor, withLive));
      expect(await replyLinks(visitor)).toEqual([{ name: liveName, href: `/instruments/${slug}` }]);
      expect(await hasNoHorizontalScroll(visitor), '/assistant with the live page').toBe(true);

      await sourceLink(visitor, liveName).click();
      await expect(visitor).toHaveURL(`/instruments/${slug}`);
      await expect(
        visitor.getByRole('heading', { name: liveName, level: 1, exact: true }),
      ).toBeVisible();
      await expect(visitor.getByText(newDoNotWord)).toHaveCount(0);
      await expect(visitor.getByText(newNameWord)).toHaveCount(0);
    }

    await expectLiveOnly(await anonymous.newPage());

    await logInAs(page, contributor.account);
    await expectLiveOnly(page);
  } finally {
    await anonymous.close();
    await contributor.dispose();
  }
});

test('S07.2 AC8 a page the assistant linked is no longer linked after an admin deletes it, also when the model cites its slug', async ({
  page,
}, testInfo) => {
  const word = uniqueWord();
  const name = `Heating mantle ${word}`;
  const contributor = await apiContributor(testInfo);
  let slug: string;
  try {
    const submitted = await contributor.submit(name);
    slug = await approveThroughApi(submitted.id);
  } finally {
    await contributor.dispose();
  }

  const question = `What is the ${word}?`;
  await page.goto('/assistant');
  const region = replyRegion(page);

  // Before the delete: answered with the page as its one source.
  await askAndWait(page, question);
  await expect(region.getByRole('heading', { name: 'Sources', level: 2 })).toBeVisible();
  expect(await replyLinks(page)).toEqual([{ name, href: `/instruments/${slug}` }]);

  await deletePublishedPage(slug);

  // The same question in the same browser: "I don't know" and no link.
  await askAndWait(page, question);
  await expect(region.getByText(UNKNOWN_REPLY, { exact: true })).toBeVisible();
  await expect(region.getByRole('link')).toHaveCount(0);
  expect(await replyWithoutQuestion(page, question)).not.toContain(word);

  // The model citing the deleted slug gets no link either.
  const citing = `[[fake:cite=${slug}]] What is the ${word}?`;
  await askAndWait(page, citing);
  await expect(region.getByText(CHECK_THE_PAGE_NOTE, { exact: true })).toBeVisible();
  await expect(region.getByRole('link')).toHaveCount(0);
  await expect(region.locator(`a[href*="${slug}"]`)).toHaveCount(0);
  expect(await replyWithoutQuestion(page, citing)).not.toContain(word);
  expect(await hasNoHorizontalScroll(page), '/assistant after the delete').toBe(true);
});
