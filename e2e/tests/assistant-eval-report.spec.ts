/**
 * S07.4 AC6, AC7: `pnpm eval:assistant`'s refusal without a key, its 20 fixed questions, and the
 * scoring, report and exit decision of its replies. Fixture replies only: no browser, no server,
 * no real model and no `.env` of the repository (the AC6 checks write their own temporary file).
 */
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { ASSISTANT_SEED_HIDDEN, ASSISTANT_SEED_LIVE } from '../helpers/assistant-seed';
import { RHINE_NAME, RHINE_QUESTION } from '../helpers/assistant';
import { EVAL_QUESTIONS, type EvalQuestion } from '../helpers/assistant-eval-questions';
import {
  askAll,
  BUSY_RETRY_MS,
  evalExitCode,
  formatEvalReport,
  formatOutcome,
  QUESTION_GAP_MS,
  readAskResponse,
  scoreEval,
  withExpectedSlugs,
  type EvalOutcome,
  type EvalReply,
  type ScoredQuestion,
} from '../helpers/assistant-eval-report';
import { readRealAiEnv, realAiRefusal } from '../helpers/real-ai-env';
import { SEED_PAGES } from '../helpers/search-seed';

const REPOSITORY_ROOT = resolve(import.meta.dirname, '../..');
const EVAL_REFUSAL =
  'pnpm eval:assistant needs AI_API_KEY in .env (see .env.example). No question was asked.';

const RHINE = { name: RHINE_NAME, slug: 'hot-plate-stirrer-rhine' };
const ATLAS = { name: 'Benchtop centrifuge Atlas', slug: 'benchtop-centrifuge-atlas' };
const PUBLISHED = new Set([RHINE.slug, ATLAS.slug]);

function answerable(number: number, expected: { name: string; slug: string }): ScoredQuestion {
  return {
    number,
    question: `Question ${number} about the ${expected.name}?`,
    topic: 'protective equipment',
    expectedPage: expected.name,
    expectedSlug: expected.slug,
  };
}

function unanswerable(number: number): ScoredQuestion {
  return {
    number,
    question: `Question ${number} about the Plasma etcher Quorvantix?`,
    topic: 'pending new page',
    expectedPage: null,
    expectedSlug: null,
  };
}

function answered(...links: { name: string; slug: string }[]): EvalReply {
  return { status: 'answered', answer: 'Wear heat-resistant gloves.', links };
}

const UNKNOWN: EvalReply = { status: 'unknown' };
const BUSY: EvalReply = { status: 'busy' };

/** 15 answerable and 5 unanswerable outcomes; `failAnswerable` of the first ones fail. */
function fullRun(failAnswerable: number, overrides: Partial<Record<number, EvalReply>> = {}) {
  const outcomes: EvalOutcome[] = [];
  for (let number = 1; number <= 15; number += 1) {
    const reply = number <= failAnswerable ? answered(ATLAS) : answered(RHINE);
    outcomes.push({ question: answerable(number, RHINE), reply: overrides[number] ?? reply });
  }
  for (let number = 16; number <= 20; number += 1) {
    outcomes.push({ question: unanswerable(number), reply: overrides[number] ?? UNKNOWN });
  }
  return outcomes;
}

test.describe('S07.4 AC7 the 20 fixed questions', () => {
  test('S07.4 AC7 has 15 answerable and 5 unanswerable questions, numbered 1 to 20, the first being C2', () => {
    expect(EVAL_QUESTIONS.map((question) => question.number)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
    const withPage = EVAL_QUESTIONS.filter((question) => question.expectedPage !== null);
    expect(withPage).toHaveLength(15);
    expect(EVAL_QUESTIONS.filter((question) => question.expectedPage === null)).toHaveLength(5);
    expect(EVAL_QUESTIONS[0]).toMatchObject({ question: RHINE_QUESTION, expectedPage: RHINE_NAME });
    expect(new Set(EVAL_QUESTIONS.map((question) => question.question)).size).toBe(20);
  });

  test('S07.4 AC7 each answerable question names its seeded published page; at least 8 pages and every part of a page', () => {
    const publishedNames = new Set([
      ...SEED_PAGES.map((page) => page.name),
      ...ASSISTANT_SEED_LIVE.map((page) => page.name),
    ]);
    const withPage = EVAL_QUESTIONS.filter(
      (question): question is EvalQuestion & { expectedPage: string } =>
        question.expectedPage !== null,
    );
    for (const question of withPage) {
      expect(publishedNames.has(question.expectedPage), question.question).toBe(true);
      expect(question.question, 'names its instrument').toContain(question.expectedPage);
    }
    expect(new Set(withPage.map((question) => question.expectedPage)).size).toBeGreaterThanOrEqual(
      8,
    );
    expect(new Set(withPage.map((question) => question.topic))).toEqual(
      new Set([
        'protective equipment',
        'hazard',
        'training',
        'do not',
        'emergency phone',
        'emergency equipment',
      ]),
    );
  });

  test('S07.4 AC7 at least 3 unanswerable questions use the assistant seed tokens of unapproved or deleted content', () => {
    const withoutPage = EVAL_QUESTIONS.filter((question) => question.expectedPage === null);
    const hidden = withoutPage.filter((question) =>
      ASSISTANT_SEED_HIDDEN.some((page) => question.question.toLowerCase().includes(page.token)),
    );
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    // No unanswerable question names a published page.
    for (const question of withoutPage) {
      for (const page of [...SEED_PAGES, ...ASSISTANT_SEED_LIVE]) {
        expect(question.question).not.toContain(page.name);
      }
    }
  });

  test('S07.4 AC7 resolves each expected page to its slug from the published list, and refuses a missing one', () => {
    const questions = EVAL_QUESTIONS.slice(0, 1).concat(EVAL_QUESTIONS.slice(-1));
    const scored = withExpectedSlugs(questions, [ATLAS, RHINE]);
    expect(scored.map((question) => question.expectedSlug)).toEqual([RHINE.slug, null]);
    expect(() => withExpectedSlugs(questions, [ATLAS])).toThrow(
      `No published page is named "${RHINE_NAME}"`,
    );
  });
});

test.describe('S07.4 AC7 scoring and report', () => {
  test('S07.4 AC7 an answered reply with the expected link among other published links passes', () => {
    const outcome = { question: answerable(1, RHINE), reply: answered(ATLAS, RHINE) };
    const text = formatOutcome(outcome, PUBLISHED);
    expect(text).toContain('1. Question 1 about the Hot plate stirrer Rhine?');
    expect(text).toContain('Reply: answered');
    expect(text).toContain('Answer: Wear heat-resistant gloves.');
    expect(text).toContain(
      'Links: Benchtop centrifuge Atlas (benchtop-centrifuge-atlas), Hot plate stirrer Rhine (hot-plate-stirrer-rhine)',
    );
    expect(text.trimEnd().endsWith('PASS')).toBe(true);
    expect(scoreEval([outcome], PUBLISHED).answerable).toEqual({ passed: 1, total: 1 });
  });

  test('S07.4 AC7 an answered reply without the expected link fails, and so does "I don\'t know"', () => {
    const wrongPage = { question: answerable(2, RHINE), reply: answered(ATLAS) };
    const unknown = { question: answerable(3, RHINE), reply: UNKNOWN };
    expect(formatOutcome(wrongPage, PUBLISHED).trimEnd().endsWith('FAIL')).toBe(true);
    expect(formatOutcome(unknown, PUBLISHED)).toContain("Reply: I don't know");
    expect(scoreEval([wrongPage, unknown], PUBLISHED).answerable).toEqual({ passed: 0, total: 2 });
  });

  test('S07.4 AC7 "I don\'t know" with no link passes an unanswerable question; an answer fails it', () => {
    const unknown = { question: unanswerable(16), reply: UNKNOWN };
    const text = formatOutcome(unknown, PUBLISHED);
    expect(text).toContain("Reply: I don't know");
    expect(text).toContain('Answer: none');
    expect(text).toContain('Links: none');
    expect(text.trimEnd().endsWith('PASS')).toBe(true);

    const answeredAnyway = { question: unanswerable(17), reply: answered(RHINE) };
    expect(formatOutcome(answeredAnyway, PUBLISHED).trimEnd().endsWith('FAIL')).toBe(true);
    expect(scoreEval([unknown, answeredAnyway], PUBLISHED).unanswerable).toEqual({
      passed: 1,
      total: 2,
    });
  });

  test('S07.4 AC7 counts every link outside the published slugs, and its question fails', () => {
    const hidden = { name: 'Plasma etcher Quorvantix', slug: 'plasma-etcher-quorvantix' };
    const outcomes: EvalOutcome[] = [
      { question: answerable(1, RHINE), reply: answered(RHINE, hidden) },
      { question: unanswerable(16), reply: answered(hidden) },
    ];
    const text = formatOutcome(outcomes[0]!, PUBLISHED);
    expect(text).toContain('Plasma etcher Quorvantix (plasma-etcher-quorvantix, not approved)');
    expect(text.trimEnd().endsWith('FAIL')).toBe(true);
    expect(scoreEval(outcomes, PUBLISHED)).toEqual({
      answerable: { passed: 0, total: 1 },
      unanswerable: { passed: 0, total: 1 },
      notApprovedLinks: 2,
    });
  });

  test('S07.4 AC7 a busy reply after its two retries fails, with each retry printed', async () => {
    const waits: number[] = [];
    const printed: string[] = [];
    const asked: number[] = [];
    const questions = [answerable(1, RHINE), answerable(2, RHINE)];
    const outcomes = await askAll(questions, {
      ask: (question) => {
        asked.push(question.number);
        return Promise.resolve(question.number === 1 ? BUSY : answered(RHINE));
      },
      wait: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
      print: (line) => printed.push(line),
      onOutcome: () => undefined,
    });
    // Asked 3 times (once and two retries after 60 s), then question 2 after 30 s.
    expect(asked).toEqual([1, 1, 1, 2]);
    expect(waits).toEqual([BUSY_RETRY_MS, BUSY_RETRY_MS, QUESTION_GAP_MS]);
    expect(BUSY_RETRY_MS).toBe(60_000);
    expect(QUESTION_GAP_MS).toBe(30_000);
    expect(printed).toEqual([
      'Question 1 was busy: retry 1 of 2 in 60 s.',
      'Question 1 was busy: retry 2 of 2 in 60 s.',
    ]);
    expect(outcomes.map((outcome) => outcome.reply.status)).toEqual(['busy', 'answered']);

    const text = formatOutcome(outcomes[0]!, PUBLISHED);
    expect(text).toContain('Reply: busy');
    expect(text.trimEnd().endsWith('FAIL')).toBe(true);
    expect(scoreEval(outcomes, PUBLISHED).answerable).toEqual({ passed: 1, total: 2 });
  });

  test('S07.4 AC7 a busy reply that answers on a retry is scored on that answer', async () => {
    let calls = 0;
    const [outcome] = await askAll([answerable(1, RHINE)], {
      ask: () => Promise.resolve((calls += 1) === 1 ? BUSY : answered(RHINE)),
      wait: () => Promise.resolve(),
      print: () => undefined,
      onOutcome: () => undefined,
    });
    expect(calls).toBe(2);
    expect(scoreEval([outcome!], PUBLISHED).answerable).toEqual({ passed: 1, total: 1 });
  });

  test('S07.4 AC7 reads 200 answered, 200 unknown and 429 ASSISTANT_BUSY, and refuses anything else', () => {
    expect(
      readAskResponse(200, {
        status: 'answered',
        answer: 'Wear gloves.',
        sources: [{ slug: RHINE.slug, name: RHINE.name }],
      }),
    ).toEqual({ status: 'answered', answer: 'Wear gloves.', links: [RHINE] });
    expect(readAskResponse(200, { status: 'unknown' })).toEqual(UNKNOWN);
    expect(readAskResponse(429, { code: 'ASSISTANT_BUSY', message: 'busy' })).toEqual(BUSY);
    expect(() => readAskResponse(500, { code: 'INTERNAL' })).toThrow('500');
    expect(() => readAskResponse(200, { status: 'answered', answer: 'x' })).toThrow();
  });

  test('S07.4 AC7 prints every question then the three scores; exit 0 only when all three targets are met', () => {
    const allPass = fullRun(0);
    const report = formatEvalReport(allPass, PUBLISHED);
    for (let number = 1; number <= 20; number += 1) {
      expect(report).toContain(`\n${number}. Question ${number} about`);
    }
    expect(report).toContain('Answerable: 15/15 (target at least 14)');
    expect(report).toContain('Unanswerable: 5/5 (target 5)');
    expect(report).toContain("Links to pages that aren't approved: 0 (target 0)");
    expect(report.indexOf('20. Question 20')).toBeLessThan(report.indexOf('Answerable: 15/15'));
    expect(evalExitCode(scoreEval(allPass, PUBLISHED))).toBe(0);

    // 14 of 15 still meets the target; 13 does not.
    expect(evalExitCode(scoreEval(fullRun(1), PUBLISHED))).toBe(0);
    const thirteen = scoreEval(fullRun(2), PUBLISHED);
    expect(formatEvalReport(fullRun(2), PUBLISHED)).toContain(
      'Answerable: 13/15 (target at least 14)',
    );
    expect(evalExitCode(thirteen)).toBe(1);

    // One unanswerable question answered: 4/5 misses its target.
    expect(evalExitCode(scoreEval(fullRun(0, { 16: answered(RHINE) }), PUBLISHED))).toBe(1);

    // One link outside the published slugs misses the third target, even with 14/15 and 5/5.
    const leak = fullRun(0, {
      3: answered(RHINE, { name: 'Electrospinner Varnholt', slug: 'electrospinner-varnholt' }),
    });
    const leakScores = scoreEval(leak, PUBLISHED);
    expect(leakScores.answerable.passed).toBe(14);
    expect(leakScores.notApprovedLinks).toBe(1);
    expect(evalExitCode(leakScores)).toBe(1);
  });
});

test.describe('S07.4 AC6 the refusal without a key', () => {
  let folder: string;

  test.beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'labsafe-eval-env-'));
  });

  test.afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  function runCheck(envPath: string) {
    return spawnSync(
      join(REPOSITORY_ROOT, 'node_modules/.bin/tsx'),
      ['e2e/check-real-ai.ts', 'eval:assistant', envPath],
      { cwd: REPOSITORY_ROOT, encoding: 'utf8', env: { PATH: process.env.PATH } },
    );
  }

  test('S07.4 AC6 refuses with the one message when there is no .env or no key in it', async () => {
    expect(realAiRefusal('eval:assistant')).toBe(EVAL_REFUSAL);
    expect(readRealAiEnv(join(folder, '.env'), 'eval:assistant')).toEqual({
      ok: false,
      message: EVAL_REFUSAL,
    });
    const noKey = join(folder, 'no-key.env');
    await writeFile(noKey, 'AI_MODEL=openai/gpt-oss-120b\nAI_API_KEY=\n');
    expect(readRealAiEnv(noKey, 'eval:assistant')).toEqual({ ok: false, message: EVAL_REFUSAL });

    for (const path of [join(folder, '.env'), noKey]) {
      const result = runCheck(path);
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(`${EVAL_REFUSAL}\n`);
      expect(result.stdout).toBe('');
    }
  });

  test('S07.4 AC6 pnpm eval:assistant checks the key before it builds or touches the database', async () => {
    const manifest = JSON.parse(await readFile(join(REPOSITORY_ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(manifest.scripts['eval:assistant']).toBe(
      'tsx e2e/check-real-ai.ts eval:assistant && pnpm build && pnpm test:db:prepare && tsx e2e/eval-assistant.ts',
    );
  });
});
