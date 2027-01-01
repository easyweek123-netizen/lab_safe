/**
 * Shared steps of the assistant journey (S07.1): open `/assistant` from the header link, ask a
 * question, the reply's live region and a source link. Every question runs on the stand-in model
 * (`AI_PROVIDER: 'fake'` in `e2e/test-env.ts`); keep the number of questions per run small, the
 * assistant's hourly count is site-wide (S07.3).
 */
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const ASSISTANT_HEADING = 'Ask the safety assistant';
export const QUESTION_LABEL = 'Your question';
export const PRIVACY_LINE =
  "Your question is sent to an external AI service. Don't include personal details.";
export const LOADING_TEXT = 'Searching the safety pages…';
export const CHECK_THE_PAGE_NOTE = 'Always check the safety page and ask the responsible person.';
export const UNKNOWN_REPLY =
  "I don't know. None of the approved safety pages answers this question.";

/** The seeded page the AC2 journey asks about (`e2e/helpers/search-seed.ts`). */
export const RHINE_NAME = 'Hot plate stirrer Rhine';
export const RHINE_QUESTION = 'Which gloves do I need for the Hot plate stirrer Rhine?';

/** The header link "Ask the assistant" (in the banner's `nav`). */
export function assistantLink(page: Page) {
  return page.getByRole('banner').getByRole('link', { name: 'Ask the assistant', exact: true });
}

/** Uses the header link on the current screen and waits for `/assistant` and its h1. */
export async function openAssistantFromHeader(page: Page) {
  await assistantLink(page).click();
  await expect(page).toHaveURL('/assistant');
  await expect(page.getByRole('heading', { name: ASSISTANT_HEADING, level: 1 })).toBeVisible();
}

/** The labelled question box. */
export function questionBox(page: Page) {
  return page.getByRole('textbox', { name: QUESTION_LABEL });
}

/** The "Ask" button. */
export function askButton(page: Page) {
  return page.getByRole('button', { name: 'Ask', exact: true });
}

/** The one polite live region that holds the loading text and then the reply. */
export function replyRegion(page: Page) {
  return page.getByRole('status');
}

/** Waits until the live region holds a reply ("You asked: …") and no longer the loading text. */
export async function waitForReply(page: Page, question: string) {
  const region = replyRegion(page);
  await expect(region).toContainText(`You asked: ${question}`);
  await expect(region).not.toContainText(LOADING_TEXT);
}

/**
 * Types `question` into the box with the pointer, uses "Ask" and waits for the reply. Uses
 * `pressSequentially` so React's controlled state holds the whole text before the submit.
 */
export async function askQuestion(page: Page, question: string) {
  const box = questionBox(page);
  await box.click();
  await box.fill('');
  await box.pressSequentially(question);
  await expect(box).toHaveValue(question);
  await askButton(page).click();
  await waitForReply(page, question);
}

/** The source link named `name` in the reply. */
export function sourceLink(page: Page, name: string) {
  return replyRegion(page).getByRole('link', { name, exact: true });
}

/** The slug of the published page named exactly `name`, from the public search API. */
export async function publishedSlug(request: APIRequestContext, name: string): Promise<string> {
  const response = await request.get('/api/instruments', { params: { q: name } });
  expect(response.ok(), `Searching "${name}" answered ${response.status()}`).toBe(true);
  const body = (await response.json()) as { items: { name: string; slug: string }[] };
  const item = body.items.find((candidate) => candidate.name === name);
  if (item === undefined) {
    throw new Error(`No published page is named "${name}".`);
  }
  return item.slug;
}

/** A question whose only word that is not a stop word is on no page, so the model finds nothing. */
export function questionOnNoPage(): string {
  const letters = Array.from({ length: 12 }, () =>
    String.fromCharCode(97 + Math.floor(Math.random() * 26)),
  ).join('');
  return `What is the zq${letters}?`;
}
