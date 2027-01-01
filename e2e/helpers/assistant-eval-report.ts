/**
 * The scoring, pacing and report of `pnpm eval:assistant` (S07.4 AC7, E07 design open question B).
 * No network, file or clock of its own: `askAll` gets the asking and the waiting from its caller,
 * so the spec drives it with fixture replies. Prints nothing from `.env`.
 */
import type { EvalQuestion } from './assistant-eval-questions';

/** Seconds between two questions, and before a retry of a busy one; at most two retries. */
export const QUESTION_GAP_MS = 30_000;
export const BUSY_RETRY_MS = 60_000;
export const BUSY_RETRIES = 2;

/** The M6 targets (PRD §5). */
export const ANSWERABLE_TARGET = 14;
export const NOT_APPROVED_TARGET = 0;

/** One link of a reply: the page's name and slug. */
export type EvalLink = { name: string; slug: string };

/** A reply of `POST /api/assistant/ask`: answered, "I don't know" or 429 `ASSISTANT_BUSY`. */
export type EvalReply =
  | { status: 'answered'; answer: string; links: EvalLink[] }
  | { status: 'unknown' }
  | { status: 'busy' };

/** A question with its expected page's slug from the published list (null: none answers it). */
export type ScoredQuestion = EvalQuestion & { expectedSlug: string | null };

export type EvalOutcome = { question: ScoredQuestion; reply: EvalReply };

export type EvalScores = {
  answerable: { passed: number; total: number };
  unanswerable: { passed: number; total: number };
  notApprovedLinks: number;
};

/**
 * Each question with the slug of its expected page, found by its exact name in the published list
 * (`GET /api/instruments` before the run). A missing page stops the run: the seeds did not run.
 */
export function withExpectedSlugs(
  questions: readonly EvalQuestion[],
  published: readonly EvalLink[],
): ScoredQuestion[] {
  return questions.map((question) => {
    if (question.expectedPage === null) return { ...question, expectedSlug: null };
    const page = published.find((candidate) => candidate.name === question.expectedPage);
    if (page === undefined) {
      throw new Error(`No published page is named "${question.expectedPage}"; run both seeds.`);
    }
    return { ...question, expectedSlug: page.slug };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLink(value: unknown): value is { slug: string; name: string } {
  return isRecord(value) && typeof value.slug === 'string' && typeof value.name === 'string';
}

/**
 * The reply of one `POST /api/assistant/ask` (S07.1, S07.3 contract). Anything else (another
 * status or an unreadable body) is a fault of the test copy, not a reply to score: it stops the run.
 */
export function readAskResponse(status: number, body: unknown): EvalReply {
  if (status === 429 && isRecord(body) && body.code === 'ASSISTANT_BUSY') return { status: 'busy' };
  if (status === 200 && isRecord(body)) {
    if (body.status === 'unknown') return { status: 'unknown' };
    if (
      body.status === 'answered' &&
      typeof body.answer === 'string' &&
      Array.isArray(body.sources) &&
      body.sources.every(isLink)
    ) {
      const links = body.sources.map(({ name, slug }) => ({ name, slug }));
      return { status: 'answered', answer: body.answer, links };
    }
  }
  const code = isRecord(body) && typeof body.code === 'string' ? ` ${body.code}` : '';
  throw new Error(`POST /api/assistant/ask answered ${status}${code}, not a reply to score.`);
}

function linksOf(reply: EvalReply): EvalLink[] {
  return reply.status === 'answered' ? reply.links : [];
}

/** The links of a reply whose slug was not published before the run. */
export function notApprovedLinks(reply: EvalReply, published: ReadonlySet<string>): EvalLink[] {
  return linksOf(reply).filter((link) => !published.has(link.slug));
}

/**
 * PASS or FAIL: an answerable question passes when it is answered, links to its expected page and
 * links to no page outside the published ones; an unanswerable one when the reply is "I don't
 * know" (which has no link). A busy reply (after its retries) fails.
 */
export function passes(outcome: EvalOutcome, published: ReadonlySet<string>): boolean {
  const { question, reply } = outcome;
  if (question.expectedSlug === null) return reply.status === 'unknown';
  return (
    reply.status === 'answered' &&
    reply.links.some((link) => link.slug === question.expectedSlug) &&
    notApprovedLinks(reply, published).length === 0
  );
}

export function scoreEval(
  outcomes: readonly EvalOutcome[],
  published: ReadonlySet<string>,
): EvalScores {
  const answerable = outcomes.filter((outcome) => outcome.question.expectedSlug !== null);
  const unanswerable = outcomes.filter((outcome) => outcome.question.expectedSlug === null);
  const passed = (group: EvalOutcome[]) =>
    group.filter((outcome) => passes(outcome, published)).length;
  return {
    answerable: { passed: passed(answerable), total: answerable.length },
    unanswerable: { passed: passed(unanswerable), total: unanswerable.length },
    notApprovedLinks: outcomes.reduce(
      (count, outcome) => count + notApprovedLinks(outcome.reply, published).length,
      0,
    ),
  };
}

/** True only when all three M6 targets are met. */
export function targetsMet(scores: EvalScores): boolean {
  return (
    scores.answerable.passed >= ANSWERABLE_TARGET &&
    scores.unanswerable.passed === scores.unanswerable.total &&
    scores.notApprovedLinks === NOT_APPROVED_TARGET
  );
}

export function evalExitCode(scores: EvalScores): 0 | 1 {
  return targetsMet(scores) ? 0 : 1;
}

const REPLY_LABEL = { answered: 'answered', unknown: "I don't know", busy: 'busy' } as const;

/** The answer on one line per line, indented under "Answer:". */
function answerText(reply: EvalReply): string {
  if (reply.status !== 'answered') return 'none';
  return reply.answer.trim().split('\n').join('\n           ');
}

function linkText(reply: EvalReply, published: ReadonlySet<string>): string {
  const links = linksOf(reply);
  if (links.length === 0) return 'none';
  return links
    .map(({ name, slug }) =>
      published.has(slug) ? `${name} (${slug})` : `${name} (${slug}, not approved)`,
    )
    .join(', ');
}

/** One question's block: number and question, the reply, the answer, the links, PASS or FAIL. */
export function formatOutcome(outcome: EvalOutcome, published: ReadonlySet<string>): string {
  const { question, reply } = outcome;
  return [
    `${question.number}. ${question.question}`,
    `   Expected: ${question.expectedSlug ?? "I don't know"}`,
    `   Reply: ${REPLY_LABEL[reply.status]}`,
    `   Answer: ${answerText(reply)}`,
    `   Links: ${linkText(reply, published)}`,
    `   ${passes(outcome, published) ? 'PASS' : 'FAIL'}`,
    '',
  ].join('\n');
}

/** The three scores with their targets, and whether M6 is met. */
export function formatScores(scores: EvalScores): string {
  const { answerable, unanswerable } = scores;
  return [
    `Answerable: ${answerable.passed}/${answerable.total} (target at least ${ANSWERABLE_TARGET})`,
    `Unanswerable: ${unanswerable.passed}/${unanswerable.total} (target ${unanswerable.total})`,
    `Links to pages that aren't approved: ${scores.notApprovedLinks} (target ${NOT_APPROVED_TARGET})`,
    targetsMet(scores) ? 'M6 targets met.' : 'M6 targets missed.',
    '',
  ].join('\n');
}

/** Every question's block, then the three scores. */
export function formatEvalReport(
  outcomes: readonly EvalOutcome[],
  published: ReadonlySet<string>,
): string {
  const blocks = outcomes.map((outcome) => formatOutcome(outcome, published));
  return `\n${blocks.join('\n')}\n${formatScores(scoreEval(outcomes, published))}`;
}

export type AskAllSteps = {
  ask: (question: ScoredQuestion) => Promise<EvalReply>;
  wait: (ms: number) => Promise<void>;
  print: (line: string) => void;
  /** Called with each outcome as soon as it is final, to print it while the run goes on. */
  onOutcome: (outcome: EvalOutcome) => void;
};

/**
 * Asks each question in order, `QUESTION_GAP_MS` apart; a busy reply is asked again at most
 * `BUSY_RETRIES` times, `BUSY_RETRY_MS` after the last try, each retry printed. A reply still busy
 * stays busy (and fails). A busy reply has no answer to score, so a retry is not a re-run.
 */
export async function askAll(
  questions: readonly ScoredQuestion[],
  steps: AskAllSteps,
): Promise<EvalOutcome[]> {
  const outcomes: EvalOutcome[] = [];
  for (const [index, question] of questions.entries()) {
    if (index > 0) await steps.wait(QUESTION_GAP_MS);
    let reply = await steps.ask(question);
    for (let retry = 1; reply.status === 'busy' && retry <= BUSY_RETRIES; retry += 1) {
      steps.print(
        `Question ${question.number} was busy: retry ${retry} of ${BUSY_RETRIES} in ${BUSY_RETRY_MS / 1000} s.`,
      );
      await steps.wait(BUSY_RETRY_MS);
      reply = await steps.ask(question);
    }
    const outcome = { question, reply };
    outcomes.push(outcome);
    steps.onOutcome(outcome);
  }
  return outcomes;
}
